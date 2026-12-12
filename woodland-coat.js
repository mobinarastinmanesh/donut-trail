// Reuse the adult fox's painted shoulder as a neutral, seamless fur detail.
const woodlandFur = {value:null};
function sampleFoxFur(map) {
    if (woodlandFur.value) return;
    const tile=document.createElement('canvas');
    tile.width=tile.height=128;
    const ctx=tile.getContext('2d'), image=map.image;
    ctx.drawImage(image,image.width*.48,image.height*.56,image.width*.16,image.height*.13,0,0,128,128);
    const pixels=ctx.getImageData(0,0,128,128);
    for(let i=0;i<pixels.data.length;i+=4){
        const shade=128+(pixels.data[i]-198)*4;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=shade;
    }
    ctx.putImageData(pixels,0,0);
    const texture=new THREE.CanvasTexture(tile);
    texture.wrapS=texture.wrapT=THREE.MirroredRepeatWrapping;
    woodlandFur.value=texture;
}

function applyWoodlandCoat(mesh, isWolf) {
    const geometry=mesh.geometry, material=mesh.material;
    geometry.computeBoundingBox();
    const box=geometry.boundingBox, height=box.max.y-box.min.y;
    material.roughness=.95;
    material.onBeforeCompile=shader=>{
        shader.uniforms.furTile=woodlandFur;
        shader.uniforms.furFrame={value:new THREE.Vector2(box.min.y,1/height)};
        shader.uniforms.wolfMix={value:Number(isWolf)};
        shader.vertexShader='varying vec3 coatPoint; varying vec3 coatNormal; uniform vec2 furFrame;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
            coatPoint=(position-vec3(0.,furFrame.x,0.))*furFrame.y;
            coatNormal=normal;`);
        shader.fragmentShader='varying vec3 coatPoint; varying vec3 coatNormal; uniform sampler2D furTile; uniform float wolfMix;\n'+
            shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
            vec3 p=coatPoint;
            vec3 albedo=diffuseColor.rgb;
            float lightness=dot(albedo,vec3(.30,.58,.12));
            float furMask=smoothstep(.04,.18,lightness)*smoothstep(.055,.20,p.y);
            // Antlers, tongue, eyes and hooves keep their original surface.
            furMask*=mix(1.-smoothstep(.58,.73,p.y),1.-smoothstep(.12,.32,albedo.r-albedo.g)*smoothstep(.04,.17,albedo.b-albedo.g),wolfMix);
            vec2 flow=vec2(p.z*.95+p.x*.72,p.y+.23*p.z+.11*abs(p.x));
            float stroke=texture2D(furTile,flow*3.4).r-.5;
            float crossStroke=texture2D(furTile,vec2(p.x+p.z*.26,p.y+.13*p.z)*3.1).r-.5;
            stroke=mix(stroke,crossStroke,smoothstep(.45,.94,abs(normalize(coatNormal).z)));
            vec3 undercoat=mix(vec3(.21,.105,.055),vec3(.17,.18,.19),wolfMix);
            vec3 guardHair=mix(vec3(.91,.67,.40),vec3(.89,.84,.72),wolfMix);
            vec3 painted=mix(albedo,mix(undercoat,guardHair,smoothstep(.10,.85,lightness)),.27);
            diffuseColor.rgb=mix(albedo,painted*(1.+.88*stroke),furMask);`);
    };
}
