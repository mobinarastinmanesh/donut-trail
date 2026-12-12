// The pack contains many small variants. Only nearby patches participate in rendering.
function plantForestFlowers(scene,terrain,trees,stones,clues) {
    const families=['flower_daisy','flower_lavender','flower_tulip','shrub_azalea'];
    const material=new THREE.MeshLambertMaterial({vertexColors:THREE.VertexColors});
    const goldenAngle=2.39996323;
    async function read(url,format) {
        const response=await fetch(url);
        if(!response.ok)throw new Error(url+' HTTP '+response.status);
        if(format==='json')return response.json();
        if('DecompressionStream' in window) {
            return new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
        }
        const bytes=new Zlib.Inflate(new Uint8Array(await response.arrayBuffer())).decompress();
        return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    }
    function unpack(buffer,offset,count,indexCount) {
        const shorts=new Int16Array(buffer,offset,count*6);
        const signed=new Int8Array(buffer,offset,count*12);
        const bytes=new Uint8Array(buffer,offset,count*12);
        const pos=new Int16Array(count*3), normal=new Int8Array(count*3), color=new Uint8Array(count*3);
        for(let i=0;i<count;i++) {
            for(let axis=0;axis<3;axis++) {
                pos[i*3+axis]=shorts[i*6+axis];
                normal[i*3+axis]=signed[i*12+6+axis];
                color[i*3+axis]=bytes[i*12+9+axis];
            }
        }
        const geometry=new THREE.BufferGeometry();
        geometry.addAttribute('position',new THREE.BufferAttribute(pos,3,true));
        geometry.addAttribute('normal',new THREE.BufferAttribute(normal,3,true));
        geometry.addAttribute('color',new THREE.BufferAttribute(color,3,true));
        geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer,offset+count*12,indexCount),1));
        geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.5,0),1.6);
        return geometry;
    }
    function safe(x,z,radius) {
        return !terrain.isWaterArea(x,z) && !terrain.isWaterArea(x,z-radius) &&
            !terrain.isWaterArea(x,z+radius) && !terrain.isWaterArea(x-radius,z) &&
            !terrain.isWaterArea(x+radius,z) && !terrain.nearHouse(x,z,radius) && !stones.blocks(x,z,radius) &&
            Math.abs(x-terrain.pathCenter(z))>50+radius &&
            trees.children.every(t=>Math.hypot(x-t.position.x,z-t.position.z)>radius+11*t.scale.x);
    }
    const sites=[];
    forestHabitats(terrain.size,trees,15,9239,(x,z,random)=>{
        const phase=random()*Math.PI*2;
        for(let attempt=0;attempt<48;attempt++){
            const angle=phase+attempt*goldenAngle, distance=24*Math.sqrt(attempt);
            const px=x+Math.cos(angle)*distance, pz=z+Math.sin(angle)*distance;
            if(Math.max(Math.abs(px),Math.abs(pz))>terrain.size/2-60 || terrain.fork.contains(px,pz,52) || !safe(px,pz,27))continue;
            if(stones.hideouts.some(site=>Math.hypot(site.x-px,site.z-pz)<48))continue;
            sites.push({x:px,z:pz});
            break;
        }
    });
    async function plantFamily(family,familyIndex) {
        const path='model/flowers/'+family;
        const [records,buffer]=await Promise.all([read(path+'.json','json'),read(path+'.deflate','binary')]);
        const bush=family==='shrub_azalea';
        const geometries=records.map(([,offset,count,indexCount])=>unpack(buffer,offset,count,indexCount));
        if(family==='flower_daisy')clues.setFlowers(geometries[0],material,records[0][4]);
        if(bush){
            // Flowering thickets mark the winding lane, with open gaps to enter and leave it.
            for(let step=2;step<=18;step++){
                const z=terrain.fork.start-terrain.fork.length*step/20;
                for(const side of [-1,1]){
                    const x=terrain.fork.center(z)+side*(56+5*Math.sin(step));
                    const i=(step*3+(side+1))%records.length;
                    const scale=(16+step%5)/records[i][4], radius=scale*records[i][5];
                    if(!safe(x,z,radius+4) || stones.hideouts.some(site=>Math.hypot(site.x-x,site.z-z)<35))continue;
                    const shrub=new THREE.Mesh(geometries[i],material);
                    shrub.name='azalea-thicket';
                    shrub.scale.setScalar(scale);
                    shrub.rotation.y=step*goldenAngle;
                    shrub.position.set(x,terrain.heightAt(x,z),z);
                    scene.add(shrub);
                    terrain.collision.circle(x,z,radius,'shrub');
                    terrain.habitatVisibility.add(shrub,750);
                }
            }
        }
        let next=0;
        for(let siteIndex=familyIndex;siteIndex<sites.length;siteIndex+=families.length){
            const center=sites[siteIndex], patch=new THREE.Group();
            patch.name='flower-patch';
            patch.position.set(center.x,0,center.z);
            scene.add(patch);
            terrain.habitatVisibility.add(patch,750);
            for(let slot=0;slot<4;slot++){
                const i=next++ % records.length;
                const [name,,,,unitHeight,unitRadius]=records[i];
                const geometry=geometries[i];
                const scale=(bush?11+i%5:5+i%4)/unitHeight;
                // Each variety gets a distinct planting site, with a second stem for small flowers.
                for(let stem=0;stem<(bush?1:2);stem++) {
                    const angle=slot*Math.PI/2+stem*.48+i*.13;
                    const radius=bush?18:8+stem*6;
                    const x=patch.position.x+radius*Math.cos(angle),z=patch.position.z+radius*Math.sin(angle);
                    const plant=new THREE.Mesh(geometry,material);
                    plant.name=name;
                    plant.position.set(x-patch.position.x,terrain.heightAt(x,z),z-patch.position.z);
                    plant.scale.setScalar(scale);
                    plant.rotation.y=i*goldenAngle+stem;
                    patch.add(plant);
                    if(bush)terrain.collision.circle(x,z,scale*unitRadius,'shrub');
                }
            }
        }
    }
    families.forEach((family,i)=>plantFamily(family,i).catch(error=>console.error('Could not plant '+family,error)));
}
