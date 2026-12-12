/* The visual faces +Z. Movement and contact distances use forest world units. */
function createForestWolf(scene, terrain) {
    const wolf = new THREE.Group();
    wolf.name = 'forest-wolf';
    let animate = null;
    new THREE.GLTFLoader().load('model/wolf/wolf.glb', function (asset) {
        const model=asset.scene;
        model.scale.setScalar(41);
        model.traverse(part=>{
            if(!part.isMesh)return;
            part.castShadow=true;
            // Match the forest renderer's legacy output transform for painted coat colors.
            applyWoodlandCoat(part,true);
            part.material.map.encoding=THREE.LinearEncoding;
            part.material.map.needsUpdate=true;
        });
        wolf.add(model);
        const mixer=new THREE.AnimationMixer(model);
        mixer.clipAction(asset.animations[0]).play();
        // Advance the supplied gait by distance travelled so its feet follow game speed.
        animate=step=>mixer.update(step/78);
    }, undefined, function (error) {
        console.warn('Using the fallback wolf:', error);
        animate=createFallbackWolf(wolf);
    });
    const denZ = terrain.fork.middle, denX = terrain.pathCenter(denZ);
    wolf.position.set(denX, terrain.heightAt(denX, denZ), denZ);
    scene.add(wolf);
    let state = 'patrol', patrolSide = 1, armed = true;

    let timeInCover=0, warned=false, warningAge=0, nextCallIn=0;
    function update(dt, player) {
        if (!animate) return;
        const pos = wolf.position;
        const gap = Math.hypot(player.x-pos.x, player.z-pos.z);
        const inside = Math.abs(player.x-terrain.pathCenter(player.z)) < 85
            && Math.abs(player.z-denZ) < 400;
        const sheltered=terrain.fork.sheltered(player.x,player.z);
        timeInCover=state==='chase' && sheltered && gap>40 ? timeInCover+dt : 0;
        if (gap > 145) armed = true;
        let event;
        nextCallIn=Math.max(0,nextCallIn-dt);
        if(state==='patrol'){
            if(gap>360){warned=false;warningAge=0;}
            if(warned)warningAge+=dt;
            else if(armed && gap<285 && nextCallIn===0){
                warned=true;
                nextCallIn=4;
                event='warning';
            }
        }
        if (state === 'chase') {
            if (timeInCover >= 1.2 || gap > 335 || Math.hypot(player.x-denX, player.z-denZ) > 1050) {
                state = 'return';
                event = 'escaped';
            } else if (gap < 22) {
                state = 'return';
                armed = false;
                event = 'caught';
            }
        } else if (state === 'patrol' && armed && warningAge>=1.15 && !sheltered && inside && gap < 140) {
            state = 'chase';
            event = 'spotted';
        }

        let x = denX, z = denZ, speed = 64;
        if (state === 'patrol') {
            z += patrolSide*66;
            x = terrain.pathCenter(z) + patrolSide*35;
            speed = 24;
        } else if (state === 'chase') {
            x = player.x;
            z = player.z;
            speed = 115;
        }
        const dx = x-pos.x, dz = z-pos.z, distance = Math.hypot(dx, dz);
        const step = Math.min(distance, speed*dt);
        if (distance > .01) {
            pos.x += dx/distance*step;
            pos.z += dz/distance*step;
            pos.y = terrain.heightAt(pos.x, pos.z);
            const angle = Math.atan2(dx, dz)-wolf.rotation.y;
            wolf.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle))*Math.min(1,dt*10);
        }
        if (distance <= step) {
            if (state === 'return') {state='patrol';warned=false;warningAge=0;}
            else if (state === 'patrol') patrolSide *= -1;
        }
        animate(step,state);
        return event;
    }
    return {model:wolf, update, get alerting(){return state==='patrol' && warned && warningAge<4;}, get chasing(){return state === 'chase';}};
}

function createFallbackWolf(wolf) {
    const coat = 0x667277, mane = 0x47535b, pale = 0xb9bdb3, charcoal = 0x293438;
    const facet = new THREE.IcosahedronGeometry(1, 0);
    const materials = new Map();

    function part(parent, geometry, color, x, y, z, width, height, length) {
        if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({color, flatShading:true}));
        const mesh = new THREE.Mesh(geometry, materials.get(color));
        mesh.position.set(x, y, z);
        mesh.scale.set(width, height, length);
        parent.add(mesh);
        return mesh;
    }
    const body = new THREE.Group();
    wolf.add(body);
    // Tapered cross-sections give the coat a continuous silhouette and a dark dorsal stripe.
    function pelt(parent, rings, palette) {
        const geometry = new THREE.Geometry(), sides = 10;
        for (const [z, y, width, height] of rings) {
            for (let i=0; i<sides; i++) {
                const angle = 2*Math.PI*i/sides;
                geometry.vertices.push(new THREE.Vector3(width*Math.sin(angle), y+height*Math.cos(angle), z));
            }
        }
        for (let band=1; band<rings.length; band++) {
            for (let i=0; i<sides; i++) {
                const a=(band-1)*sides+i, b=(band-1)*sides+(i+1)%sides;
                const color=palette[Math.min(i,sides-1-i)];
                for (const indices of [[a,a+sides,b],[b,a+sides,b+sides]]) {
                    const face=new THREE.Face3(...indices);
                    face.color.setHex(color);
                    geometry.faces.push(face);
                }
            }
        }
        for (let i=1; i<sides-1; i++) {
            const end=(rings.length-1)*sides;
            const back=new THREE.Face3(0,i,i+1), front=new THREE.Face3(end,end+i+1,end+i);
            back.color.setHex(palette[2]);front.color.copy(back.color);
            geometry.faces.push(back,front);
        }
        geometry.computeFaceNormals();
        const mesh=new THREE.Mesh(geometry, fur);
        parent.add(mesh);
        return mesh;
    }
    const fur = new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors, flatShading:true});
    const silver=0x94a1a1, cream=0xd4cfc0;
    const backColors=[mane,0x59666e,coat,silver,pale];
    pelt(body,[[-20,18,3,4],[-14,19,7,9],[-6,20,7.5,8],[4,21,9,10],[11,22,8,11],[15,24,5,7]],backColors);
    const head=new THREE.Group();
    head.position.set(0,27,11);
    body.add(head);
    pelt(head,[[-7,-1,6,8],[-2,1,8.4,9],[4,2,7.6,7],[8,1,5.3,4.7],[15,.7,3.2,2.7]],
        [mane,coat,silver,pale,cream]);
    part(head,facet,charcoal,0,1.8,15.4,3.1,2.3,2.2);
    part(head,facet,0x574d4b,0,-1.25,10.8,3.6,1.65,5.2);
    part(head,facet,pale,0,-2.35,10,3.7,1.65,4.9);
    const ear = new THREE.ConeGeometry(1,1,4);
    for (const side of [-1,1]) {
        const outer=part(head,ear,mane,side*5,10,-1,4,10,3.7);
        outer.rotation.z=-side*.18;
        part(head,ear,0xb09991,side*5.1,10,-.1,2.55,7.5,3.25).rotation.z=outer.rotation.z;
        const x=side*5.65;
        part(head,facet,charcoal,x,3.8,6.6,2.25,1.95,2.15);
        part(head,facet,0xf4b956,x+side*.65,3.9,7.8,1.45,1.4,1.4);
        part(head,facet,charcoal,x+side*.9,4,8.65,.64,.98,.62);
        part(head,facet,cream,x,6.15,6.3,2.3,.82,1.6).rotation.z=side*.19;
        // Cheek ruffs sweep back from the muzzle into the shoulder mantle.
        for (let i=0;i<3;i++) {
            const tuft=part(head,ear,i===0?pale:silver,side*(6.4+i*.35),-i*1.35,2-i*2.7,2.9,7.4,3.4);
            tuft.rotation.set(-2.44,0,-side*.49);
        }
    }
    const tail=new THREE.Group();
    tail.position.set(0,20,-16);
    body.add(tail);
    pelt(tail,[[-20,-12,1,1.8],[-15,-10,3.5,4.4],[-9,-6,5.2,5.3],[-3,-2,4,4],[1,0,2.8,3]],
        [mane,mane,coat,silver,pale]);
    const legs=[];
    for (const side of [-1,1]) {
        for (const end of [-1,1]) {
            const hip=new THREE.Group(), ankle=new THREE.Group();
            hip.position.set(side*4.8,17,end*10);
            body.add(hip);
            part(hip,facet,coat,0,-4,0,3.4,7,end<0?5.2:3.7);
            ankle.position.set(0,-8,end<0?-1.6:0);
            hip.add(ankle);
            part(ankle,facet,silver,0,-3.4,-.8,2.1,5.2,2.3);
            part(ankle,facet,charcoal,0,-7.2,1.1,2.6,2.1,4);
            legs.push({hip,ankle,phase:side*end});
        }
    }

    body.traverse(part=>{if(part.isMesh)part.castShadow=true;});
    let stride=0;
    return function animate(step,state){
        stride += step*.15;
        const swing = Math.sin(stride);
        for (const leg of legs) {
            leg.hip.rotation.x = leg.phase*swing*.68;
            leg.ankle.rotation.x = .55*Math.max(0,-leg.phase*Math.cos(stride));
        }
        head.rotation.x = (state === 'chase' ? .14 : -.04) + Math.cos(2*stride)*.035;
        body.position.y = Math.abs(Math.cos(stride))*(state === 'chase' ? 1.6 : .6);
        tail.rotation.y = swing*.17;
    };
}
