// Add folded leaf clusters to shared crowns. Coordinates are normalized to each species' height.
function finishForestTree(geometry, species) {
    const source=geometry.attributes;
    const pos=source.position, normal=source.normal, color=source.color;
    const vertices=Array.from(pos.array), normals=Array.from(normal.array), colors=Array.from(color.array);
    const indices=Array.from(geometry.index.array);
    const bounds=geometry.boundingBox, height=bounds.max.y-bounds.min.y;
    const spruce=species.startsWith('tree_spruce');
    let seed=species.split('').reduce((n,c)=>n*31+c.charCodeAt(0)>>>0,7);
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
    const candidates=[];
    for(let i=0;i<pos.count;i++) {
        const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
        const h=(pos.getY(i)-bounds.min.y)/height;
        if(g<=r*1.04) {
            colors[i*3]=r*.83+.028;colors[i*3+1]=g*.92+.024;colors[i*3+2]=b*.91+.031;
            continue;
        }
        // Cooler undersides and warmer new growth on the exposed upper crown.
        const crown=Math.min(1,Math.max(0,.64*h+.31*normal.getY(i)));
        colors[i*3]=g*((spruce?.35:.49)+.23*crown);
        colors[i*3+1]=g*(.79+.24*crown);
        colors[i*3+2]=g*((spruce?.55:.41)-.07*crown);
        if(h>.23 && normal.getY(i)>-.5) candidates.push(i);
    }
    const p=new THREE.Vector3(), q=new THREE.Vector3(), n=new THREE.Vector3();
    const leaves=spruce?48:72;
    for(let k=0;k<leaves && candidates.length;k++) {
        const i=candidates[Math.floor(random()*candidates.length)];
        const a=Math.atan2(pos.getZ(i),pos.getX(i))+(random()-.5)*1.3;
        for(let j=-1;j<=1;j++) {
            const angle=a+j*.67,dx=Math.cos(angle),dz=Math.sin(angle);
            const length=height*(.021+.019*random()),width=length*(spruce?.23:.47);
            const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
            const base=vertices.length/3, tint=.94+.2*random();
            const pts=[[x-dx*length*.22,y,z-dz*length*.22],
                [x+dx*length*.43-dz*width,y+width*.2,z+dz*length*.43+dx*width],
                [x+dx*length*.45,y+width*.72,z+dz*length*.45],
                [x+dx*length*.43+dz*width,y+width*.1,z+dz*length*.43-dx*width],
                [x+dx*length,y-length*(spruce?.58:.22),z+dz*length]];
            for(const [v,xyz] of pts.entries()) {
                vertices.push(...xyz);
                const shade=tint*(v===2?1.13:v===4?1.06:.98);
                colors.push(colors[i*3]*shade,colors[i*3+1]*shade,colors[i*3+2]*shade);
                normals.push(0,0,0);
            }
            for(const [u,v,w] of [[0,1,2],[0,2,3],[2,1,4],[2,4,3]]) {
                p.fromArray(pts[v]).sub(q.fromArray(pts[u]));
                q.fromArray(pts[w]).sub(n.fromArray(pts[u]));n.crossVectors(p,q).normalize();
                indices.push(base+u,base+v,base+w);
                for(const id of [u,v,w]){
                    const off=(base+id)*3;normals[off]+=n.x;normals[off+1]+=n.y;normals[off+2]+=n.z;
                }
            }
        }
    }
    geometry.addAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.addAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.addAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);geometry.normalizeNormals();geometry.computeBoundingSphere();
}

// Use world units for fine bark grooves; fade fine detail before it aliases in the distance.
function woodlandTreeMaterial(weather) {
    const mat=new THREE.MeshLambertMaterial({vertexColors:THREE.VertexColors});
    mat.onBeforeCompile=shader=>{
        shader.uniforms.treeWeather=weather;
        shader.vertexShader='varying vec3 treePoint; varying float treeUp; varying float treeTint;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`#include <begin_vertex>
            treePoint=(modelMatrix*vec4(position,1.)).xyz;
            treeUp=normal.y;
            treeTint=fract(sin(dot(modelMatrix[3].xz,vec2(.043,.079)))*437.13);`);
        shader.fragmentShader='uniform vec2 treeWeather; varying vec3 treePoint; varying float treeUp; varying float treeTint;\n'+shader.fragmentShader.replace(
            '#include <color_fragment>',`#include <color_fragment>
            float foliage=smoothstep(.002,.035,diffuseColor.g-diffuseColor.r);
            float nearDetail=1.-smoothstep(100.,390.,distance(treePoint,cameraPosition));
            vec2 p=treePoint.xz;
            float drift=sin(treePoint.y*.23+sin(treePoint.y*.11+p.x*.15));
            float bark=sin(p.x*3.1+p.y*2.7+drift*1.7);
            float grain=smoothstep(.38,.93,bark)*(.52+.48*sin(.16*treePoint.y+p.y));
            float dapples=sin(p.x*.62+treePoint.y*.38)*sin(p.y*.71-treePoint.y*.54);
            diffuseColor.rgb*=mix(vec3(1.-nearDetail*grain*.28),
                mix(vec3(.91,.97,1.05),vec3(1.11,1.04,.92),treeTint)*(1.+nearDetail*dapples*.085),foliage);
            diffuseColor.rgb*=1.-treeWeather.x*.13;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.83,.85),foliage*smoothstep(.18,.79,treeUp)*treeWeather.y*.83);`);
    };
    return mat;
}
