// The gable faces the meadow. Merge solid details so each material costs one draw call.
function createForestCottage() {
    const house = new THREE.Group();
    const solid = new THREE.Geometry(), light = new THREE.Geometry();
    const cube = new THREE.BoxGeometry(1,1,1);
    const round = new THREE.CylinderGeometry(1,1,1,12);
    const leaf = new THREE.IcosahedronGeometry(1,0);
    const pose = new THREE.Object3D();
    let localFrame;
    const oak = 0x684636, trim = 0x935e40, plaster = 0xf1d3a2, teal = 0x3e7066;
    function part(shape,color,x,y,z,w,h,d,angle=0,tilt=0,glow=false) {
        pose.position.set(x,y,z);
        pose.rotation.set(tilt,0,angle);
        pose.scale.set(w,h,d);
        pose.updateMatrix();
        if (localFrame) pose.matrix.premultiply(localFrame);
        shape.faces.forEach(f=>f.color.setHex(color));
        (glow ? light : solid).merge(shape,pose.matrix);
    }
    function box(...args) { part(cube,...args); }
    // A solid prism closes each gable right up to the ridge.
    function gable(width,rise,depth,x,y,z) {
        const profile = new THREE.Shape();
        profile.moveTo(-width/2,0); profile.lineTo(width/2,0); profile.lineTo(0,rise); profile.closePath();
        const shape = new THREE.ExtrudeGeometry(profile,{depth,bevelEnabled:false});
        part(shape,plaster,x,y,z-depth/2,1,1,1);
    }
    const slates = [0x476863,0x557973,0x64857a,0x516f71,0x607d78];
    function roof(x,y,z,span,rise,depth,rows,columns) {
        const slope = Math.atan2(rise,span), run = Math.hypot(span,rise);
        for (const side of [-1,1]) {
            const angle = -side*slope;
            box(oak,x+side*span/2,y+rise/2,z,run+2,3.8,depth+2,angle);
            for (let r=0;r<rows;r++) {
                const t=(r+.5)/rows;
                const stagger = r%2*.5;
                for(let c=0;c<columns+Math.ceil(stagger);c++) {
                    const left=Math.max(0,c-stagger), right=Math.min(columns,c+1-stagger);
                    const shade=slates[(c*7+r*3+Math.floor(c/3)+side+1)%slates.length];
                    box(shade,x+side*(span*t+1),y+rise*(1-t)+2.5,z+depth*((left+right)/(2*columns)-.5),
                        run/rows+1.4,2.4,depth*(right-left)/columns-.25,angle+.045*side);
                }
            }
        }
        box(0x44615d,x,y+rise+3,z,4,3.2,depth+2);
    }
    box(0x78746b,0,0,0,118,18,98);
    box(plaster,0,34,0,116,53,96);
    gable(116,37,96,0,60,0);
    roof(0,55,0,68,43,114,7,13);
    for(const x of [-57,57]) {
        for(const z of [-47,47]) box(oak,x,34,z,5,54,5);
        box(trim,x,22,0,3,3,97);
        box(oak,x,59,0,5,4,99);
    }
    for(const z of [-48,48]) {
        box(oak,0,60,z,117,4,4);
        box(oak,0,78,z,4,36,4);
        for(const side of [-1,1]) box(trim,side*33,69,z,3,21,3,-side*.63);
    }
    const stone = [0x999385,0x86877d,0xac9f87];
    for(let i=0;i<9;i++) box(stone[i%3],(i-4)*13,5,49,12.4,8,2.5);
    // Warm glass is unlit so the refuge stays legible at night.
    const occupiedWindows=[];
    function occupiedPane(x,y,z,side) {
        const canvas=document.createElement('canvas');
        canvas.width=96; canvas.height=120;
        const ctx=canvas.getContext('2d');
        const glow=ctx.createRadialGradient(68,76,3,44,55,90);
        glow.addColorStop(0,'#ffe9a8');glow.addColorStop(1,'#e7a258');
        const texture=new THREE.CanvasTexture(canvas);
        texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
        const pane=new THREE.Mesh(new THREE.PlaneBufferGeometry(15.5,19),
            new THREE.MeshBasicMaterial({map:texture}));
        pane.rotation.y=side?Math.PI/2:0;
        pane.position.set(x+(side?2.36:0),y,z+(side?0:2.36));
        house.add(pane);
        function oval(cx,cy,rx,ry,angle=0) {
            ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,angle,0,Math.PI*2);ctx.fill();
        }
        occupiedWindows.push(t=>{
            ctx.fillStyle=glow;ctx.fillRect(0,0,96,120);
            ctx.save();
            const stride=Math.sin(3*t), across=Math.sin(.39*t);
            ctx.translate(side?57+3*Math.sin(.85*t):47+78*across,side?81:76+1.6*stride*stride);
            ctx.scale(side?-1:Math.cos(.39*t)>=0?1:-1,1);
            ctx.fillStyle=ctx.strokeStyle='#8c5c43';ctx.lineCap='round';
            oval(0,-29,9,12,-.1);oval(7,-27,4,3);
            if(side)oval(-8,-33,5,5);
            oval(-1,-16,4.5,8);oval(-2,1,11,21,-.08);
            ctx.lineWidth=7;
            function limb(x,y,ex,ey,hx,hy) {
                ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.lineTo(hx,hy);ctx.stroke();
            }
            const reach=side?Math.sin(1.25*t):stride;
            limb(1,-10,7,3,side?19+3*reach:8+8*reach,side?-1-8*reach:14);
            limb(-5,17,-5-4*stride,30,-5-(side?2:10)*stride,53);
            limb(1,17,1+4*stride,30,1+(side?2:10)*stride,53);
            ctx.restore();texture.needsUpdate=true;
        });
    }
    function windowBay(x,y,z,side) {
        function frame(color,dx,dy,dz,w,h,d,glow=false) {
            if(side) part(cube,color,x+dz,y+dy,z-dx,d,h,w,0,0,glow);
            else part(cube,color,x+dx,y+dy,z+dz,w,h,d,0,0,glow);
        }
        frame(oak,0,0,0,19,23,3);
        if((side && z>0) || (!side && x>0)) occupiedPane(x,y,z,side);
        else frame(0xffc777,0,0,1.8,15.5,19,1,true);
        frame(trim,0,0,2.7,1.5,20,1);
        frame(trim,0,1,2.7,16,1.5,1);
        for(const s of [-1,1]) {
            frame(teal,s*13,0,0,6,21,2);
            for(const dy of [-7,6]) frame(0x739186,s*13,dy,1.4,6,1.3,1);
        }
        frame(trim,0,-12,2,23,4,6);
        for(let i=0;i<9;i++) {
            const dx=(i-4)*2.2,dy=-9+Math.sin(i*4);
            const px=side?x+3:x+dx,pz=side?z-dx:z+3;
            part(leaf,0x586c40,px,y+dy,pz,2.2,3,2);
            part(leaf,i%3?0xca6570:0xf7b863,px,y+dy+2,pz,1.7,1.6,1.7);
        }
    }
    for (const x of [-37,37]) windowBay(x,37,48.5,false);
    for (const sideZ of [-23,21]) windowBay(58,38,sideZ,true);
    part(round,oak,0,78,50,8.5,3,8.5,0,Math.PI/2);
    part(round,0xffcb81,0,78,52,6.6,1,6.6,0,Math.PI/2,true);
    box(trim,0,78,53,1.4,13,1); box(trim,0,78,53,13,1.4,1);
    box(oak,0,25,49,22,38,4);
    for(let i=0;i<5;i++) box(i%2?teal:0x507e71,(i-2)*3.4,24,52,3.3,33,2);
    part(leaf,0xffc165,6,23,54,1.5,1.5,1.5);
    box(trim,0,6,58,39,6,22);
    box(0x968775,0,2,71,41,4,8);
    for(const x of [-17,17]) box(oak,x,23,66,3,34,3);
    gable(38,10,19,0,41,58);
    roof(0,39,58,23,13,28,3,5);
    box(oak,18,34,54,1.3,6,1.3);
    box(0xffb765,18,31,54,4,5,4,0,0,true);
    for(const y of [28,34]) box(oak,18,y,54,5,1.5,5);
    for(let i=0;i<8;i++) box(stone[i%3],34,72+i*4,-23,14+(i%2),4,13);
    box(0x665a52,34,102,-23,18,4,17);
    // A recessed diamond pane, iron strap hinges and turned porch balusters.
    box(oak,0,33,53.1,7.3,7.3,1,Math.PI/4);
    box(0xffcd86,0,33,54,5.4,5.4,1,Math.PI/4,0,true);
    for(const y of [16,30]) {
        box(0x544943,-5.7,y,53.5,4.7,.85,1.2);
        part(leaf,0xccab75,-4.1,y,54.2,.48,.48,.4);
    }
    for(const x of [-17,17]) {
        box(trim,x,19,58.4,2.1,2.1,16);
        for(const z of [53,58,63]) {
            part(round,trim,x,13,z,.75,9,.75);
            part(leaf,oak,x,14,z,1.3,2,1.3);
        }
        box(trim,x*.85,37.3,66,2,7,2,-Math.sign(x)*.68);
    }
    for(let i=0;i<6;i++) {
        const y=77+i*4.4, x=34+(i%2?2.7:-2.7);
        box(i%2?0xa88872:0x92816e,x,y,-16.3,7.4,2.9,.85);
    }
    for(const x of [30,38]) {
        part(round,0x985e46,x,106,-23,3.3,7,3.3);
        part(round,0xb47c5e,x,110,-23,3.9,1.8,3.9);
        part(round,0x463d36,x,111,-23,2.6,.6,2.6);
    }
    // A projecting dormer breaks up the long east pitch. Build in its own gable coordinates.
    localFrame = new THREE.Matrix4().makeRotationY(Math.PI/2);
    localFrame.setPosition(new THREE.Vector3(36,74,13));
    box(plaster,0,2,0,24,17,26);
    gable(24,12,26,0,10,0);
    roof(0,8,0,15,15,33,3,5);
    box(oak,0,3,13.4,18,14,2);
    box(0xffc984,0,3,15,14,10,1,0,0,true);
    box(trim,0,3,16,1.4,11,1);
    box(trim,0,3,16,15,1.3,1);
    box(oak,0,-4,14,22,2,5);
    localFrame = null;

    // Irregular ivy climbs the corner and turns along the eaves above the shutters.
    function ivy(x,y,z,i) {
        const greens=[0x476547,0x597c50,0x73905a,0x82955b];
        for(let j=0;j<4;j++) {
            const a=i*2.39+j*1.7;
            part(leaf,greens[(i+j)%4],x+3.4*Math.cos(a),y+2.6*Math.sin(a),z+.7*j,
                2.7+j*.32,3.8,1.7,a*.6);
        }
    }
    for(let i=0;i<17;i++) ivy(54-2.7*Math.sin(i*.65),8+i*3,50,i);
    for(let i=0;i<10;i++) ivy(53-i*3.1,56-2.1*Math.sin(i*.7),50,i+17);
    // Split firewood under a cedar lean-to, with the cut ends visible from the path.
    for(const z of [-14,12]) box(oak,71,13,z,2.4,25,2.4);
    for(let i=0;i<7;i++) box(i%2?trim:0x85553a,65,27,(i-3)*4.8,18,2,4.7,-.20);
    for(let row=0;row<3;row++) {
        for(let i=0;i<5-row;i++) {
            const z=-12+row*2.6+i*5.2, y=4+row*4.3;
            part(round,0x705038,65,y,z,2.8,14,2.8,Math.PI/2);
            part(round,0xd1a071,72.2,y,z,2.4,.7,2.4,Math.PI/2);
            part(round,0x946441,72.7,y-.25,z+.22,1,.45,1,Math.PI/2);
        }
    }
    // A carved fox above the porch ties the refuge to its inhabitants.
    part(leaf,0xcc7744,0,44,72,5.1,4.2,1.7);
    for(const side of [-1,1]) {
        part(leaf,0xb85f35,side*3.1,47.5,72,1.6,3,1.1,-side*.30);
        part(leaf,0xf1d1a2,side*2,43.1,73,2.5,1.5,1);
    }
    part(leaf,oak,0,42.5,74,1,.8,1);
    // A flared terracotta pot and lavender at the foot of the porch.
    const pot = new THREE.CylinderGeometry(1,.70,1,9);
    part(pot,0xb87552,-23,6,60,4.6,9,4.6);
    part(round,0xcd8764,-23,10,60,5,2,5);
    for(let i=0;i<12;i++) {
        const a=i*2.4, h=4+(i%4);
        const x=-23+Math.cos(a)*3,z=60+Math.sin(a)*3;
        part(leaf,0x647750,x,10+h*.48,z,1.1,h,1.1,.28*Math.sin(a));
        part(leaf,i%3?0x927caa:0xb39ac4,x,10+h,z,1.15,2.3,1.15);
    }
    for(const [geometry,material] of [
        [solid,new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors,flatShading:true})],
        [light,new THREE.MeshBasicMaterial({vertexColors:THREE.FaceColors})]
    ]) {
        const mesh=new THREE.Mesh(new THREE.BufferGeometry().fromGeometry(geometry),material);
        mesh.castShadow=mesh.receiveShadow=geometry===solid;
        house.add(mesh);
    }
    let lastFrame=-1;
    house.userData.updateWindows=t=>{
        const frame=Math.floor(t*12);
        if(frame===lastFrame)return;
        lastFrame=frame;
        for(const draw of occupiedWindows)draw(t);
    };
    house.userData.updateWindows(0);
    house.name='forest-house';
    return house;
}
