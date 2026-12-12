function createForestFish(scene, terrain) {
    const fish = [];
    const lake = terrain.lake;
    const loader = new THREE.GLTFLoader();
    function populate(species, routes) {
        loader.load('model/fish/'+species+'.glb', asset => {
            asset.scene.traverse(mesh => {
                if (!mesh.isMesh) return;
                mesh.material.map.encoding = THREE.LinearEncoding;
                mesh.material.map.needsUpdate = true;
            });
            routes.forEach((route,i) => {
                const model = asset.scene.clone();
                model.name = species+'-fish-'+i;
                model.scale.setScalar(.78+.09*(i%4));
                const mixer = new THREE.AnimationMixer(model);
                const swim = mixer.clipAction(asset.animations[0]).play();
                swim.time = (i*.29)%1;
                swim.timeScale = .9+.07*(i%5);
                const member = {model,mixer,route,angle:i*2.39,river:species==='river'};
                place(member);
                fish.push(member);
                scene.add(model);
                terrain.habitatVisibility.add(model,700);
            });
        }, undefined, error => console.error('Could not load the '+species+' fish:',error));
    }

    function place(member) {
        const {model,route,angle,river} = member;
        const {width,depth} = route;
        const x = route.x + width*Math.cos(angle);
        const z = route.z + (river ? terrain.riverCenter(x) : 0) + depth*Math.sin(angle);
        const dx = -width*Math.sin(angle);
        let dz = depth*Math.cos(angle);
        if (river) dz += (terrain.riverCenter(x+1)-terrain.riverCenter(x-1))*.5*dx;
        const bed = terrain.heightAt(x,z);
        const y = bed + (lake.waterY-bed)*(.55+.045*Math.sin(angle*2));
        model.position.set(x,y,z);
        model.rotation.set(0,Math.atan2(dx,dz),.055*Math.cos(angle),'YXZ');
    }

    // Give each river fish its own stretch, leaving the lake mouth to the lake fish.
    const riverRoutes = [];
    function addRiverReach(start, end, count) {
        const spacing = (end-start)/(count-1);
        for (let i=0; i<count; i++) {
            const n = riverRoutes.length;
            riverRoutes.push({x:start+i*spacing+15*Math.sin(n*2.4), z:6*Math.sin(n*1.7),
                width:36+(n%4)*4, depth:8+n%4, speed:.23+.023*(n%5)});
        }
    }
    addRiverReach(-3100,40,20);
    addRiverReach(360,3100,17);
    populate('river',riverRoutes);

    // Small local loops around the open water and near the center of the lake.
    const lakeRoutes = [];
    function addLakeRing(count, radius, phase) {
        for (let i=0; i<count; i++) {
            const a = phase + 2*Math.PI*i/count;
            lakeRoutes.push({x:lake.x+lake.radiusX*radius*Math.cos(a),
                z:lake.z+lake.radiusZ*radius*Math.sin(a), width:8+i%4,
                depth:9+i%3, speed:.38+.025*(i%5)});
        }
    }
    addLakeRing(7,.64,.26);
    addLakeRing(3,.23,1.1);
    populate('lake',lakeRoutes);

    return function updateFish(dt) {
        for (const member of fish) {
            member.angle += member.route.speed*dt;
            place(member);
            if (member.model.visible) member.mixer.update(dt);
        }
    };
}
