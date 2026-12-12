"""Pack all daisies, tulips, lavender and azaleas from the Nature Library GLB.

Usage: python3 tools/extract_flowers.py Nature_Library_1087.glb
Each vertex stores signed normalized position and normal, plus RGB vertex color.
"""
import json
import struct
import sys
import zlib
from pathlib import Path

source = Path(sys.argv[1]).read_bytes()
length = struct.unpack_from('<I', source, 12)[0]
document = json.loads(source[20:20+length])
binary = memoryview(source)[28+length:]
out = Path(__file__).resolve().parents[1] / 'model' / 'flowers'
out.mkdir(parents=True, exist_ok=True)


def values(index, fmt):
    accessor = document['accessors'][index]
    view = document['bufferViews'][accessor['bufferView']]
    assert not view.get('byteStride') and view['buffer'] == 0
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    return struct.iter_unpack(fmt, binary[start:start+accessor['count']*struct.calcsize(fmt)])


for family in ('flower_daisy', 'flower_lavender', 'flower_tulip', 'shrub_azalea'):
    records, payload = [], bytearray()
    for node in document['nodes']:
        name = node.get('name', '')
        if not name.startswith(family + '_'):
            continue
        primitive, = document['meshes'][node['mesh']]['primitives']
        attrs = primitive['attributes']
        low, high = (document['accessors'][attrs['POSITION']][k] for k in ('min','max'))
        center = [(low[i]+high[i])/2 for i in range(3)]
        center[1] = low[1]
        unit = max(high[i]-center[i] for i in range(3))
        unique, vertices, remap = {}, bytearray(), []
        for pos, norm, color in zip(*(values(attrs[k], '<3f') for k in ('POSITION', 'NORMAL','COLOR_0'))):
            vertex = struct.pack('<3h3b3B', *(round((v-c)/unit*32767) for v,c in zip(pos,center)),
                                 *(round(max(-1,min(1,v))*127) for v in norm),
                                 *(round(max(0,min(1,v))*255) for v in color))
            if vertex not in unique:
                unique[vertex] = len(unique)
                vertices.extend(vertex)
            remap.append(unique[vertex])
        indices = [remap[i] for i, in values(primitive['indices'],'<H')]
        payload.extend(bytes(-len(payload)%4))
        records.append([name,len(payload),len(unique),len(indices),(high[1]-low[1])/unit,
                        max(high[0]-low[0],high[2]-low[2])/(2*unit)])
        payload.extend(vertices)
        payload.extend(struct.pack('<'+'H'*len(indices), *indices))
    (out/(family+'.deflate')).write_bytes(zlib.compress(payload,9))
    (out/(family+'.json')).write_text(json.dumps(records,separators=(',',':'))+'\n')
    print(family,len(records),len(payload))
