// The gable faces the meadow. Merge solid details so each material costs one draw call.
function createForestCottage() {
    const house = new THREE.Group();
    const solid = new THREE.Geometry(), light = new THREE.Geometry();
    const cube = new THREE.BoxGeometry(1,1,1);
    const round = new THREE.CylinderGeometry(1,1,1,12);
    const leaf = new THREE.IcosahedronGeometry(1,0);
    const pose = new THREE.Object3D();
    const oak = 0x684636, trim = 0x935e40, plaster = 0xf1d3a2, teal = 0x3e7066;
    function part(shape,color,x,y,z,w,h,d,angle=0,tilt=0,glow=false) {
        pose.position.set(x,y,z);
        pose.rotation.set(tilt,0,angle);
        pose.scale.set(w,h,d);
        pose.updateMatrix();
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
                for(let c=0;c<columns;c++) {
                    const shade=slates[(c*7+r*3+Math.floor(c/3)+side+1)%slates.length];
                    box(shade,x+side*(span*t+1),y+rise*(1-t)+2.5,z+depth*((c+.5)/columns-.5),
                        run/rows+1.4,2.4,depth/columns-.15,angle+.045*side);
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
    function windowBay(x,y,z,side) {
        function frame(color,dx,dy,dz,w,h,d,glow=false) {
            if(side) part(cube,color,x+dz,y+dy,z-dx,d,h,w,0,0,glow);
            else part(cube,color,x+dx,y+dy,z+dz,w,h,d,0,0,glow);
        }
        frame(oak,0,0,0,19,23,3);
        frame(0xffc777,0,0,1.8,15.5,19,1,true);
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
    for(const [geometry,material] of [
        [solid,new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors,flatShading:true})],
        [light,new THREE.MeshBasicMaterial({vertexColors:THREE.FaceColors})]
    ]) {
        const mesh=new THREE.Mesh(new THREE.BufferGeometry().fromGeometry(geometry),material);
        mesh.castShadow=mesh.receiveShadow=geometry===solid;
        house.add(mesh);
    }
    house.name='forest-house';
    return house;
}
