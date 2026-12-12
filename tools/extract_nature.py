"""Extract the small set of game meshes from Mister Cheese's nature GLB.

Usage: python3 tools/extract_nature.py /path/to/Nature_Library_1087.glb
The resulting binary and manifest are written into model/nature/.
"""
import json
import struct
import sys
from pathlib import Path

NAMES = [
    'tree_oak_01', 'tree_oak_05', 'tree_oak_12', 'tree_oak_18',
    'tree_spruce_01', 'tree_spruce_20', 'tree_spruce_45', 'tree_spruce_75',
    'shrub_boxwood_01', 'shrub_boxwood_08', 'shrub_juniper_01',
    'shrub_juniper_08', 'shrub_azalea_01',
]

source = Path(sys.argv[1]).read_bytes()
magic, version, total = struct.unpack_from('<4sII', source)
if magic != b'glTF' or version != 2 or total != len(source):
    raise ValueError('Expected a complete glTF 2.0 binary')
json_size, json_type = struct.unpack_from('<II', source, 12)
if json_type != 0x4E4F534A:
    raise ValueError('Missing GLB JSON chunk')
document = json.loads(source[20:20 + json_size])
bin_header = 20 + json_size
bin_size, bin_type = struct.unpack_from('<II', source, bin_header)
if bin_type != 0x004E4942:
    raise ValueError('Missing GLB BIN chunk')
binary = memoryview(source)[bin_header + 8:bin_header + 8 + bin_size]
nodes = {node.get('name'): node for node in document['nodes']}
result = bytearray()
manifest = []

for name in NAMES:
    node = nodes[name]
    primitives = document['meshes'][node['mesh']]['primitives']
    if len(primitives) != 1:
        raise ValueError(name + ': expected one primitive')
    primitive = primitives[0]
    attributes = {**primitive['attributes'], 'indices': primitive['indices']}
    item = {'name': name, 'attributes': {}}
    for key in ('POSITION', 'NORMAL', 'COLOR_0', 'indices'):
        accessor = document['accessors'][attributes[key]]
        view = document['bufferViews'][accessor['bufferView']]
        if view.get('byteStride') or accessor.get('sparse') or view.get('buffer') != 0:
            raise ValueError(name + ': unsupported accessor')
        expected = 5123 if key == 'indices' else 5126
        if accessor['componentType'] != expected:
            raise ValueError(name + ': unexpected component type')
        while len(result) % 4:
            result.append(0)
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        count = accessor['count']
        size = count * (2 if key == 'indices' else 12)
        if start + size > len(binary):
            raise ValueError(name + ': accessor outside GLB')
        item['attributes'][key] = {'offset': len(result), 'count': count}
        result.extend(binary[start:start + size])
    manifest.append(item)

out = Path(__file__).resolve().parents[1] / 'model' / 'nature'
out.mkdir(parents=True, exist_ok=True)
(out / 'nature.bin').write_bytes(result)
(out / 'nature.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
print('Extracted', len(manifest), 'assets,', len(result), 'bytes')
