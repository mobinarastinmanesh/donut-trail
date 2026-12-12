function createForestBirds(scene, terrain, stones, trees) {
    const bridge = terrain.bridge;
    function bank(x, z) {
        return new THREE.Vector3(x, terrain.heightAt(x,z), z);
    }
    function post(side, index) {
        const z = bridge.z - bridge.halfLength + index * bridge.halfLength / 3;
        return new THREE.Vector3(bridge.x + side * (bridge.halfWidth-1), bridge.deckHeight(z)+17, z);
    }
    const flock = [];
    const loader = new THREE.GLTFLoader();
    const species = ['orange','cartoon','yinwu','big'];
    const territories = {orange:[], cartoon:[], yinwu:[], big:[]};
    forestHabitats(terrain.size, trees, 6, 19531, (x,z,random) => {
        const model = species[Math.floor(random()*species.length)];
        const size = .85+random()*.29;
        if (model === 'big' || model === 'yinwu') {
            territories[model].push({orbit:true,x,z,y:terrain.heightAt(x,z)+145,
                width:42+random()*52, depth:48+random()*58, speed:.23+random()*.17, size});
        } else {
            const end = bank(x+30+random()*19,z+random()*45-22);
            const start = bank(x,z);
            for (let i=0; i<=6; i++) {
                const px = x+(end.x-x)*i/6, pz = z+(end.z-z)*i/6;
                if (terrain.isWaterArea(px,pz) || terrain.nearHouse(px,pz,10) || stones.blocks(px,pz,7) ||
                    trees.children.some(t => Math.hypot(px-t.position.x,pz-t.position.z)<14*t.scale.x)) return;
            }
            territories[model].push({perches:[start,end],rest:2+random()*3,
                flight:.8+random(),height:12+random()*19,size});
        }
    });
    function populate(model, routes) {
        loader.load('model/bird/' + model + '.glb', asset => {
            asset.scene.traverse(mesh => {
                if (!mesh.isMesh) return;
                mesh.material.map.encoding = THREE.LinearEncoding;
                mesh.material.map.needsUpdate = true;
                mesh.castShadow = true;
            });
            routes.concat(territories[model]).forEach((route,i) => {
                const bird = asset.scene.clone();
                bird.name = model + '-bird-' + (i+1);
                if (route.perches) bird.position.copy(route.perches[0]);
                else flyOrbit(bird,route,i*.8);
                bird.scale.setScalar(route.size);
                let mixer;
                if (asset.animations.length) {
                    mixer = new THREE.AnimationMixer(bird);
                    const action = mixer.clipAction(asset.animations[0]).play();
                    action.time = i * 1.37;
                    action.setEffectiveTimeScale(1-(i%5)*.07);
                }
                flock.push({bird, mixer, route, time:i*.8});
                scene.add(bird);
                terrain.habitatVisibility.addWildlife(bird,850);
            });
        }, undefined, error => console.error('Could not load bird:', model, error));
    }
    populate('orange', []);
    populate('cartoon', [
        {perches:[bank(-19,-91),bank(-36,-116)], rest:2.4, flight:.56, height:8, size:1}
    ]);
    populate('yinwu', [
        {perches:[stones.perch,post(-1,1)], rest:3.1, flight:6.5, height:75, bend:53, size:1}
    ]);
    populate('big', [
        {orbit:true, x:760,z:980,y:terrain.heightAt(760,980)+145, size:1}
    ]);

    function flyOrbit(bird,route,time) {
        const {x:cx=14,z:cz=-442,y:cy=25,width=78,depth=118,speed=.40} = route;
        const a=time*speed+.45;
        const x=cx+width*Math.cos(a), z=cz+depth*Math.sin(a);
        const y=cy+10*Math.sin(2*a+.5);
        const dx=-width*Math.sin(a), dz=depth*Math.cos(a);
        bird.position.set(x,y,z);
        bird.rotation.set(.33-Math.atan2(20*Math.cos(2*a+.5),Math.hypot(dx,dz)),
            Math.atan2(dx,dz),-.19-.09*Math.sin(a),'YXZ');
    }

    return function updateBirds(dt) {
        for (const member of flock) {
            const {bird, mixer, route} = member;
            if (route.orbit) {
                member.time+=dt;
                flyOrbit(bird,route,member.time);
                if (mixer && bird.children[0].visible) mixer.update(dt);
                continue;
            }
            const leg = route.rest + route.flight;
            member.time = (member.time + dt) % (2*leg);
            const index = Math.floor(member.time/leg);
            const start = route.perches[index], end = route.perches[1-index];
            const phase = member.time % leg;
            const progress = THREE.Math.clamp((phase-route.rest)/route.flight,0,1);
            bird.position.copy(start).lerp(end,progress);
            bird.position.y += route.height * 4*progress*(1-progress);
            let dx=end.x-start.x, dz=end.z-start.z;
            if (route.bend) {
                const length=Math.hypot(dx,dz);
                const nx=dz/length, nz=-dx/length;
                const arc=route.bend*Math.sin(Math.PI*progress);
                bird.position.x+=nx*arc; bird.position.z+=nz*arc;
                const tangent=route.bend*Math.PI*Math.cos(Math.PI*progress);
                dx+=nx*tangent; dz+=nz*tangent;
                bird.rotation.z=.23*Math.sin(Math.PI*progress);
            }
            const heading = Math.atan2(dx,dz);
            const glance = .62*Math.sin(phase*Math.PI/route.rest) * Number(phase<route.rest);
            const turn = heading + glance - bird.rotation.y;
            bird.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn)) * (1-Math.exp(-7*dt));
            bird.rotation.x = -.22*Math.sin(2*Math.PI*progress);
            if (mixer && bird.children[0].visible) mixer.update(dt);
        }
    };
}
