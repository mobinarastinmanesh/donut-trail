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

    const house = createForestCottage();
    house.position.set(-185,terrain.heightAt(-185,-210),-210);
    scene.add(house);
    terrain.collision.box(house.position.x,house.position.z,59,49);
    terrain.collision.box(house.position.x,house.position.z+61,20,13);
    terrain.collision.box(house.position.x+66,house.position.z-1,8,17);
    terrain.collision.circle(house.position.x-23,house.position.z+60,5);
    // The safe zone spans the porch steps and the open ground immediately in front.
    terrain.atCottage = p => Math.abs(p.x-house.position.x)<=36 &&
        p.z>=house.position.z+65 && p.z<=house.position.z+108;

    const glass=new THREE.MeshBasicMaterial({color:0xffdc92});
    const iron=new THREE.MeshLambertMaterial({color:0x534536});
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d'),fade=ctx.createRadialGradient(16,16,0,16,16,16);
    fade.addColorStop(0,'rgba(255,215,140,.9)');fade.addColorStop(.22,'rgba(255,177,82,.35)');
    fade.addColorStop(1,'rgba(255,177,82,0)');ctx.fillStyle=fade;ctx.fillRect(0,0,32,32);
    const halo=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,
        blending:THREE.AdditiveBlending});
    function lantern(x,y,z){
        const group=new THREE.Group();
        group.position.set(x,y,z);scene.add(group);
        const bulb=new THREE.Mesh(new THREE.CylinderGeometry(2.1,1.7,5,6),glass);
        const hood=new THREE.Mesh(new THREE.ConeGeometry(3.2,2.4,6),iron);
        hood.position.y=3.5;
        group.add(bulb,hood);
        const bloom=new THREE.Sprite(halo);bloom.scale.setScalar(22);group.add(bloom);
        const base=new THREE.Mesh(new THREE.CylinderGeometry(2.2,1.9,1,6),iron);
        base.position.y=-2.9;group.add(base);
        const light=new THREE.PointLight(0xffad59,1,73,2);
        light.position.y=1;group.add(light);
        return light;
    }
    const bank=bridge.z-bridge.halfLength;
    const bridgeLamp=lantern(bridge.x+bridge.halfWidth-1,bridge.deckHeight(bank)+20,bank);
    const porchLamp=lantern(house.position.x-17,house.position.y+34,house.position.z+66);
    const animateYard=addCottageYard(house,terrain);
    terrain.updateCottageYard=(time,wet,darkness)=>{
        halo.opacity=.12+.76*darkness;
        bridgeLamp.intensity=.22+2.7*darkness;
        porchLamp.intensity=.28+3.1*darkness;
        animateYard(time,wet);
        house.userData.updateWindows(time);
    };
    terrain.cottageReady = Promise.resolve(true);
}
