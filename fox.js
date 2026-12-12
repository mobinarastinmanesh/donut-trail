/* The adult and kit use the same painted coat and motions from the supplied fox model. */
function createPlayerFox(onReady, onError) {
    const player = new THREE.Group();
    const data = player.userData;
    data.ready = false;
    data.actions = {};
    new THREE.GLTFLoader().load('model/fox-kit/vixen.glb', asset => {
        const model = asset.scene;
        model.traverse(mesh => {
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            sampleFoxFur(mesh.material.map);
            mesh.material.map.encoding = THREE.LinearEncoding;
            mesh.material.map.needsUpdate = true;
        });
        // The player group is scaled by 30. Normalize the resting pose to one unit
        // inside that group and face the game's forward direction (-Z).
        const bounds = new THREE.Box3().setFromObject(model);
        const scale = 1 / (bounds.max.y - bounds.min.y);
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
