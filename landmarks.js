/* An arched woodland footbridge, with the same deck profile used by the fox. */
function createWoodlandBridge(bridge) {
    var wood = new THREE.Geometry();
    var unitBox = new THREE.BoxGeometry(1, 1, 1);
    var unitLog = new THREE.CylinderGeometry(1, 1.08, 1, 8);
    var transform = new THREE.Object3D();
    var up = new THREE.Vector3(0, 1, 0);
    var length = 2 * bridge.halfLength;

    function stamp(shape, color) {
        shape.faces.forEach(function (face) { face.color.setHex(color); });
        transform.updateMatrix();
        wood.merge(shape, transform.matrix);
    }
    function timber(a, b, radius, color) {
        var axis = b.clone().sub(a);
        transform.position.copy(a).lerp(b, .5);
        transform.scale.set(radius, axis.length(), radius);
        transform.quaternion.setFromUnitVectors(up, axis.normalize());
        stamp(unitLog, color);
    }
    function point(x, offset, rise) {
        var z = bridge.z + offset;
        return new THREE.Vector3(bridge.x + x, bridge.deckHeight(z) + rise, z);
    }

    var boards = [0xae794e, 0xbd895a, 0xb68253, 0xa9774c, 0xc28e60];
    var pitch = length / 29;
    for (var i = 0; i < 29; i++) {
        var offset = -bridge.halfLength + (i + .5) * pitch;
        var top = point(0, offset, 0);
        transform.position.copy(top);
        transform.position.y -= 1.1;
        transform.rotation.set(-Math.atan2(bridge.deckHeight(top.z + 1) - bridge.deckHeight(top.z - 1), 2), 0, 0);
        transform.scale.set(2 * bridge.halfWidth + 1 + Math.sin(i * 3.9), 2.2, pitch - .26);
        stamp(unitBox, boards[(i * 3 + Math.floor(i / 4)) % boards.length]);
    }

    [-1, 1].forEach(function (side) {
        var edge = side * (bridge.halfWidth - 1);
        var previous;
        for (var j = 0; j <= 6; j++) {
            var z = -bridge.halfLength + j * length / 6;
            timber(point(edge, z, -4), point(edge, z, 17), 1.8, 0x795133);
            // Two turns of pale rope around each upright.
            [12.5, 14].forEach(function (height) {
                timber(point(edge, z, height), point(edge, z, height + 1), 2.05, 0xcaab7b);
            });
            if (j) {
                timber(point(edge * .83, previous, -3), point(edge * .83, z, -3), 2.9, 0x694831);
                var from = point(edge, previous, 13);
                for (var k = 1; k <= 4; k++) {
                    var t = k / 4;
                    var to = point(edge, previous + t * (z - previous), 13 - 10 * t * (1 - t));
                    timber(from, to, .78, 0xbf9e70);
                    from = to;
                }
            }
            previous = z;
        }
    });
    var geometry = new THREE.BufferGeometry().fromGeometry(wood);
    var mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({vertexColors: THREE.FaceColors, flatShading: true}));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'woodland-footbridge';
    return mesh;
}

function addForestLandmarks(scene, terrain) {
    var bridge = terrain.bridge;
    scene.add(createWoodlandBridge(bridge));
    for (const side of [-1,1]) {
        terrain.collision.box(bridge.x+side*(bridge.halfWidth-1),bridge.z,2.05,bridge.halfLength+2.05);
    }

    // Load only the cottage from the original diorama on mobile.
    terrain.cottageReady = fetch('model/diorama/cottage.json').then(function(response) {
        if (!response.ok) throw new Error('HTTP '+response.status);
        return response.json();
    }).then(function(data) {
        var files = {
            houseunique_01_sf: 'T_houseunique_BC_01.png', houseUnique02_01_sf: 'T_houseunique2_BC_01.png',
            houseroof1_01_sf: 'T_Houseroof1_BC_01.jpeg', Houseroof_01_sf: 'T_Houseroof_BC_01.jpeg',
            Housewall_01_sf: 'T_housewall_BC_01.png', gutterandside_01_sg1: 'T_gutterandsides_BC_01.png',
            chimney_01_sf: 'T_Chimney_BC_01.png', Bush01_sf: 'T_bushes_BC_01.png', bushes1_01_sf: 'T_bushes1_BC_01.png'
        };
        var textures = new THREE.TextureLoader().setPath('model/diorama/');
        var materials = data.materialNames.map(function (name) {
            var copy = new THREE.MeshLambertMaterial({color: 0xffffff, side: THREE.DoubleSide});
            if (files[name]) copy.map = textures.load(files[name]);
            else copy.color.set(0x9b8c76);
            if (/bush/i.test(name)) { copy.transparent = true; copy.alphaTest = .5; }
            return copy;
        });
        var geometry = new THREE.BufferGeometryLoader().parse(data);
        geometry.computeBoundingBox();
        var size = geometry.boundingBox.getSize(new THREE.Vector3());
        var house = new THREE.Mesh(geometry, materials);
        house.position.set(-185,terrain.heightAt(-185,-210),-210);
        house.castShadow = house.receiveShadow = true;
        house.name = 'forest-house';
        scene.add(house);
        terrain.collision.box(house.position.x,house.position.z,size.x/2,size.z/2);
        terrain.atCottage = function (position) {
            const dx = Math.max(0, Math.abs(position.x-house.position.x)-size.x/2);
            const dz = Math.max(0, Math.abs(position.z-house.position.z)-size.z/2);
            return Math.hypot(dx,dz) <= 32;
        };
        return true;
    }).catch(function (error) { console.error('Could not load the forest house:', error); return false; });
}
