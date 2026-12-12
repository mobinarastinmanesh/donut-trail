/* Height samples match the same triangles used to render the terrain. */
function createForestTerrain() {
    var size = 7000, segments = 224, step = size / segments, half = size / 2;
    var base = -50;
    var lake = {x: 195, z: -350, radiusX: 115, radiusZ: 145, waterY: -55, extent: 1.3};
    var samples = [];
    var bridge = {x: 10, z: -371, halfWidth: 26, halfLength: 112};
    function riverCenter(x) { return -350 + 25 * Math.sin((x - 195) / 180); }

    function lakeBoundary(angle) {
        return 1 + .10 * Math.sin(3 * angle + .4) + .055 * Math.sin(5 * angle - .8) + .035 * Math.sin(2 * angle + 1.2);
    }
    function lakeRatio(x, z) {
        var dx = (x - lake.x) / lake.radiusX;
        var dz = (z - lake.z) / lake.radiusZ;
        return Math.sqrt(dx * dx + dz * dz) / lakeBoundary(Math.atan2(dz, dx));
    }
    function smoothstep(a, b, x) {
        var t = Math.max(0, Math.min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
    }
    function sampleHeight(x, z) {
        var land = base + 12 * Math.sin(x / 240) * Math.cos(z / 290)
            + 7 * Math.sin((x + z) / 180) + 5 * Math.sin(z / 100);
        var bank = smoothstep(.78, 1.25, lakeRatio(x, z));
        var lakeLand = (lake.waterY - 18) * (1 - bank) + land * bank;
        var riverBank = smoothstep(25, 68, Math.abs(z - riverCenter(x)));
        var riverLand = (lake.waterY - 16) * (1 - riverBank) + land * riverBank;
        return Math.min(lakeLand, riverLand);
    }

    for (var row = 0; row <= segments; row++) {
        for (var col = 0; col <= segments; col++) {
            samples.push(sampleHeight(-half + col * step, -half + row * step));
        }
    }
    function heightAt(x, z) {
        var gx = Math.max(0, Math.min(segments - 0.000001, (x + half) / step));
        var gz = Math.max(0, Math.min(segments - 0.000001, (z + half) / step));
        var ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
        var index = iz * (segments + 1) + ix;
        var h00 = samples[index], h10 = samples[index + 1];
        var h01 = samples[index + segments + 1], h11 = samples[index + segments + 2];
        if (fx + fz <= 1) return h00 + fx * (h10 - h00) + fz * (h01 - h00);
        return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
    }
    var farBank = heightAt(bridge.x, bridge.z - bridge.halfLength);
    var nearBank = heightAt(bridge.x, bridge.z + bridge.halfLength);
    bridge.deckHeight = function (z) {
        var t = (z - bridge.z + bridge.halfLength) / (2 * bridge.halfLength);
        return (1 - t) * farBank + t * nearBank + 0.6 + 4 * t * (1 - t) * 16;
    };
    return {
        size: size, segments: segments, base: base, samples: samples,
        lake: lake, bridge: bridge, riverCenter: riverCenter, lakeBoundary: lakeBoundary, lakeRatio: lakeRatio,
        onBridge: function (x, z) { return Math.abs(x - bridge.x) < bridge.halfWidth && Math.abs(z - bridge.z) < bridge.halfLength; },
        isWaterArea: function (x, z) { return lakeRatio(x, z) < 1.35 || Math.abs(z - riverCenter(x)) < 75; },
        walkingHeight: function (x, z) {
            return this.onBridge(x, z) ? bridge.deckHeight(z) : heightAt(x, z);
        },
        heightAt: heightAt,
        isInWater: function (x, z) {
            return !this.onBridge(x, z) && (lakeRatio(x, z) < lake.extent || Math.abs(z - riverCenter(x)) < 68) && heightAt(x, z) < lake.waterY;
        }
    };
}

/* An original, lightweight forest built from shared Three.js shapes. */
function createForest(scene, trees) {
    var terrain = createForestTerrain();
    terrain.collision = createForestCollision();
    const fork = terrain.fork = {start:terrain.bridge.z-terrain.bridge.halfLength-85, length:540, bend:190, halfWidth:32};
    fork.middle = fork.start - fork.length/2;
    fork.center = function(z) {
        const progress = THREE.Math.clamp((fork.start-z)/fork.length,0,1);
        return pathCenter(z)-fork.bend*Math.sin(Math.PI*progress);
    };
    fork.contains = function(x,z,margin=0) {
        return z<=fork.start+margin && z>=fork.start-fork.length-margin &&
            Math.abs(x-fork.center(z))<=fork.halfWidth+margin;
    };
    fork.sheltered = function(x,z) {
        return fork.contains(x,z) && pathCenter(z)-fork.center(z)>80;
    };
    var groundY = terrain.base;
    var seed = 1937;
    function random() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    }
    function material(color) { return new THREE.MeshLambertMaterial({color: color}); }
    var loader = new THREE.TextureLoader();
    var grassTexture = loader.load('texture/forest-floor.png');
    grassTexture.wrapS = grassTexture.wrapT = THREE.RepeatWrapping;
    grassTexture.repeat.set(42, 42);
    grassTexture.anisotropy = 4;
    var soilTexture = loader.load('texture/forest-soil.png');
    soilTexture.wrapT = THREE.RepeatWrapping;
    soilTexture.anisotropy = 4;
    terrain.groundWeather = {value: new THREE.Vector2()};
    var grass = new THREE.MeshLambertMaterial({color: 0xe1e8d0, map: grassTexture});
    // Blend the path into the ground material itself. A separate coplanar
    // trail mesh competes with the grass in the depth buffer and flickers.
    grass.onBeforeCompile = function (shader) {
        shader.uniforms.groundWeather = terrain.groundWeather;
        shader.uniforms.forkShape = {value:new THREE.Vector4(fork.start,fork.length,fork.bend,fork.halfWidth)};
        shader.uniforms.forestSoil = {value: soilTexture};
        shader.vertexShader = 'varying float vGroundHeight; varying vec2 vForestGround;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vForestGround = vec2(position.x, -position.y); vGroundHeight = position.z;'
        );
        shader.fragmentShader = 'uniform vec4 forkShape;\nuniform vec2 groundWeather;\nuniform sampler2D forestSoil;\nvarying float vGroundHeight; varying vec2 vForestGround;\n' + shader.fragmentShader.replace(
            '#include <map_fragment>',
            [
                '#include <map_fragment>',
                'float trailCenter = 34.0 * sin(vForestGround.y / 330.0) + 10.0 * sin(vForestGround.y / 105.0);',
                'float trailHalfWidth = 58.0 + 9.0 * sin(vForestGround.y / 170.0) + 5.0 * sin(vForestGround.y / 73.0);',
                'float trailDistance = abs(vForestGround.x - trailCenter) / trailHalfWidth;',
                'float trailBlend = 1.0 - smoothstep(0.44, 1.0, trailDistance);',
                'float forkT = clamp((forkShape.x-vForestGround.y)/forkShape.y,0.,1.);',
                'float forkX = trailCenter-forkShape.z*sin(forkT*3.14159265);',
                'float footpath = 1.-smoothstep(.38,1.,abs(vForestGround.x-forkX)/forkShape.w);',
                'footpath *= .72*step(.001,forkT)*step(forkT,.999);',
                'float across = footpath>trailBlend ? (vForestGround.x-forkX)/forkShape.w : (vForestGround.x-trailCenter)/trailHalfWidth;',
                'trailBlend = max(trailBlend,footpath);',
                'vec2 trailUV = vec2(0.5 + 0.5*across, (vForestGround.y + 3200.0) / 150.0);',
                'vec4 soilTexel = mapTexelToLinear(texture2D(forestSoil, trailUV));',
                'diffuseColor.rgb = mix(diffuseColor.rgb, soilTexel.rgb * vec3(0.906, 0.847, 0.741), trailBlend);',
                'diffuseColor.rgb *= mix(vec3(1.),vec3(.69,.75,.78),groundWeather.x);',
                'float cover = .78 + .13*sin(vForestGround.x*.046 + sin(vForestGround.y*.053)) + .09*cos(vForestGround.y*.11);',
                'vec3 snow = vec3(.83,.88,.90) * (.78 + .22 * soilTexel.g);',
                'diffuseColor.rgb = mix(diffuseColor.rgb,snow,groundWeather.y * cover * (1.-.78*trailBlend));',
                'float channel = abs(vForestGround.y + 350. - 25.*sin((vForestGround.x-195.)/180.));',
                'float basin = length((vForestGround-vec2(195.,-350.))/vec2(115.,145.));',
                'float wetBed = (1.-smoothstep(-12.,-4.,vGroundHeight))*max(1.-smoothstep(50.,68.,channel),1.-smoothstep(.85,1.3,basin));',
                'diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.36,.32)*(.67+.65*soilTexel.g),wetBed);'
            ].join('\n')
        );
    };
    var trunk = material(0x866444);
    var leaf = [material(0x658a3a), material(0x789b47), material(0x8cad51)];
    var pine = [material(0x587c38), material(0x6d9141), material(0x83a44c)];
    var rocks = [material(0x828778), material(0x989d8d), material(0x747c6c)];
    var mushroomStem = material(0xe9ddb7);
    var mushroomCap = material(0xd0784b);
    var sphere = new THREE.SphereGeometry(1, 10, 7);
    var rockShape = new THREE.IcosahedronGeometry(1, 1);
    var cone = new THREE.ConeGeometry(1, 1, 9);
    var trunkShape = new THREE.CylinderGeometry(.7, 1, 1, 8);

    function shape(parent, geometry, mat, x, y, z, sx, sy, sz) {
        var mesh = new THREE.Mesh(geometry, mat);
        mesh.castShadow = true;
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        parent.add(mesh);
        return mesh;
    }

    var groundGeometry = new THREE.PlaneBufferGeometry(terrain.size, terrain.size, terrain.segments, terrain.segments);
    var groundPositions = groundGeometry.attributes.position;
    for (var vertex = 0; vertex < groundPositions.count; vertex++) {
        groundPositions.setZ(vertex, terrain.samples[vertex] - groundY);
    }
    groundGeometry.computeVertexNormals();
    groundGeometry.computeBoundingSphere();
    var surface = new THREE.Mesh(groundGeometry, grass);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = groundY;
    surface.receiveShadow = true;
    surface.name = 'forest-ground';
    scene.add(surface);

    // A single translucent surface avoids blending the river twice at the lake mouth.
    var waterMaterial = new THREE.MeshPhongMaterial({
        color: 0x50898c, shininess: 65, specular: 0x405e60, transparent: true, depthWrite: false
    });
    waterMaterial.onBeforeCompile = function (shader) {
        shader.uniforms.lakeShape = {value: new THREE.Vector4(terrain.lake.x, terrain.lake.z,
            terrain.lake.radiusX, terrain.lake.radiusZ)};
        shader.vertexShader = 'varying vec2 vWaterWorld;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xz;'
        );
        shader.fragmentShader = 'uniform vec4 lakeShape; varying vec2 vWaterWorld;\n' + shader.fragmentShader.replace(
            '#include <color_fragment>', [
                '#include <color_fragment>',
                'vec2 d = (vWaterWorld - lakeShape.xy) / lakeShape.zw;',
                'float a = atan(d.y, d.x);',
                'float shore = 1.0 + .10*sin(3.*a+.4) + .055*sin(5.*a-.8) + .035*sin(2.*a+1.2);',
                'float channel = lakeShape.y + 25.*sin((vWaterWorld.x-lakeShape.x)/180.);',
                'if (abs(vWaterWorld.y-channel)>68. && length(d)>shore*' + terrain.lake.extent.toFixed(2) + ') discard;',
                'float ripple = sin(vWaterWorld.x*.045 + sin(vWaterWorld.y*.04)) + .5*sin(vWaterWorld.y*.21 + vWaterWorld.x*.03);',
                'diffuseColor.rgb *= .97 + .038*ripple;',
                'float grazing = 1. - abs(normalize(cameraPosition - vec3(vWaterWorld.x,' + terrain.lake.waterY.toFixed(1) + ',vWaterWorld.y)).y);',
                'diffuseColor.a = .33 + .48*grazing*grazing;'
            ].join('\n')
        );
    };
    var water = new THREE.Mesh(new THREE.PlaneBufferGeometry(6400, 480), waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, terrain.lake.waterY, terrain.lake.z);
    water.receiveShadow = true;
    water.name = 'forest-lake';
    scene.add(water);

    // Reeds and small stones follow the actual, uneven shoreline.
    var shoreReeds = new THREE.Geometry();
    var shoreStones = new THREE.Geometry();
    var reedBlade = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 5));
    var shoreStone = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0));
    for (var shore = 0; shore < 220; shore++) {
        var a = random() * Math.PI * 2;
        var distance = (1.05 + random() * .32) * terrain.lakeBoundary(a);
        var sx = terrain.lake.x + Math.cos(a) * terrain.lake.radiusX * distance;
        var sz = terrain.lake.z + Math.sin(a) * terrain.lake.radiusZ * distance;
        var sy = terrain.heightAt(sx, sz);
        if (sy < terrain.lake.waterY + .4 || sy > terrain.lake.waterY + 9) continue;
        if (shore % 4 === 0) {
            var stoneSize = 2 + random() * 4;
            shoreStone.position.set(sx, sy + stoneSize * .2, sz);
            shoreStone.scale.set(stoneSize, stoneSize * .45, stoneSize * .75);
            shoreStone.rotation.y = random() * Math.PI;
            terrain.collision.circle(sx,sz,stoneSize,'stone');
            shoreStone.updateMatrix();
            shoreStones.merge(shoreStone.geometry, shoreStone.matrix);
        } else {
            for (var stem = 0; stem < 3; stem++) {
                var reedHeight = 5 + random() * 8;
                reedBlade.position.set(sx + (random() - .5) * 5, sy + reedHeight * .48, sz + (random() - .5) * 5);
                reedBlade.scale.set(.55 + random() * .5, reedHeight, .55 + random() * .5);
                reedBlade.rotation.z = (random() - .5) * .22;
                reedBlade.updateMatrix();
                shoreReeds.merge(reedBlade.geometry, reedBlade.matrix);
            }
        }
    }
    shoreReeds.computeFaceNormals();
    shoreStones.computeFaceNormals();
    scene.add(new THREE.Mesh(shoreReeds, new THREE.MeshLambertMaterial({color: 0x7d8550})));
    scene.add(new THREE.Mesh(shoreStones, new THREE.MeshLambertMaterial({color: 0x858b7c})));

    function pathCenter(z) {
        return 34 * Math.sin(z / 330) + 10 * Math.sin(z / 105);
    }
    terrain.pathCenter = pathCenter;
    function pathHalfWidth(z) {
        return 58 + 9 * Math.sin(z / 170) + 5 * Math.sin(z / 73);
    }
    function nearPath(x, z, margin) {
        return Math.abs(x - pathCenter(z)) < pathHalfWidth(z) + margin || fork.contains(x,z,margin);
    }

    function nearHouse(x, z, margin) { return Math.abs(x + 185) < 90 + margin && Math.abs(z + 210) < 90 + margin; }
    terrain.nearHouse = nearHouse;


    function makeTree(x, z, isPine, scale) {
        var tree = new THREE.Group();
        tree.position.set(x, terrain.heightAt(x, z), z);
        tree.scale.set(scale, scale, scale);
        tree.userData.isPine = isPine;
        shape(tree, trunkShape, trunk, 0, 21, 0, 9, 42, 9);
        if (isPine) {
            for (var layer = 0; layer < 3; layer++) {
                shape(tree, cone, pine[layer], 0, 38 + layer * 17, 0, 29 - layer * 5, 48, 29 - layer * 5);
            }
        } else {
            shape(tree, sphere, leaf[0], 0, 62, 0, 33, 25, 30);
            shape(tree, sphere, leaf[1], -16, 66, 4, 21, 19, 21);
            shape(tree, sphere, leaf[1], 17, 68, 0, 22, 20, 22);
            shape(tree, sphere, leaf[2], 0, 79, -2, 22, 17, 21);
        }
        tree.userData.trunk = terrain.collision.circle(x,z,9*scale,'tree');
        trees.add(tree);
    }

    // Frame the starting path, then scatter a reproducible mix around the map.
    [[-135, -130], [145, -190], [-175, -300], [170, -370], [-155, 150], [160, 200]].forEach(function (p, i) {
        if (terrain.lakeRatio(p[0], p[1]) > 1.5 && !terrain.isWaterArea(p[0], p[1]) && !nearHouse(p[0], p[1], 25)) makeTree(p[0], p[1], i % 2 === 0, .9 + random() * .35);
    });
    for (var n = 0; n < 135; n++) {
        var x = random() * 1900 - 950;
        var z = random() * 1900 - 950;
        if (nearPath(x, z, 45) || terrain.lakeRatio(x, z) < 1.5 || terrain.isWaterArea(x, z) || nearHouse(x, z, 25) || x * x + z * z < 32000) continue;
        makeTree(x, z, random() > .55, .7 + random() * .65);
    }

    // Continue the forest in every direction while keeping the trail open.
    // Each distant tree has the same collider as a nearby tree, so the forest
    // remains interactive as the player travels away from the starting area.
    [
        {radius: 1100, count: 60},
        {radius: 1650, count: 86},
        {radius: 2300, count: 115},
        {radius: 3000, count: 150}
    ].forEach(function (ring) {
        for (var i = 0; i < ring.count; i++) {
            var angle = (i + random() * .7) * Math.PI * 2 / ring.count;
            var distance = ring.radius + (random() - .5) * 260;
            var x = Math.cos(angle) * distance;
            var z = Math.sin(angle) * distance;
            if (nearPath(x, z, 45) || terrain.lakeRatio(x, z) < 1.5 || terrain.isWaterArea(x, z)) continue;
            makeTree(x, z, random() > .5, .8 + random() * .7);
        }
    });
    scene.add(trees);

    var shrubs = new THREE.Group();
    scene.add(shrubs);
    var woodland = loadNaturePack('model/low-poly-forest/trees', terrain.groundWeather).catch(function (error) {
        console.warn('Could not load the new forest trees:', error);
        return [];
    });
    Promise.all([loadNaturePack('model/nature/nature', terrain.groundWeather), woodland]).then(function (packs) {
        var assets = packs[0], forestTrees = packs[1];
        var oaks = assets.filter(function (asset) { return asset.name.indexOf('tree_oak_') === 0; });
        var spruces = assets.filter(function (asset) { return asset.name.indexOf('tree_spruce_') === 0; });
        var bushes = assets.filter(function (asset) { return asset.name.indexOf('shrub_') === 0; });
        if (!oaks.length || !spruces.length || !bushes.length) throw new Error('Nature pack is incomplete');

        trees.children.forEach(function (tree) {
            var choices = tree.userData.isPine ? spruces : oaks;
            if (forestTrees.length && (!tree.userData.isPine || tree.position.lengthSq() < 700 * 700)) {
                choices = forestTrees;
            }
            var asset = choices[Math.floor(random() * choices.length)];
            var visual = new THREE.Mesh(asset.geometry, asset.material);
            visual.castShadow = true;
            var bounds = asset.geometry.boundingBox;
            var modelScale = 90 / (bounds.max.y - bounds.min.y);
            visual.scale.set(modelScale, modelScale, modelScale);
            visual.position.y = -bounds.min.y * modelScale;
            visual.rotation.y = random() * Math.PI * 2;
            const vertices = asset.geometry.attributes.position;
            if (asset.trunkRadius === undefined) {
                let radius = 0;
                for (let i=0;i<vertices.count;i++) {
                    if ((vertices.getY(i)-bounds.min.y)*modelScale <= 12)
                        radius = Math.max(radius,Math.hypot(vertices.getX(i),vertices.getZ(i)));
                }
                asset.trunkRadius = radius*modelScale;
            }
            tree.userData.trunk.radius = Math.max(3,asset.trunkRadius)*tree.scale.x;
            while (tree.children.length) tree.remove(tree.children[0]);
            tree.add(visual);
        });
        shrubs.children.forEach(function (shrub) {
            var asset = bushes[Math.floor(random() * bushes.length)];
            var visual = new THREE.Mesh(asset.geometry, asset.material);
            visual.castShadow = true;
            var bounds = asset.geometry.boundingBox;
            var modelScale = (9 + random() * 7) / (bounds.max.y - bounds.min.y);
            visual.scale.set(modelScale, modelScale, modelScale);
            visual.position.y = -bounds.min.y * modelScale;
            visual.rotation.y = random() * Math.PI * 2;
            shrub.add(visual);
            const footprint = new THREE.Box3().setFromObject(shrub);
            terrain.collision.box((footprint.min.x+footprint.max.x)/2,(footprint.min.z+footprint.max.z)/2,
                (footprint.max.x-footprint.min.x)/2,(footprint.max.z-footprint.min.z)/2);
        });
    }).catch(function (error) {
        console.error('Could not load the nature assets:', error);
    });

    // Small grass clusters give the open ground a softer, hand-built feel.
    var blades = new THREE.Geometry();
    for (var blade = 0; blade < 900; blade++) {
        var gx = random() * 1900 - 950;
        var gz = random() * 1900 - 950;
        if (nearPath(gx, gz, 5) || (terrain.isWaterArea(gx, gz) || nearHouse(gx, gz, 0))) continue;
        var bladeGround = terrain.heightAt(gx, gz);
        var height = 3 + random() * 5;
        for (var angle = 0; angle < 3; angle++) {
            var theta = angle * Math.PI / 3 + random() * .3;
            var bx = Math.cos(theta) * 2;
            var bz = Math.sin(theta) * 2;
            var first = blades.vertices.length;
            blades.vertices.push(new THREE.Vector3(gx - bx, bladeGround + .2, gz - bz));
            blades.vertices.push(new THREE.Vector3(gx + bx, bladeGround + .2, gz + bz));
            blades.vertices.push(new THREE.Vector3(gx + bx * .35, bladeGround + height, gz + bz * .35));
            blades.faces.push(new THREE.Face3(first, first + 1, first + 2));
        }
    }
    blades.computeFaceNormals();
    scene.add(new THREE.Mesh(blades, new THREE.MeshLambertMaterial({color: 0x607f3d, side: THREE.DoubleSide})));

    // Ground details are visual only and sit away from the trail.
    var details = new THREE.Group();
    for (var j = 0; j < 95; j++) {
        var dx = random() * 1900 - 950;
        var dz = random() * 1900 - 950;
        if (nearPath(dx, dz, 15) || (terrain.isWaterArea(dx, dz) || nearHouse(dx, dz, 0))) continue;
        var detailGround = terrain.heightAt(dx, dz);
        if (j % 4 === 0) {
            shape(details, trunkShape, mushroomStem, dx, detailGround + 3, dz, 2, 6, 2);
            shape(details, sphere, mushroomCap, dx, detailGround + 6, dz, 6, 3, 6);
        } else {
            var size = 5 + random() * 8;
            var boulder = shape(details, rockShape, rocks[j % rocks.length], dx, detailGround + size * .35, dz, size, size * .55, size * .8);
            boulder.rotation.y = random() * Math.PI;
            terrain.collision.circle(dx,dz,size,'stone');
        }
    }

    // Plant low shrubs in loose clusters alongside the first stretch of path.
    for (var edge = -900; edge < 900; edge += 70) {
        [-1, 1].forEach(function (side) {
            if (Math.abs(edge) < 70 || random() < .18) return;
            var sz = edge + (random() - .5) * 28;
            var sx = pathCenter(sz) + side * (pathHalfWidth(sz) + 20 + random() * 55);
            if (terrain.isWaterArea(sx, sz) || nearHouse(sx, sz, 0) || fork.contains(sx,sz,45)) return;
            var shrub = new THREE.Group();
            shrub.position.set(sx, terrain.heightAt(sx, sz), sz);
            shrubs.add(shrub);
        });
    }

    scene.add(details);
    addForestLandmarks(scene, terrain);
    return terrain;
}
