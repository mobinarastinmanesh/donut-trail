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

    // Cache the convex outline once per shared mesh. Trees use only their low trunk vertices.
    const outlines=new WeakMap();
    function outline(mesh,kind,maxY=Infinity,existing) {
        const geometry=mesh.geometry;
        if(!outlines.has(geometry)) outlines.set(geometry,new Map());
        const cache=outlines.get(geometry);
        if(!cache.has(maxY)) {
            const points=[];
            if(geometry.vertices) {
                for(const v of geometry.vertices) if(v.y<=maxY) points.push([v.x,v.z]);
            } else {
                const pos=geometry.attributes.position;
                // r105 returns raw integers for the flower pack's normalized Int16 positions.
                const unit=pos.normalized && pos.array instanceof Int16Array ? 1/32767 : 1;
                for(let i=0;i<pos.count;i++) {
                    if(pos.getY(i)*unit<=maxY) points.push([pos.getX(i)*unit,pos.getZ(i)*unit]);
                }
            }
            points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
            function half(sequence) {
                const chain=[];
                for(const p of sequence) {
                    while(chain.length>=2) {
                        const a=chain[chain.length-2], b=chain[chain.length-1];
                        if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0])) break;
                        chain.pop();
                    }
                    chain.push(p);
                }
                chain.pop();
                return chain;
            }
            cache.set(maxY,half(points).concat(half(points.reverse())));
        }
        const hull=cache.get(maxY);
        if(hull.length<3) return existing;
        mesh.updateWorldMatrix(true,false);
        const m=mesh.matrixWorld.elements;
        const vertices=hull.map(([x,z])=>[m[0]*x+m[8]*z+m[12],m[2]*x+m[10]*z+m[14]]);
        const xs=vertices.map(v=>v[0]), zs=vertices.map(v=>v[1]);
        const left=Math.min(...xs), right=Math.max(...xs), back=Math.min(...zs), front=Math.max(...zs);
        const solid=existing || add(0,0,0,0,0,kind);
        Object.assign(solid,{x:(left+right)/2,z:(back+front)/2,halfX:(right-left)/2,halfZ:(front-back)/2,radius:0});
        solid.edges=vertices.map(([x,z],i)=>{
            const next=vertices[(i+1)%vertices.length], dx=next[0]-x,dz=next[1]-z;
            return {x,z,dx,dz,lengthSq:dx*dx+dz*dz};
        });
        return solid;
    }
    function edgeDistance(solid,x,z) {
        if(solid.edges) {
            let inside=true, nearest=Infinity;
            for(const e of solid.edges) {
                const dx=x-e.x,dz=z-e.z;
                if(e.dx*dz-e.dz*dx<0) inside=false;
                const t=Math.max(0,Math.min(1,(dx*e.dx+dz*e.dz)/e.lengthSq));
                nearest=Math.min(nearest,(dx-t*e.dx)**2+(dz-t*e.dz)**2);
            }
            return (inside?-1:1)*Math.sqrt(nearest);
        }
        const dx=Math.abs(x-solid.x)-solid.halfX, dz=Math.abs(z-solid.z)-solid.halfZ;
        return Math.hypot(Math.max(0,dx),Math.max(0,dz))+Math.min(0,Math.max(dx,dz))-solid.radius;
    }

    // These overlapping discs run from the muzzle to the tail of the adult model.
    const discs = [[-12,8],[-4,8],[4,8],[12,7],[20,6],[25,4]];
    function clearance(solid,x,z,yaw) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw);
        let gap = Infinity;
        for (const [offset,radius] of discs) {
            gap=Math.min(gap,edgeDistance(solid,x+offset*sin,z+offset*cos)-radius);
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
            return dx>reach || dz>reach || edgeDistance(s,x,z)>margin;
        });
    }
    return {circle,box,outline,move,overlapsFox,clearGround};
}
