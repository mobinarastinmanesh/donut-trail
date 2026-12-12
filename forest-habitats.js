// Fixed world-space sites. Each population has its own repeatable jitter pattern.
function forestHabitats(size, trees, divisions, seed, visit) {
    const cell = size / divisions;
    function random() {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    }
    for (let row = 0; row < divisions; row++) {
        for (let col = 0; col < divisions; col++) {
            const x = (col + .2 + .6*random())*cell - size/2;
            const z = (row + .2 + .6*random())*cell - size/2;
            // Keep each population spread over the map, favouring the woods inside each cell.
            let anchor=null, best=(cell*.45)**2;
            for(const tree of trees.children){
                const p=tree.position;
                if(Math.floor((p.x+size/2)/cell)!==col || Math.floor((p.z+size/2)/cell)!==row)continue;
                const distance=(x-p.x)**2+(z-p.z)**2;
                if(distance<best){best=distance;anchor=p;}
            }
            if(!anchor){visit(x,z,random);continue;}
            const angle=random()*2*Math.PI, gap=65+55*random();
            const inset=cell*.12;
            const left=col*cell-size/2, bottom=row*cell-size/2;
            visit(THREE.Math.clamp(anchor.x+gap*Math.cos(angle),left+inset,left+cell-inset),
                THREE.Math.clamp(anchor.z+gap*Math.sin(angle),bottom+inset,bottom+cell-inset),random);
        }
    }
}

// A coarse index keeps the silhouette and UVs of the source model at a distance.
function distantHabitatGeometry(source) {
    source.computeBoundingBox();
    const bounds = source.boundingBox;
    const size = bounds.getSize(new THREE.Vector3());
    const cell = Math.max(size.x,size.y,size.z)/14;
    const positions = source.attributes.position;
    const cells = new Map(), representative = [];
    for (let i=0; i<positions.count; i++) {
        const x = Math.floor((positions.getX(i)-bounds.min.x)/cell);
        const y = Math.floor((positions.getY(i)-bounds.min.y)/cell);
        const z = Math.floor((positions.getZ(i)-bounds.min.z)/cell);
        const key = x + 16*(y + 16*z);
        if (!cells.has(key)) cells.set(key,i);
        representative.push(cells.get(key));
    }
    const indices = [];
    const count = source.index ? source.index.count : positions.count;
    for (let i=0; i<count; i+=3) {
        const a = representative[source.index ? source.index.getX(i) : i];
        const b = representative[source.index ? source.index.getX(i+1) : i+1];
        const c = representative[source.index ? source.index.getX(i+2) : i+2];
        if (a!==b && a!==c && b!==c) indices.push(a,b,c);
    }
    const geometry = new THREE.BufferGeometry();
    for (const name of Object.keys(source.attributes)) geometry.addAttribute(name,source.attributes[name]);
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return geometry;
}

function createHabitatVisibility() {
    const residents = [];
    const distantMeshes = new Map();
    let remaining = 0;
    return {
        add(model,range) {
            residents.push({model,range});
            remaining = 0;
        },
        addWildlife(model,range) {
            const detail = model.children[0];
            if (!distantMeshes.has(detail.geometry)) {
                const material = detail.material.clone();
                material.onBeforeCompile=detail.material.onBeforeCompile;
                material.morphTargets = material.morphNormals = false;
                distantMeshes.set(detail.geometry,new THREE.Mesh(distantHabitatGeometry(detail.geometry),material));
            }
            const distant = distantMeshes.get(detail.geometry).clone();
            distant.position.copy(detail.position);
            distant.rotation.copy(detail.rotation);
            distant.scale.copy(detail.scale);
            distant.visible = false;
            model.add(distant);
            residents.push({model,range,detail,distant});
            remaining = 0;
        },
        update(dt,viewer) {
            remaining -= dt;
            if (remaining > 0) return;
            remaining = .22;
            for (const {model,range,detail,distant} of residents) {
                const dx = model.position.x-viewer.x, dz = model.position.z-viewer.z;
                const nearby = dx*dx+dz*dz < range*range;
                if (detail) {
                    detail.visible = nearby;
                    distant.visible = !nearby;
                } else {
                    model.visible = nearby;
                }
            }
        }
    };
}
