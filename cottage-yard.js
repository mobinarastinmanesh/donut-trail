// Courtyard props share the cottage's local coordinates, but sit on the sampled terrain.
function addCottageYard(house, terrain) {
    const ground=(x,z)=>terrain.heightAt(house.position.x+x,house.position.z+z)-house.position.y;
    const block=(x,z,r)=>terrain.collision.circle(house.position.x+x,house.position.z+z,r);
    const yard=new THREE.Group(), staticParts=new THREE.Geometry();
    house.add(yard);
    const pose=new THREE.Object3D(), up=new THREE.Vector3(0,1,0);
    const round=new THREE.CylinderGeometry(1,1,1,9), stone=new THREE.IcosahedronGeometry(1,0);
    function stamp(shape,color) {
        shape.faces.forEach(f=>f.color.setHex(color));
        pose.updateMatrix();
        staticParts.merge(shape,pose.matrix);
    }
    function lump(shape,color,x,y,z,w,h,d,yaw=0) {
        pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(0,yaw,0);
        stamp(shape,color);
    }
    function stick(a,b,r,color) {
        const axis=b.clone().sub(a);
        pose.position.copy(a).lerp(b,.5);
        pose.scale.set(r,axis.length(),r);
        pose.quaternion.setFromUnitVectors(up,axis.normalize());
        stamp(round,color);
    }
    const point=(x,y,z)=>new THREE.Vector3(x,y,z);
    const fx=38,fz=82,fy=ground(fx,fz);
    lump(round,0x443933,fx,fy+.55,fz,10,1.8,9.5);
    for(let i=0;i<11;i++) {
        const a=i*2*Math.PI/11, x=fx+9.3*Math.cos(a),z=fz+8.8*Math.sin(a);
        lump(stone,[0x796e61,0x8e8072,0x635d56][i%3],x,ground(x,z)+1.55,z,3.3,2.7+.6*Math.sin(i),3.1,a);
    }
    for(let i=0;i<5;i++) {
        const a=i*2.39,x=Math.cos(a),z=Math.sin(a);
        stick(point(fx+7*x,fy+2.6,fz+7*z),point(fx-2*x,fy+4.8,fz-2*z),1.7,0x44342d);
        lump(stone,0xd35825,fx+3*x,fy+4,fz+3*z,1.5,.9,1.5,a);
    }
    block(fx,fz,11.3);
    const glow=new THREE.PointLight(0xff9a4c,1.2,66,2);
    glow.position.set(fx,fy+8,fz);yard.add(glow);

    // Ring cross-sections bend and taper independently, while every flame stays attached to its log.
    const flameGeo=new THREE.Geometry(), tongues=[];
    for(let i=0;i<8;i++) {
        const a=i*2.4, r=i===0?0:3.3;
        const x=fx+r*Math.cos(a),z=fz+r*Math.sin(a),phase=i*1.71;
        const start=flameGeo.vertices.length;
        const colors=i%3===0?[0xffab33,0xffe994,0xffc457,0xff8a30]:[0xf06b24,0xffad39,0xff8730,0xf55c23];
        for(let level=0;level<4;level++) {
            for(let k=0;k<6;k++) {
                flameGeo.vertices.push(point(x,fy+4,z));
                if(!level) continue;
                const prev=start+(level-1)*6, n=(k+1)%6;
                for(const ids of [[prev+k,prev+n,prev+6+k],[prev+n,prev+6+n,prev+6+k]]) {
                    const f=new THREE.Face3(...ids);
                    f.vertexColors=ids.map(id=>new THREE.Color(colors[Math.floor((id-start)/6)]));
                    flameGeo.faces.push(f);
                }
            }
        }
        tongues.push({x,z,phase,start,height:i===0?17:9+i%4});
    }
    const flame=new THREE.Mesh(flameGeo,new THREE.MeshBasicMaterial({vertexColors:THREE.VertexColors,side:THREE.DoubleSide}));
    flame.frustumCulled=false;yard.add(flame);
    const smokeGeo=new THREE.Geometry();
    for(let i=0;i<9;i++) smokeGeo.vertices.push(point(0,0,0));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d'), fade=ctx.createRadialGradient(16,16,0,16,16,16);
    fade.addColorStop(0,'rgba(215,204,186,.48)');fade.addColorStop(1,'rgba(215,204,186,0)');
    ctx.fillStyle=fade;ctx.fillRect(0,0,32,32);
    const smoke=new THREE.Points(smokeGeo,new THREE.PointsMaterial({map:new THREE.CanvasTexture(canvas),size:11,opacity:.48,transparent:true,depthWrite:false}));
    smoke.frustumCulled=false;yard.add(smoke);

    const rope=t=>point(-80+49*t,ground(-80,68)*(1-t)+ground(-31,79)*t+33-13*t*(1-t),68+11*t);
    for(const t of [0,1]) {
        const p=rope(t);
        stick(point(p.x,ground(p.x,p.z)-1,p.z),point(p.x,p.y+2,p.z),1.15,0x805a40);
        block(p.x,p.z,1.15);
    }
    for(let i=0;i<14;i++) stick(rope(i/14),rope((i+1)/14),.28,0xb8a282);
    const clothGeo=new THREE.Geometry(), panels=[];
    function garment(t,style,color) {
        const anchor=rope(t), start=clothGeo.vertices.length;
        function panel(left,right,top,bottom) {
            for(let i=0;i<4;i++) {
                const x=left+(right-left)*i/3;
                for(const depth of [top,bottom]) {
                    const z=anchor.z+x*11/49+Math.sin(x*1.4)*.43;
                    clothGeo.vertices.push(point(anchor.x+x,anchor.y-depth,z));
                }
                if(!i) continue;
                const k=clothGeo.vertices.length-4;
                for(const ids of [[k,k+1,k+2],[k+1,k+3,k+2]]) {
                    const f=new THREE.Face3(...ids);
                    f.color.setHex(color).multiplyScalar(.89+.07*i);
                    clothGeo.faces.push(f);
                }
            }
        }
        if(style==='shirt') {
            panel(-3.3,3.3,0,9);panel(-5.6,-3.3,.4,4);panel(3.3,5.6,.4,4);
        } else if(style==='trousers') {
            panel(-3,3,0,3.2);panel(-3,-.48,3.2,12);panel(.48,3,3.2,11.8);
        } else {panel(-3.5,3.5,0,10.5);}
        for(const x of [-2.4,2.4]) {
            const p=rope(t+x/49);
            stick(point(p.x,p.y-.65,p.z+.35),point(p.x+.15,p.y+.9,p.z+.35),.29,0xcfa373);
        }
        for(let i=start;i<clothGeo.vertices.length;i++) {
            const v=clothGeo.vertices[i];
            panels.push({v,z:v.z,depth:anchor.y-v.y,phase:t*4+v.x*.045});
        }
    }
    garment(.18,'shirt',0xe8c5a1);garment(.44,'trousers',0x516e82);
    garment(.66,'linen',0xc77a68);garment(.86,'shirt',0xe2d6af);
    clothGeo.computeFaceNormals();
    const clothes=new THREE.Mesh(clothGeo,new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors,side:THREE.DoubleSide}));
    clothes.castShadow=true;yard.add(clothes);
    const props=new THREE.Mesh(new THREE.BufferGeometry().fromGeometry(staticParts),new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors,flatShading:true}));
    props.castShadow=props.receiveShadow=true;yard.add(props);

    return function animateYard(t,wet) {
        for(const {start,x,z,phase,height} of tongues) {
            const pulse=.87+.12*Math.sin(5.3*t+phase)+.08*Math.sin(8.7*t-phase);
            for(let level=0;level<4;level++) {
                const u=level/3, radius=[1.55,2.05,1,.05][level]*pulse;
                for(let k=0;k<6;k++) {
                    const a=k*Math.PI/3+phase;
                    flameGeo.vertices[start+level*6+k].set(x+radius*Math.cos(a)+u*u*(1.7+1.6*Math.sin(t*4+phase)),
                        fy+3+u*height*pulse*(1-.28*wet),z+radius*Math.sin(a)+u*u*Math.cos(t*3+phase));
                }
            }
        }
        flameGeo.verticesNeedUpdate=true;
        glow.intensity=(1.35+.16*Math.sin(t*5)+.1*Math.sin(t*8.7))*(1-.3*wet);
        smokeGeo.vertices.forEach((v,i)=>{
            const age=(t*.24+i/9)%1;
            v.set(fx+age*(7+3*Math.sin(t+i)),fy+13+age*22,fz+age*2*Math.cos(i+t*.8));
        });
        smokeGeo.verticesNeedUpdate=true;
        for(const p of panels) p.v.z=p.z+p.depth*.13*Math.sin(t*1.9+p.phase);
        clothGeo.verticesNeedUpdate=true;
    };
}
