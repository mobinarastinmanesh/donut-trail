/* The adult and kit use the same painted coat and motions from the supplied fox model. */
function createPlayerFox(onReady, onError) {
    const player = new THREE.Group();
    const data = player.userData;
    data.ready = false;
    data.actions = {};
    data.tailLift = {value:0};
    player.rotation.order='YXZ';
    new THREE.GLTFLoader().load('model/fox-kit/vixen.glb', asset => {
        const model = asset.scene;
        model.traverse(mesh => {
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            sampleFoxFur(mesh.material.map);
            mesh.material.onBeforeCompile=shader=>{
                shader.uniforms.tailLift=data.tailLift;
                shader.vertexShader='uniform float tailLift;\n'+shader.vertexShader.replace(
                    '#include <morphtarget_vertex>',
                    '#include <morphtarget_vertex>\ntransformed.y+=tailLift*smoothstep(6.,15.,-position.z);'
                );
            };
            mesh.material.map.encoding = THREE.LinearEncoding;
            mesh.material.map.needsUpdate = true;
        });
        // The player group is scaled by 30. Normalize the resting pose to one unit
        // inside that group and face the game's forward direction (-Z).
        const bounds = new THREE.Box3().setFromObject(model);
        const scale = 1 / (bounds.max.y - bounds.min.y);
        data.modelScale=scale;
        model.scale.setScalar(scale);
        model.position.y = -bounds.min.y * scale;
        model.rotation.y = Math.PI;
        player.add(model);

        data.mixer = new THREE.AnimationMixer(model);
        for (const clip of asset.animations) data.actions[clip.name] = data.mixer.clipAction(clip);
        data.ready = true;
        onReady();
    }, undefined, onError);
    return player;
}

function animatePlayerFox(player, delta, moving, backwards, sprinting) {
    const data = player.userData;
    if (!data.ready) return;
    const name = !moving ? 'Idle' : sprinting ? 'Run' : 'Walk';
    const action = data.actions[name];
    if (action !== data.animation) {
        action.reset().play();
        if (data.animation) data.animation.crossFadeTo(action, .15, false);
        data.animation = action;
    }
    const pace = name === 'Walk' ? 1.65 : name === 'Run' ? 1.4 : 1;
    action.setEffectiveTimeScale(backwards ? -pace : pace);
    data.mixer.update(delta);
}

// Fit the body to the support under its paws, then lift only the tail over local crests.
function groundPlayerFox(fox,terrain) {
    const {x,z}=fox.position, yaw=fox.rotation.y, sin=Math.sin(yaw), cos=Math.cos(yaw);
    function floor(side,back) {
        return terrain.walkingHeight(x+side*cos+back*sin,z-side*sin+back*cos);
    }
    fox.position.y=floor(0,0);
    const pitch=Math.atan2(floor(0,-10)-floor(0,10),20);
    const roll=Math.atan2(floor(5,0)-floor(-5,0),10);
    fox.rotation.x=pitch;
    fox.rotation.z=roll;
    if(!fox.userData.ready)return;
    let lift=0;
    for(const back of [17,22,27,30]) {
        const rise=Math.max(floor(-3,back*Math.cos(pitch)),floor(3,back*Math.cos(pitch)));
        lift=Math.max(lift,rise-fox.position.y+back*Math.sin(pitch)+.9);
    }
    fox.userData.tailLift.value=lift/(fox.scale.y*fox.userData.modelScale*Math.cos(pitch)*Math.cos(roll));
}
