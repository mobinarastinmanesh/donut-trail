// Plan a short ground trail from the bridge to the clearing outside this round's den.
function cubSearchPath(terrain, stones, den, clearance=14) {
    const step=clearance, startX=terrain.bridge.x, startZ=terrain.bridge.z-terrain.bridge.halfLength-32;
    const visited=new Set(['0,0']);
    const first={x:startX,z:startZ,i:0,j:0,parent:null,cost:0,estimate:0};
    const queue=[first];
    while(queue.length){
        queue.sort((a,b)=>b.estimate-a.estimate);
        const point=queue.pop();
        if(Math.hypot(point.x-den.x,point.z-den.z)<18){
            const path=[];
            for(let p=point;p;p=p.parent)path.push(p);
            return path.reverse();
        }
        for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
            const i=point.i+di,j=point.j+dj,key=i+','+j;
            if(visited.has(key))continue;
            const x=startX+i*step,z=startZ+j*step;
            if(z>startZ+12 || z<den.z-200 || x<Math.min(startX,den.x)-220 || x>Math.max(startX,den.x)+220)continue;
            if(terrain.isWaterArea(x,z)||stones.blocks(x,z,clearance)||!terrain.collision.clearGround(x,z,clearance)){
                visited.add(key);continue;
            }
            const midX=(x+point.x)/2,midZ=(z+point.z)/2;
            if(terrain.isWaterArea(midX,midZ)||stones.blocks(midX,midZ,clearance)||!terrain.collision.clearGround(midX,midZ,clearance))continue;
            const cost=point.cost+Math.hypot(x-point.x,z-point.z);
            visited.add(key);
            queue.push({x,z,i,j,parent:point,cost,estimate:cost+Math.hypot(x-den.x,z-den.z)});
        }
    }
    return [];
}

function createCubClues(scene,terrain,stones,kit){
    const den=kit.position.clone(), side=den.x<terrain.pathCenter(den.z)?'left':'right';
    const farBank=terrain.bridge.z-terrain.bridge.halfLength;
    const trail=new THREE.Group(), patches=[];
    trail.name='cub-search-clues';trail.visible=false;scene.add(trail);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';
    // Four narrow toes and one heel pad, with the toes pointing up the texture.
    for(const [x,y,rx,ry,r] of [[48,62,20,16,0],[22,40,7,10,-.45],[39,25,7,12,-.17],[57,24,7,12,.15],[74,38,7,10,.4]]){
        ctx.beginPath();ctx.ellipse(x,y,rx,ry,r,0,2*Math.PI);ctx.fill();
    }
    const ink=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,
        depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    const mud=new THREE.Color(0x39271f), frost=new THREE.Color(0x677e91);
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flowers=null,planned=false,retryAt=0,nearby=false;
    function plant(patch,index){
        if(patch.approach)return;
        const {geometry,material,height}=flowers;
        for(let i=0;i<3;i++){
            const stem=new THREE.Mesh(geometry,material);
            const offset=(i-1)*3.3, x=patch.x-patch.dz*offset+patch.dx*i*2, z=patch.z+patch.dx*offset+patch.dz*i*2;
            stem.position.set(x,terrain.heightAt(x,z),z);
            stem.scale.setScalar((9+(index+i)%3)/height);
            stem.rotation.order='ZXY';stem.rotation.y=index+i*2.4;
            patch.stems.add(stem);
        }
    }
    function setFlowers(geometry,material,height){
        flowers={geometry,material,height};
        patches.forEach(plant);
    }
    function build(path,approach){
        let patch;
        for(let i=0;i<path.length-1;i++){
            const a=path[i],b=path[i+1],length=Math.hypot(b.x-a.x,b.z-a.z);
            const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length;
            if(i%3===0){
                const stems=new THREE.Group(), prints=new THREE.Geometry(), group=new THREE.Group();
                const mesh=new THREE.Mesh(prints,ink);
                mesh.renderOrder=1;group.add(stems,mesh);trail.add(group);
                patch={x:a.x,z:a.z,dx,dz,group,stems,prints,approach};
                patches.push(patch);
                if(flowers)plant(patch,patches.length-1);
            }
            for(let foot=0;foot<2;foot++){
                const stride=(foot+.5)*length/2,offset=foot?2.1:-2.1;
                const x=a.x+dx*stride-dz*offset,z=a.z+dz*stride+dx*offset;
                const g=patch.prints,k=g.vertices.length;
                for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
                    const px=x-dz*(u-.5)*8+dx*(v-.5)*10,pz=z+dx*(u-.5)*8+dz*(v-.5)*10;
                    g.vertices.push(new THREE.Vector3(px,terrain.walkingHeight(px,pz)+.38,pz));
                }
                g.faces.push(new THREE.Face3(k,k+1,k+2),new THREE.Face3(k,k+2,k+3));
                g.faceVertexUvs[0].push([new THREE.Vector2(0,0),new THREE.Vector2(1,0),new THREE.Vector2(1,1)],
                    [new THREE.Vector2(0,0),new THREE.Vector2(1,1),new THREE.Vector2(0,1)]);
            }
        }
    }
    // The first prints are ready before the clock starts, independently of the den route and flower assets.
    const entry=[];
    const nearBank=terrain.bridge.z+terrain.bridge.halfLength;
    const endZ=farBank-32;
    const segments=Math.ceil((-20-endZ)/18);
    for(let i=0;i<=segments;i++){
        const z=-20+(endZ+20)*i/segments;
        const blend=THREE.Math.clamp((z-nearBank)/65,0,1);
        entry.push({x:terrain.bridge.x*(1-blend)+terrain.pathCenter(z)*blend,z});
    }
    build(entry,true);
    function update(time,player){
        trail.visible=!kit.following;
        if(!trail.visible)return;
        if(!planned && time>=retryAt && player.z<terrain.bridge.z+40){
            let path=cubSearchPath(terrain,stones,den);
            if(!path.length)path=cubSearchPath(terrain,stones,den,9);
            if(path.length>1){
                build(path,false);
                planned=true;
            }
            retryAt=time+2;
        }
        const weather=terrain.groundWeather.value, tracks=Math.max(weather.x,weather.y);
        ink.opacity=.83+.12*tracks;ink.color.copy(mud).lerp(frost,weather.y);
        nearby=false;
        patches.forEach((p,i)=>{
            p.group.visible=Math.hypot(player.x-p.x,player.z-p.z)<180;
            if(!p.group.visible)return;
            if(p.approach)return;
            nearby=true;
            p.stems.children.forEach((stem,j)=>{
                const phase=(time*.8-i*.16-j*.06)*Math.PI*2;
                const bend=(1-tracks)*(still ? .3 : .12+.5*Math.pow((1+Math.sin(phase))/2,4));
                stem.rotation.z=-p.dx*bend;stem.rotation.x=p.dz*bend;
            });
        });
    }
    function hint(){
        if(!nearby)return 'Search '+side+' of the trail';
        return 'Follow the pawprints';
    }
    return {setFlowers,update,hint};
}
