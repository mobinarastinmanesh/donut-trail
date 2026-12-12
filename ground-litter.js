// Tile small details into the ground material so leaves follow the hills without extra meshes.
function createForestLitter() {
    const canvas=document.createElement('canvas');
    const size=512;
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    let seed=8147;
    function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; }
    const palette=['#877449','#766044','#9e8051','#817754','#9c7951','#a18d60'];
    for(let i=0;i<115;i++){
        const x=random()*size,y=random()*size,angle=random()*Math.PI*2;
        const length=4+random()*11,width=length*(.19+.13*random());
        const color=palette[Math.floor(random()*palette.length)];
        for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
            if(x+ox<-25 || x+ox>size+25 || y+oy<-25 || y+oy>size+25)continue;
            ctx.save();ctx.translate(x+ox,y+oy);ctx.rotate(angle);
            ctx.strokeStyle='#594737';
            if(i%8===0){
                ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-length,1);ctx.lineTo(1,-1);
                ctx.lineTo(length,0);ctx.moveTo(1,-1);ctx.lineTo(6,-4);ctx.stroke();
            }else{
                ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-length*.53,0);
                ctx.quadraticCurveTo(-1,-width,length*.55,-1);
                ctx.quadraticCurveTo(1,width,-length*.53,0);ctx.fill();
                ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(-length*.65,0);ctx.lineTo(length*.36,-.7);ctx.stroke();
            }
            ctx.restore();
        }
    }
    const texture=new THREE.CanvasTexture(canvas);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=4;
    return texture;
}
