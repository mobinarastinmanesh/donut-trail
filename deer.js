function createForestDeer(scene, terrain, trees, stones) {
    const herd = [];
    // The first two clearings flank the trail. The others lie in open woodland.
    const clearings = [
        {z:-182, side:1, offset:91, width:31, depth:43, speed:14, size:.94},
        {z:-625, side:-1, offset:99, width:28, depth:48, speed:12, size:.87},
        {x:710,z:895, width:40, depth:51, speed:16, size:1.04},
        {x:-1060,z:610, width:39, depth:53, speed:13, size:.97},
        {x:625,z:-1380, width:32, depth:49, speed:15, size:1}
    ];

    forestHabitats(terrain.size, trees, 8, 7433, (x,z,random) => {
        clearings.push({x,z, width:28+random()*32, depth:35+random()*36,
            speed:11+random()*6, size:.86+random()*.23});
    });

    function findLoop(clearing) {
        const {side, offset, width, depth} = clearing;
        // Test the whole loop before spawning. The same trunks stay in place when
        // their placeholder meshes are replaced by the textured tree models.
        for (const shiftZ of [0, -55, 55, -110, 110]) {
            const z = clearing.z + shiftZ;
            for (const shiftX of [0, 40, -20, 85]) {
                const x = clearing.x === undefined ? terrain.pathCenter(z) + side*(offset+shiftX) : clearing.x+shiftX;
                const trunks = trees.children.filter(tree =>
                    Math.abs(tree.position.x-x) < width+43 && Math.abs(tree.position.z-z) < depth+43);
                let safe = true;
                for (let i=0; i<56 && safe; i++) {
                    const a = i*2*Math.PI/56;
                    const px = x + width*Math.cos(a), pz = z + depth*Math.sin(a);
                    safe = !stones.blocks(px,pz,18) && !terrain.isWaterArea(px,pz) && !terrain.nearHouse(px,pz,21) &&
                        trunks.every(tree => Math.hypot(px-tree.position.x,pz-tree.position.z) > 24+10*tree.scale.x);
                }
                if (safe && Math.abs(x)+width < terrain.size/2-50 && Math.abs(z)+depth < terrain.size/2-50) return {x,z};
            }
        }
        return null;
    }

    function place(deer) {
        const {model, loop, route, angle, direction} = deer;
        const x = loop.x + route.width*Math.cos(angle), z = loop.z + route.depth*Math.sin(angle);
        const dx = -direction*route.width*Math.sin(angle), dz = direction*route.depth*Math.cos(angle);
        const length = Math.hypot(dx,dz), fx = dx/length, fz = dz/length;
        for(const {solid,offset} of deer.body) {
            solid.x=x+fx*offset;
            solid.z=z+fz*offset;
        }
        model.position.set(x,terrain.heightAt(x,z),z);
        const rise = terrain.heightAt(x+7*fx,z+7*fz) - terrain.heightAt(x-7*fx,z-7*fz);
        model.rotation.set(-Math.atan2(rise,14),Math.atan2(dx,dz),0,'YXZ');
    }

    new THREE.GLTFLoader().load('model/deer/stag.glb', asset => {
        asset.scene.traverse(mesh => {
            if (!mesh.isMesh) return;
            applyWoodlandCoat(mesh,false);
            mesh.material.map.encoding = THREE.LinearEncoding;
            mesh.material.map.needsUpdate = true;
            mesh.castShadow = true;
        });
        clearings.forEach((route,i) => {
            const loop = findLoop(route);
            if (!loop) return;
            const model = asset.scene.clone();
            model.name = 'forest-deer-' + (i+1);
            model.scale.setScalar(route.size);
            const mixer = new THREE.AnimationMixer(model);
            const walk = mixer.clipAction(THREE.AnimationClip.findByName(asset.animations,'Walk'));
            const browse = mixer.clipAction(THREE.AnimationClip.findByName(asset.animations,'Browse'));
            walk.play();
            walk.time = i*.19;
            walk.timeScale = route.speed/(19*route.size);
            const deer = {model, loop, route, angle:1.9+i*1.23, direction:i%2 ? -1 : 1,
                body:[[-7,5.3],[0,5.3],[7,4.7],[13,3.8],[18,3]].map(([offset,radius])=>({
                    offset:offset*route.size,solid:terrain.collision.circle(loop.x,loop.z,radius*route.size,'deer')
                })),
                mixer, walk, browse, resting:false, untilChange:3+(i*1.45)%8};
            place(deer);
            herd.push(deer);
            scene.add(model);
            terrain.habitatVisibility.addWildlife(model,1150);
        });
    }, undefined, error => console.error('Could not load the deer:',error));

    return function updateDeer(dt,fox) {
        for (const deer of herd) {
            deer.untilChange -= dt;
            if (deer.untilChange <= 0) {
                deer.resting = !deer.resting;
                const from = deer.resting ? deer.walk : deer.browse;
                const to = deer.resting ? deer.browse : deer.walk;
                from.fadeOut(.22);
                to.reset().fadeIn(.22).play();
                deer.untilChange = deer.resting ? 1.8+Math.random()*1.7 : 6+Math.random()*5;
            }
            if (!deer.resting) {
                const {angle, route} = deer;
                const tangent = Math.hypot(route.width*Math.sin(angle),route.depth*Math.cos(angle));
                deer.angle += deer.direction*route.speed*dt/tangent;
                place(deer);
                if (Math.hypot(deer.model.position.x-fox.position.x,deer.model.position.z-fox.position.z)<60 &&
                    deer.body.some(part=>terrain.collision.overlapsFox(part.solid,fox))) {
                    deer.angle=angle;
                    deer.direction*=-1;
                    place(deer);
                }
            }
            if (deer.model.children[0].visible) deer.mixer.update(dt);
        }
    };
}
