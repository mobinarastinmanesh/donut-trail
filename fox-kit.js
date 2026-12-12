function chooseCubHideout(sites) {
    // Draw without replacement across replays in this tab, including the boundary between bags.
    let used=[];
    try { used=JSON.parse(sessionStorage.getItem('laki.trail.cubSites')) || []; } catch(e) {}
    if(!Array.isArray(used))used=[];
    let choices=sites.filter(site=>!used.includes(site.x));
    if(!choices.length){
        choices=sites.filter(site=>site.x!==used[used.length-1]);
        used=[];
    }
    if(!choices.length)choices=sites;
    const site=choices[Math.floor(Math.random()*choices.length)];
    try { sessionStorage.setItem('laki.trail.cubSites',JSON.stringify([...used,site.x])); } catch(e) {}
    return site;
}

function createFoxKit(scene, terrain, hideouts, onLoad) {
    const cub = new THREE.Group();
    cub.name = 'fox-kit';
    const farBank = terrain.bridge.z - terrain.bridge.halfLength;
    const site=chooseCubHideout(hideouts);
    const meadowX=site.x, meadowZ=site.z;
    cub.visible=false;
    cub.position.set(meadowX, terrain.walkingHeight(meadowX, meadowZ), meadowZ);
    scene.add(cub);
    const actions = {};
    const earTilt = {value:new THREE.Vector3()};
    const headTurn={value:0};
    let alertArmed=true, glance=0;
    const listeningPose = new THREE.Vector3();
    let mixer, currentAction, following = false, frightened = false, fearPose = 0, tremble = 0;
    new THREE.GLTFLoader().load('model/fox-kit/cub.glb', asset => {
        asset.scene.traverse(mesh => {
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            // The cub uses whole-body morph clips. Layer the ear pose above those clips.
            mesh.material.onBeforeCompile = shader => {
                shader.uniforms.earTilt=earTilt;
                shader.uniforms.headTurn=headTurn;
                shader.vertexShader='uniform float headTurn; uniform vec3 earTilt;\n'+shader.vertexShader.replace(
                    '#include <morphtarget_vertex>',
                    '#include <morphtarget_vertex>\n' +
                    'float earTip=smoothstep(13.45,16.3,position.y)*smoothstep(1.0,2.1,abs(position.x));\n' +
                    'transformed+=earTilt*earTip;\n'+
                    'float a=headTurn*smoothstep(1.,6.,position.z)*smoothstep(6.,10.,position.y);\n'+
                    'vec2 neck=transformed.xz-vec2(0.,3.); transformed.xz=vec2(cos(a)*neck.x+sin(a)*neck.y,-sin(a)*neck.x+cos(a)*neck.y)+vec2(0.,3.);'
                );
            };
            mesh.material.map.encoding = THREE.LinearEncoding;
            mesh.material.map.needsUpdate = true;
        });
        cub.add(asset.scene);
        mixer = new THREE.AnimationMixer(asset.scene);
        for (const clip of asset.animations) actions[clip.name] = mixer.clipAction(clip);
        onLoad(true);
    }, undefined, error => {
        console.error('Could not load the fox kit:', error);
        onLoad(false);
    });

    const destination = new THREE.Vector2(meadowX - 3, meadowZ + 3);
    const trail = [];
    const spacing = 38;
    // Keep the recorded route on the mother's footsteps, independent of the cub's side offset.
    const routePosition = new THREE.Vector2(meadowX, meadowZ);
    const offset = new THREE.Vector2();
    let flank = 1;

    function clearFlank(x,z) {
        return !terrain.isInWater(x,z) && terrain.collision.clearGround(x,z,5);
    }
    let wait = 0, remaining = 0;

    function turn(dx, dz, dt) {
        const angle = Math.atan2(dx, dz) - cub.rotation.y;
        cub.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-12 * dt));
    }
    function wander(dt) {
        if (wait > 0) {
            wait -= dt;
            return 0;
        }
        const dx = destination.x - cub.position.x, dz = destination.y - cub.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 1) {
            destination.set(meadowX - 5 + 10 * Math.random(), meadowZ - 5 + 10 * Math.random());
            wait = .6 + Math.random() * 1.3;
            return 0;
        }
        const step = Math.min(distance, 20 * dt);
        cub.position.x += dx / distance * step;
        cub.position.z += dz / distance * step;
        turn(dx, dz, dt);
        return step;
    }
    function canSee(mother) {
        const dx = mother.position.x - cub.position.x, dz = mother.position.z - cub.position.z;
        const distance = Math.hypot(dx, dz);
        return distance < 28 || (distance < 86 &&
            dx * Math.sin(cub.rotation.y) + dz * Math.cos(cub.rotation.y) > .12 * distance);
    }
    function append(x, z, threshold = 1) {
        const last = trail[trail.length - 1];
        const fromX = last ? last.x : cub.position.x;
        const fromZ = last ? last.y : cub.position.z;
        const distance = Math.hypot(x - fromX, z - fromZ);
        if (distance < threshold) return;
        trail.push(new THREE.Vector2(x, z));
        remaining += distance;
    }
    function behind(mother) {
        return new THREE.Vector2(mother.position.x + spacing * Math.sin(mother.rotation.y),
            mother.position.z + spacing * Math.cos(mother.rotation.y));
    }
    function follow(mother, dt) {
        // Keep a distance along the route, including turns, instead of cutting across the river.
        const atCottage = terrain.atCottage(mother.position);
        const startX = cub.position.x, startZ = cub.position.z;
        cub.position.x = routePosition.x;
        cub.position.z = routePosition.y;
        const rightX = Math.cos(mother.rotation.y), rightZ = -Math.sin(mother.rotation.y);
        let width = 0;
        if (frightened) {
            for (const side of [flank,-flank]) {
                for (const gap of [26,19,14]) {
                    const x = mother.position.x + side*gap*rightX, z = mother.position.z + side*gap*rightZ;
                    if ((!atCottage || terrain.atCottage({x,z})) && clearFlank(x,z)) { width = gap; flank = side; break; }
                }
                if (width) break;
            }
        }
        append(mother.position.x, mother.position.z, atCottage ? .0001 : 1);
        const followDistance = atCottage ? 0 : width ? 3 : spacing;
        const excess = Math.max(0, remaining - followDistance);
        const speed = frightened ? 260 : Math.min(230, 64 + 3 * excess);
        const distance = Math.min(excess, dt * speed);
        let budget = distance;
        while (budget > .0001 && trail.length) {
            const point = trail[0], dx = point.x - cub.position.x, dz = point.y - cub.position.z;
            const segment = Math.hypot(dx, dz);
            if (segment <= budget) {
                cub.position.x = point.x;
                cub.position.z = point.y;
                trail.shift();
                budget -= segment;
            } else {
                cub.position.x += dx * budget / segment;
                cub.position.z += dz * budget / segment;
                budget = 0;
            }
        }
        remaining -= distance - budget;
        routePosition.set(cub.position.x,cub.position.z);
        // When the chase ends at a standstill, let the mother pull ahead before merging behind her.
        const holdSide = !frightened && !atCottage && remaining < spacing-1;
        const targetX = holdSide ? offset.x : width*flank*rightX;
        const targetZ = holdSide ? offset.y : width*flank*rightZ;
        const blend = 1-Math.exp(-11*dt);
        offset.x += (targetX-offset.x)*blend;
        offset.y += (targetZ-offset.y)*blend;
        // Limit the offset to the clear strip alongside the route, including bridge rails.
        const lateral = offset.length();
        for (let d=4; lateral>.05 && d<lateral+4; d+=4) {
            const t=Math.min(1,d/lateral);
            if (!clearFlank(cub.position.x+t*offset.x,cub.position.z+t*offset.y)) {
                offset.multiplyScalar((d-4)/lateral);
                break;
            }
        }
        cub.position.x += offset.x;
        cub.position.z += offset.y;
        const dx=cub.position.x-startX, dz=cub.position.z-startZ;
        const moved=Math.hypot(dx,dz);
        if (moved>.01) turn(dx,dz,dt);
        return moved;
    }
    function update(dt, mother, wolfPosition, wolfAlert, wolfChasing) {
        if (!mixer || dt <= 0) return;
        const wasFrightened = frightened;
        const wolfDistance = Math.hypot(wolfPosition.x - cub.position.x, wolfPosition.z - cub.position.z);
        if(wolfDistance>425)alertArmed=true;
        const earlyWarning=following && alertArmed && !wolfChasing && wolfDistance<360;
        if(earlyWarning){alertArmed=false;glance=1.35;}
        glance=Math.max(0,glance-dt);
        frightened = wolfChasing || wolfDistance < (wasFrightened ? 245 : 170);
        if(!following){
            const dx=mother.position.x-cub.position.x, dz=mother.position.z-cub.position.z;
            const distance=Math.hypot(dx,dz);
            const t=THREE.Math.clamp(((site.rockX-cub.position.x)*dx+(site.rockZ-cub.position.z)*dz)/
                Math.max(1,distance*distance),0,1);
            const screened=Math.hypot(cub.position.x+t*dx-site.rockX,cub.position.z+t*dz-site.rockZ)<24;
            cub.visible=mother.position.z<farBank && distance<140 && !screened;
        }
        const found=!following && cub.visible && (canSee(mother) || (frightened &&
            Math.hypot(cub.position.x-mother.position.x,cub.position.z-mother.position.z)<86));
        if(found) {
            following=true;
            routePosition.set(cub.position.x,cub.position.z);
        }
        if(frightened && (found || !wasFrightened)) {
            const side=(cub.position.x-mother.position.x)*Math.cos(mother.rotation.y)-
                (cub.position.z-mother.position.z)*Math.sin(mother.rotation.y);
            flank=side<0?-1:1;
        }
        let step = 0;
        if (following) step = follow(mother, dt);
        else if (!frightened) step = wander(dt);
        const speed = step / dt;
        cub.position.y = terrain.walkingHeight(cub.position.x, cub.position.z);
        const name = speed < 1 ? 'Idle' : !frightened && speed < 52 ? 'Walk' : 'Run';
        const action = actions[name];
        if (action !== currentAction) {
            action.reset().play();
            if (currentAction) currentAction.crossFadeTo(action, .13, false);
            currentAction = action;
        }
        action.setEffectiveTimeScale(name === 'Idle' ? 1 :
            THREE.Math.clamp(speed / (name === 'Walk' ? 23 : 88), .72, 1.9));
        mixer.update(dt);
        listeningPose.set(0,0,0);
        let lookAngle=0;
        if(following && (glance>0 || (wolfAlert && wolfDistance<335))){
            const bearing=Math.atan2(wolfPosition.x-cub.position.x,wolfPosition.z-cub.position.z)-cub.rotation.y;
            lookAngle=THREE.Math.clamp(Math.atan2(Math.sin(bearing),Math.cos(bearing)),-1,1);
            listeningPose.set(1.9*Math.sin(bearing),1.35,1.9*Math.cos(bearing));
        }
        headTurn.value+=(lookAngle-headTurn.value)*(1-Math.exp(-9*dt));
        earTilt.value.lerp(listeningPose,1-Math.exp(-9*dt));
        fearPose += ((frightened ? 1 : 0) - fearPose) * (1 - Math.exp(-10 * dt));
        tremble += dt * 30;
        cub.scale.y = 1 - .10 * fearPose;
        cub.rotation.z = Math.sin(tremble) * .023 * fearPose;
        if(earlyWarning)return 'warning';
        if (frightened && following && (!wasFrightened || found)) return 'frightened';
        if (found) return 'found';
    }
    function returnToBank(mother) {
        if (!following) return;
        frightened = false;
        fearPose = 0;
        cub.scale.y = 1;
        cub.rotation.z = 0;
        trail.length = 0;
        remaining = 0;
        const point = behind(mother);
        cub.position.set(point.x, terrain.walkingHeight(point.x, point.y), point.y);
        routePosition.copy(point);
        offset.set(0,0);
        cub.rotation.y = mother.rotation.y + Math.PI;
        append(mother.position.x, mother.position.z);
    }
    function nuzzle(dt,mother){
        const c=Math.cos(mother.rotation.y),s=Math.sin(mother.rotation.y);
        const side=(cub.position.x-mother.position.x)*c-(cub.position.z-mother.position.z)*s<0?-1:1;
        for(const flank of [side,-side]){
            const x=mother.position.x+flank*10*c-4*s,z=mother.position.z-flank*10*s-4*c;
            if(!clearFlank(x,z))continue;
            const blend=1-Math.exp(-5*dt);
            const nx=cub.position.x+(x-cub.position.x)*blend,nz=cub.position.z+(z-cub.position.z)*blend;
            if(clearFlank(nx,nz))cub.position.set(nx,terrain.walkingHeight(nx,nz),nz);
            break;
        }
        turn(mother.position.x-cub.position.x,mother.position.z-cub.position.z,dt);
        if(currentAction!==actions.Idle){
            actions.Idle.reset().play();
            if(currentAction)currentAction.crossFadeTo(actions.Idle,.16,false);
            currentAction=actions.Idle;
        }
        headTurn.value*=Math.exp(-8*dt);
        earTilt.value.multiplyScalar(Math.exp(-8*dt));
        cub.scale.y=1;cub.rotation.z*=Math.exp(-8*dt);
        mixer.update(dt);
    }
    return {update, nuzzle, returnToBank, get following() { return following; }, position: cub.position};
}
