// The pack contains many small variants. Only nearby patches participate in rendering.
function plantForestFlowers(scene,terrain,trees,stones) {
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
    function findPatch(index) {
        // Keep a sequence along the playable trail, then distribute clearings through the wider map.
        for(let attempt=0;;attempt++) {
            const a=(index+attempt*.41)*goldenAngle;
            const z=index<26 ? -50-index*94+attempt*13 : 2930*Math.sin(a*.83);
            const x=index<26 ? terrain.pathCenter(z)+(index%2?-1:1)*(88+attempt*17) : 3050*Math.sin(a);
            if(safe(x,z,27))return {x,z};
        }
    }
    async function plantFamily(family,familyIndex) {
        const path='model/flowers/'+family;
        const [records,buffer]=await Promise.all([read(path+'.json','json'),read(path+'.deflate','binary')]);
        const bush=family==='shrub_azalea';
        let patch;
        records.forEach(([name,offset,count,indexCount,unitHeight,unitRadius],i)=>{
            const slot=i%4;
            if(!slot) {
                const center=findPatch(Math.floor(i/4)*4+familyIndex);
                patch=new THREE.Group();
                patch.name='flower-patch';
                patch.position.set(center.x,0,center.z);
                scene.add(patch);
                terrain.habitatVisibility.add(patch,750);
            }
            const geometry=unpack(buffer,offset,count,indexCount);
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
        });
    }
    families.forEach((family,i)=>plantFamily(family,i).catch(error=>console.error('Could not plant '+family,error)));
}
