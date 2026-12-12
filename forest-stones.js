function createForestStones(scene, terrain, trees) {
    // Widths are world units. The first, flat-topped stone overlooks the river.
    const sites = [
        [1, 76,-264,55,.6], [3,110,-270,24,1.9],
        [3,-74,-100,33,-.9], [1,-91,-84,18,.2],
        [2,-101,-447,39,.2], [1,-75,-463,32,1.2],
        [1,112,-545,47,-.6], [3,137,-551,22,.9],
        [3,-830,680,42,-1], [1,880,-1110,49,.7],
        [2,-1960,1570,34,2], [1,1710,2110,57,-.3],
        [3,-160,-2545,42,1]
    ];
    forestHabitats(terrain.size, trees, 14, 5377, (x,z,random) => {
        const count = 1 + Math.floor(random()*3);
        const heading = random()*Math.PI*2;
        for (let i=0; i<count; i++) {
            const px = x + i*34*Math.cos(heading), pz = z + i*34*Math.sin(heading);
            const width = (28 + 35*random()) / (1 + i*.38);
            if (Math.abs(px-terrain.pathCenter(pz)) < 75+width/2 ||
                terrain.isWaterArea(px,pz) || terrain.nearHouse(px,pz,width/2)) continue;
            sites.push([1+Math.floor(random()*3),px,pz,width,random()*Math.PI*2]);
        }
    });
    const stones = [];
    for (const [variant, x, z, width, yaw] of sites) {
        if (terrain.fork.contains(x,z,width*.6+20)) continue;
        if (trees.children.some(t => Math.hypot(x-t.position.x,z-t.position.z) < width*.48+10*t.scale.x)) continue;
        stones.push({variant,x,z,width,yaw});
    }
    // Tuck small clearings behind tall boulders on the far bank, within a round trip of home.
    const hideouts=[];
    for(const side of [-1,1]){
        for(let band=0;band<3;band++){
            for(let attempt=0;attempt<36;attempt++){
                const z=terrain.bridge.z-terrain.bridge.halfLength-140-band*160-Math.floor(attempt/6)*22;
                const x=terrain.pathCenter(z)+side*(165+band*32+(attempt%6)*29);
                const dx=x-terrain.bridge.x, dz=z-(terrain.bridge.z-terrain.bridge.halfLength);
                const distance=Math.hypot(dx,dz), width=57;
                const denX=x+dx/distance*48, denZ=z+dz/distance*48;
                if(terrain.fork.contains(x,z,55)||terrain.fork.contains(denX,denZ,20)||
                    terrain.isWaterArea(x,z)||terrain.isWaterArea(denX,denZ)||
                    !terrain.collision.clearGround(x,z,38)||!terrain.collision.clearGround(denX,denZ,35)||
                    blocks(x,z,38)||blocks(denX,denZ,35))continue;
                hideouts.push({x:denX,z:denZ,rockX:x,rockZ:z});
                stones.push({variant:2,x,z,width,yaw:band+side});
                break;
            }
        }
    }
    const perch = new THREE.Vector3(sites[0][1],terrain.heightAt(sites[0][1],sites[0][2]),sites[0][2]);
    new THREE.GLTFLoader().load('model/stone/boulders.glb', asset => {
        const ray = new THREE.Raycaster();
        const radii = new Map();
        for (const stone of stones) {
            const {variant,x,z,width,yaw} = stone;
            const rock = asset.scene.getObjectByName('Boulder_'+variant).clone();
            rock.material.map.encoding = THREE.LinearEncoding;
            rock.material.map.needsUpdate = true;
            rock.castShadow = rock.receiveShadow = true;
            rock.name = 'forest-boulder-'+variant;
            rock.scale.setScalar(width);
            rock.rotation.y = yaw;
            rock.position.set(x,terrain.heightAt(x,z)-width*.12,z);
            scene.add(rock);
            terrain.habitatVisibility.add(rock,1800);
            if (!radii.has(variant)) {
                const vertices = rock.geometry.attributes.position;
                let radius = 0;
                for (let i=0;i<vertices.count;i++)
                    radius = Math.max(radius,Math.hypot(vertices.getX(i),vertices.getZ(i)));
                radii.set(variant,radius);
            }
            terrain.collision.circle(x,z,radii.get(variant)*width,'stone');
            if (x===perch.x && z===perch.z) {
                rock.updateMatrixWorld(true);
                ray.set(new THREE.Vector3(x,rock.position.y+2*width,z),new THREE.Vector3(0,-1,0));
                const hit=ray.intersectObject(rock)[0];
                if(hit) perch.copy(hit.point);
            }
        }
    }, undefined, error => console.error('Could not load the forest stones:',error));
    function blocks(x,z,margin) {
        return stones.some(stone => Math.hypot(x-stone.x,z-stone.z)<stone.width*.46+margin);
    }
    return {perch, blocks, hideouts};
}
