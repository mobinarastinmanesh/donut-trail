/* Each round starts somewhere in the daylight cycle, with an independent weather front. */
function createForestAtmosphere(scene, renderer, groundWeather) {
    const phases = [
        {name:'morning', top:0x74a7c7, horizon:0xf2d6ad, light:0xffdea8, fill:0xffefdc, ground:0x8c9482, power:1, ambient:.81, direction:[.76,.42,-.57]},
        {name:'noon', top:0x589cc6, horizon:0xd3e6e3, light:0xfff2d5, fill:0xe5f2ff, ground:0x8c9a76, power:.83, ambient:.78, direction:[.26,.94,-.21]},
        {name:'evening', top:0x767eae, horizon:0xf6b187, light:0xffb779, fill:0xe7d6cf, ground:0x8a8187, power:1.06, ambient:.68, direction:[-.72,.29,-.62]},
        {name:'night', top:0x0d1832, horizon:0x556b82, light:0xc2dcff, fill:0x9eafd0, ground:0x657691, power:.46, ambient:.62, direction:[-.48,.45,-.76]}
    ];
    for (const phase of phases) {
        for (const key of ['top','horizon','light','fill','ground']) phase[key]=new THREE.Color(phase[key]);
        phase.direction=new THREE.Vector3(...phase.direction).normalize();
    }
    const params=new URLSearchParams(location.search);
    const requested=phases.findIndex(p=>p.name===params.get('time'));
    const firstPhase=requested<0?Math.floor(Math.random()*4):requested;
    const weather=['clear','rain','snow'];
    const firstWeather=weather.includes(params.get('weather'))?params.get('weather'):weather[Math.floor(Math.random()*3)];
    const nextWeather=firstWeather==='clear'?(Math.random()<.5?'rain':'snow'):'clear';
    const frontArrival=20+Math.random()*12;
    const smooth=(x)=>{x=THREE.Math.clamp(x,0,1);return x*x*(3-2*x);};

    scene.fog=new THREE.FogExp2(0xd0d8c8,.00019);
    const fill=new THREE.HemisphereLight(), sun=new THREE.DirectionalLight();
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    Object.assign(sun.shadow.camera,{left:-305,right:305,top:305,bottom:-305,near:1,far:1320});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias=-.00045;
    scene.add(fill,sun,sun.target);

    const uniforms={
        topTint:{value:new THREE.Color()}, airTint:{value:scene.fog.color}, sunTint:{value:sun.color},
        direction:{value:new THREE.Vector3()}, cloud:{value:0}, darkness:{value:0}, seconds:{value:0}
    };
    const sky=new THREE.Mesh(new THREE.SphereBufferGeometry(14800,40,18),new THREE.ShaderMaterial({
        uniforms, side:THREE.BackSide, depthWrite:false,
        vertexShader:`
            varying vec3 ray;
            void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
        `,
        fragmentShader:`
            varying vec3 ray;
            uniform vec3 topTint,airTint,sunTint,direction;
            uniform float cloud,darkness,seconds;
            float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
            float noise(vec2 p){
                vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
                return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
            }
            void main(){
                vec3 r=normalize(ray);
                float h=max(r.y,0.);
                vec3 sky=mix(airTint,topTint,1.-exp(-3.8*h));
                float disc=max(0.,dot(r,direction));
                sky+=sunTint*(.23*pow(disc,55.)+.74*smoothstep(.9991,.9998,disc))*(1.-.91*cloud);
                vec2 angular=vec2(atan(r.x,r.z),asin(clamp(r.y,-1.,1.)))*230.;
                float star=smoothstep(.992,1.,hash(floor(angular)))*(1.-smoothstep(.04,.31,length(fract(angular)-.5)));
                sky+=vec3(star*darkness*smoothstep(.02,.16,h)*.8);
                vec2 p=r.xz/(h+.12)*2.+vec2(seconds*.013,seconds*.004);
                float n=.56*noise(p)+.29*noise(p*2.15)+.15*noise(p*4.4);
                float layer=smoothstep(.60-.31*cloud,.79-.20*cloud,n)*smoothstep(.0,.13,h);
                vec3 clouds=mix(airTint*.94+vec3(.07),airTint*.69,cloud);
                gl_FragColor=vec4(mix(sky,clouds,layer*(.39+.51*cloud)),1.);
            }
        `
    }));
    sky.frustumCulled=false;
    sky.renderOrder=3;
    scene.add(sky);
    addForestRidges(scene);
    const rain=createForestPrecipitation(scene,false);
    const snow=createForestPrecipitation(scene,true);
    const overcast=new THREE.Color(0x929fa9), nightCloud=new THREE.Color(0x465366);
    const stormColor=new THREE.Color(), offset=new THREE.Vector3();
    return function update(seconds,player,camera) {
        // Hold each phase briefly before a gradual change into the next one.
        const clock=firstPhase+seconds/57, index=Math.floor(clock)%4;
        const a=phases[index], b=phases[(index+1)%4], blend=smooth((clock%1-.34)/.66);
        const night=THREE.Math.lerp(index===3?1:0,(index+1)%4===3?1:0,blend);
        const front=smooth((seconds-frontArrival)/10);
        const wet=THREE.Math.lerp(Number(firstWeather==='rain'),Number(nextWeather==='rain'),front);
        const frost=THREE.Math.lerp(Number(firstWeather==='snow'),Number(nextWeather==='snow'),front);
        const cloud=wet+.83*frost;
        stormColor.copy(overcast).lerp(nightCloud,night);
        scene.fog.color.copy(a.horizon).lerp(b.horizon,blend).lerp(stormColor,.76*cloud);
        scene.fog.density=.00014+.00009*wet+.00007*frost+.00003*night;
        uniforms.topTint.value.copy(a.top).lerp(b.top,blend).lerp(stormColor,.81*cloud);
        uniforms.direction.value.copy(a.direction).lerp(b.direction,blend).normalize();
        uniforms.cloud.value=cloud; uniforms.darkness.value=night; uniforms.seconds.value=seconds;
        sky.position.copy(camera.position);
        sun.color.copy(a.light).lerp(b.light,blend);
        sun.intensity=THREE.Math.lerp(a.power,b.power,blend)*(1-.68*cloud);
        fill.color.copy(a.fill).lerp(b.fill,blend);
        fill.groundColor.copy(a.ground).lerp(b.ground,blend);
        fill.intensity=THREE.Math.lerp(a.ambient,b.ambient,blend)+.14*cloud;
        sun.target.position.copy(player);
        sun.position.copy(player).add(offset.copy(uniforms.direction.value).multiplyScalar(610));
        groundWeather.value.set(wet,frost);
        rain(seconds,camera,wet);
        snow(seconds,camera,frost);
        return Math.max(night,.78*wet,.44*frost);
    };
}

// Two closed, irregular ridgelines surround the playable terrain. Their lower
// slopes overlap so gaps in the closer foothills reveal peaks beyond them.
function addForestRidges(scene) {
    function ridge(radius,foot,height,jagged,colors) {
        const mesh=new THREE.Geometry(), count=176;
        const tiers=7;
        function profile(t,cells,seed){
            const index=Math.floor(t*cells), f=t*cells-index;
            function knot(i){
                const v=Math.sin((i%cells)*127.1+seed*311.7)*43758.5453;
                return v-Math.floor(v);
            }
            return THREE.Math.lerp(knot(index),knot(index+1),f);
        }
        for(let i=0;i<count;i++){
            const t=i/count, a=t*Math.PI*2;
            const broad=.17+.49*profile(t,15,2)+.32*profile(t,33,5);
            const crest=height*(broad+jagged*(profile(t,83,1)-.5));
            const radiusAt=radius+260*Math.sin(7*a+.5)+140*Math.cos(11*a);
            for(let j=0;j<tiers;j++){
                const slope=j/(tiers-1), r=foot+(radiusAt-foot)*slope;
                const angle=a+.023*Math.sin(12*a+2*slope)*(1-slope);
                const spur=Math.sin(23*a+2*slope)*Math.sin(slope*Math.PI)*height*.11;
                const y=-112+crest*Math.pow(slope,1.22)+spur;
                mesh.vertices.push(new THREE.Vector3(r*Math.sin(angle),y,r*Math.cos(angle)));
            }
        }
        const stone=new THREE.Color(colors[2]), cap=new THREE.Color(0xc3cbc9);
        for(let i=0;i<count;i++)for(let j=0;j<tiers-1;j++){
            const k=i*tiers+j,n=((i+1)%count)*tiers+j;
            for(const indices of [[k,k+1,n],[n,k+1,n+1]]){
                const face=new THREE.Face3(...indices);
                for(const v of indices){
                    const altitude=mesh.vertices[v].y/height;
                    const tint=new THREE.Color(colors[0]).lerp(stone,THREE.Math.clamp(altitude*1.6,0,1));
                    if(jagged>.25)tint.lerp(cap,THREE.Math.smoothstep(altitude,.57,.70));
                    face.vertexColors.push(tint);
                }
                mesh.faces.push(face);
            }
        }
        mesh.computeFaceNormals();
        const material=new THREE.MeshLambertMaterial({vertexColors:THREE.VertexColors,flatShading:true,side:THREE.DoubleSide});
        scene.add(new THREE.Mesh(new THREE.BufferGeometry().fromGeometry(mesh),material));
    }
    ridge(7900,5400,1430,.48,[0x61717a,0x76828b,0x777e81]);
    ridge(5930,3400,580,.13,[0x455e53,0x556f62,0x647c70]);
}

// A wrapped volume follows the camera. World-space seeds keep drops steady as the fox moves.
function createForestPrecipitation(scene,isSnow) {
    const count=isSnow?900:1350, seeds=[], ends=[];
    for(let i=0;i<count;i++){
        const seed=[Math.random()*560,Math.random()*320,Math.random()*560];
        seeds.push(...seed);ends.push(0);
        if(!isSnow){seeds.push(...seed);ends.push(1);}
    }
    const geometry=new THREE.BufferGeometry();
    geometry.addAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
    geometry.addAttribute('tip',new THREE.Float32BufferAttribute(ends,1));
    const uniforms={seconds:{value:0},strength:{value:0},eye:{value:new THREE.Vector3()},pixels:{value:1}};
    const material=new THREE.ShaderMaterial({
        uniforms,transparent:true,depthWrite:false,
        vertexShader:`
            attribute float tip;
            uniform float seconds,pixels;
            uniform vec3 eye;
            varying float fade;
            void main(){
                vec3 p=position;
                ${isSnow?'p.x+=14.*sin(seconds*.74+p.z)+seconds*6.;p.z+=5.*cos(p.x*.07+seconds*.5);p.y-=seconds*(23.+.025*position.z);':'p.x+=seconds*33.;p.y-=seconds*215.;'}
                vec3 span=vec3(560.,320.,560.);
                p=eye+mod(p-eye+span*.5,span)-span*.5;
                vec4 view=viewMatrix*vec4(p+tip*vec3(-1.25,8.,0.),1.);
                fade=smoothstep(7.,35.,-view.z)*(1.-smoothstep(185.,273.,length(p-eye)));
                gl_Position=projectionMatrix*view;
                gl_PointSize=clamp(300./max(4.,-view.z),1.25,4.8)*pixels;
            }`,
        fragmentShader:`
            uniform float strength;
            varying float fade;
            void main(){
                float alpha=fade*strength;
                ${isSnow?'alpha*=1.-smoothstep(.16,.5,length(gl_PointCoord-.5));':''}
                gl_FragColor=vec4(${isSnow?'vec3(.90,.95,1.)':'vec3(.68,.81,.89)'},alpha*${isSnow?'.78':'.46'});
            }`
    });
    const particles=isSnow?new THREE.Points(geometry,material):new THREE.LineSegments(geometry,material);
    particles.frustumCulled=false;
    particles.renderOrder=4;
    scene.add(particles);
    uniforms.pixels.value=Math.min(devicePixelRatio,2);
    return function update(seconds,camera,strength){
        particles.visible=strength>.005;
        uniforms.eye.value.copy(camera.position);
        uniforms.seconds.value=seconds;
        uniforms.strength.value=strength;
    };
}
