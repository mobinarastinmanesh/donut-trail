/* Indexed vegetation meshes with baked vertex colors. */
function loadNaturePack(basePath, groundWeather) {
    function checkedFetch(path) {
        return fetch(path).then(function (response) {
            if (!response.ok) throw new Error(path + ': HTTP ' + response.status);
            return response;
        });
    }
    return Promise.all([
        checkedFetch(basePath + '.json').then(function (response) { return response.json(); }),
        checkedFetch(basePath + '.bin').then(function (response) { return response.arrayBuffer(); })
    ]).then(function (files) {
        var buffer = files[1];
        var material = new THREE.MeshLambertMaterial({vertexColors: THREE.VertexColors});
        if (groundWeather) material.onBeforeCompile = function (shader) {
            shader.uniforms.groundWeather = groundWeather;
            shader.vertexShader = 'varying float upward;\n' + shader.vertexShader.replace(
                '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n upward = normal.y;'
            );
            shader.fragmentShader = 'uniform vec2 groundWeather;\nvarying float upward;\n' + shader.fragmentShader.replace(
                '#include <color_fragment>',
                '#include <color_fragment>\n float bough = smoothstep(.18,.79,upward) * smoothstep(-.02,.08,diffuseColor.g-diffuseColor.r);\n diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.75,.83,.85),bough * groundWeather.y * .83);'
            );
        };
        const treeMaterial=woodlandTreeMaterial(groundWeather);
        return files[0].map(function (item) {
            var geometry = new THREE.BufferGeometry();
            ['POSITION', 'NORMAL', 'COLOR_0'].forEach(function (name) {
                var part = item.attributes[name];
                var attribute = new THREE.BufferAttribute(new Float32Array(buffer, part.offset, part.count * 3), 3);
                geometry.addAttribute({POSITION: 'position', NORMAL: 'normal', COLOR_0: 'color'}[name], attribute);
            });
            var indices = item.attributes.indices;
            geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, indices.offset, indices.count), 1));
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();
            const isTree=item.name.includes('tree_');
            if(isTree) finishForestTree(geometry,item.name);
            return {name:item.name,geometry,material:isTree?treeMaterial:material};
        });
    });
}
