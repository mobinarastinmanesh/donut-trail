// Fixed XZ footprints are independent of the camera, frame rate and shadow detail.
function createForestCollision() {
    const solids = [];
    function add(x,z,halfX,halfZ,radius,kind) {
        const solid = {x,z,halfX,halfZ,radius,kind};
        solids.push(solid);
        return solid;
    }
    function circle(x,z,radius,kind) { return add(x,z,0,0,radius,kind); }
    function box(x,z,halfX,halfZ) { return add(x,z,halfX,halfZ,0,'wall'); }

    // These overlapping discs run from the muzzle to the tail of the adult model.
    const discs = [[-12,8],[-4,8],[4,8],[12,7],[20,6],[25,4]];
    function clearance(solid,x,z,yaw) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw);
        let gap = Infinity;
        for (const [offset,radius] of discs) {
            const dx = Math.abs(x+offset*sin-solid.x)-solid.halfX;
            const dz = Math.abs(z+offset*cos-solid.z)-solid.halfZ;
            const distance = Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz));
            gap = Math.min(gap,distance-solid.radius-radius);
        }
        return gap;
    }
    function overlapsFox(solid,fox) {
        return clearance(solid,fox.position.x,fox.position.z,fox.rotation.y)<0;
    }
    function move(fox,turn,travel) {
        const pos = fox.position, rotation = fox.rotation;
        if (!turn && !travel) return {tree:false,cone:false,moved:false};
        const reach = 31+Math.abs(travel);
        const nearby = solids.filter(s => Math.abs(pos.x-s.x)<=s.halfX+s.radius+reach &&
            Math.abs(pos.z-s.z)<=s.halfZ+s.radius+reach);
        const startX=pos.x, startZ=pos.z;
        let tree=false, cone=false;
        function attempt(x,z,yaw) {
            for (const solid of nearby) {
                const gap=clearance(solid,x,z,yaw);
                // Allow escape if a model finished loading around the player.
                if (gap>=0) continue;
                const previous=clearance(solid,pos.x,pos.z,rotation.y);
                const outward=Math.hypot(x-solid.x,z-solid.z)-Math.hypot(pos.x-solid.x,pos.z-solid.z);
                if (previous>=0 || (gap<previous-1e-7 && outward<=0)) {
                    if (solid.kind==='tree') tree=true;
                    if (solid.kind==='cone') cone=true;
                    return false;
                }
            }
            pos.x=x;pos.z=z;rotation.y=yaw;
            return true;
        }
        const steps=Math.max(1,Math.ceil((Math.abs(travel)+29*Math.abs(turn))/2));
        for (let i=0;i<steps;i++) {
            if (turn) attempt(pos.x,pos.z,rotation.y+turn/steps);
            if (!travel) continue;
            const dx=travel*Math.sin(rotation.y)/steps, dz=travel*Math.cos(rotation.y)/steps;
            if (attempt(pos.x+dx,pos.z+dz,rotation.y)) continue;
            // Keep the unblocked component when walking diagonally into a wall.
            if (Math.abs(dx)>.00001) attempt(pos.x+dx,pos.z,rotation.y);
            if (Math.abs(dz)>.00001) attempt(pos.x,pos.z+dz,rotation.y);
        }
        return {tree,cone,moved:Math.hypot(pos.x-startX,pos.z-startZ)>.001};
    }
    function clearGround(x,z,margin){
        return solids.every(s=>{
            const dx=Math.abs(x-s.x)-s.halfX, dz=Math.abs(z-s.z)-s.halfZ, reach=s.radius+margin;
            return dx>reach || dz>reach || Math.hypot(Math.max(0,dx),Math.max(0,dz))>reach;
        });
    }
    return {circle,box,move,overlapsFox,clearGround};
}
