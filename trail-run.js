(function () {
    'use strict';
    const {donuts: goal, seconds: limit} = trailRules;
    const digits = trailDigits;
    const el = id => document.getElementById(id);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 1, 22000);
    const renderer = new THREE.WebGLRenderer({antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches ? 1.5 : 2));
    renderer.setSize(innerWidth, innerHeight);
    document.body.appendChild(renderer.domElement);
    const trees = new THREE.Group(), terrain = createForest(scene,trees);
    const updateAtmosphere=createForestAtmosphere(scene,renderer,terrain.groundWeather);
    const pressed = new Set(), touch = new Map();
    const wheel = createSteeringWheel(el('wheel'),unlockAudio);
    function releaseControls(){
        pressed.clear();resetPedals();wheel.reset();
    }
    const clock = new THREE.Clock();
    let honeyCollected=false;
    let elapsed=0, score=0, health=trailRules.lives, lastHit=-5, paused=false, finished=false, previousTime=-1, notice;
    let roundReady=false;
    function loadFailed(name){
        el('loading').innerHTML='<p>The '+name+' could not load.</p><a class="action" href="project.html">Try again</a>';
    }
    terrain.habitatVisibility = createHabitatVisibility();
    const stones=createForestStones(scene,terrain,trees);
    let kit, fox;
    const kitReady=new Promise(resolve=>{
        kit=createFoxKit(scene,terrain,stones.hideouts,resolve);
    });
    const foxReady=new Promise(resolve=>{
        fox=createPlayerFox(()=>resolve(true),()=>resolve(false));
    });
    fox.position.set(10,terrain.heightAt(10,0),0); fox.scale.setScalar(30); scene.add(fox);
    const wolf=createForestWolf(scene,terrain);
    const staminaMeter=el('stamina'), chaseAlert=el('chase');
    let stamina=4;

    const pickups=[];
    const models=['glazed','sprinkles','frosted','cereal','chocolate','classic'];
    const donutLoader=new THREE.GLTFLoader();
    const donutModels=models.map(name=>new Promise((resolve,reject)=>{
        donutLoader.load('model/donuts/'+name+'.glb',asset=>resolve(asset.scene),undefined,reject);
    }));
    const donutsReady=Promise.all(donutModels).then(()=>true,error=>{
        console.error('Could not load a donut:',error);
        return false;
    });
    Promise.all([foxReady,kitReady,terrain.cottageReady,donutsReady]).then(([adult,cub,cottage,donuts])=>{
        if(!adult||!cub||!cottage||!donuts){loadFailed(!adult?'fox':!cub?'cub':!cottage?'cottage':'donuts');return;}
        clock.getDelta();
        roundReady=true;
        el('loading').hidden=true;
        unlockAudio();
    });
    function plantDonut(x,z,i,value=1) {
        const mesh=new THREE.Group();
        donutModels[i%models.length].then(model=>mesh.add(model.clone()),()=>{});
        mesh.userData.value=value;
        if(value===3){
            mesh.scale.setScalar(1.48);
            const halo=new THREE.Mesh(new THREE.TorusBufferGeometry(9,.3,5,6),
                new THREE.MeshBasicMaterial({color:0xffdf84}));
            mesh.add(halo);
        }
        mesh.userData.rest=terrain.walkingHeight(x,z)+13;
        mesh.position.set(x,mesh.userData.rest,z);mesh.rotation.x=-.24;
        pickups.push(mesh);scene.add(mesh);
    }
    plantDonut(10,-70,0);
    plantDonut(-24,-182,1);
    [-65,65].forEach((offset,i)=>plantDonut(terrain.bridge.x,terrain.bridge.z+offset,i+2));
    // Offsets keep the pickups inside the clearing that the forest reserves for the trail.
    const farBankRoute=[
        [-560,-35],[terrain.fork.middle,0,3],[-980,-56],[-1200,43],[-1460,-52],
        [-1710,49],[-1940,-46],[-2170,48],[-2370,-54],[-2550,38],[-2730,-32]
    ];
    farBankRoute.forEach(([z,offset,value],i)=>plantDonut(terrain.pathCenter(z)+offset,z,i+4,value));

    function pineconeGeometry(){
        const cone=new THREE.Geometry();
        const core=new THREE.IcosahedronGeometry(1,1);
        core.faces.forEach(face=>face.color.setHex(0x653a22));
        cone.merge(core,new THREE.Matrix4().makeScale(9,9,13));
        const scale=new THREE.IcosahedronGeometry(1,0), pose=new THREE.Object3D();
        for(let band=0;band<5;band++){
            const radius=7.8-1.1*Math.abs(band-2);
            for(let i=0;i<8;i++){
                const a=(i+band*.5)*Math.PI/4;
                scale.faces.forEach(face=>face.color.setHex((i+band)%3===0?0xc38b51:0xa16a39));
                pose.position.set(Math.cos(a)*radius,Math.sin(a)*radius,(band-2)*4.7);
                pose.rotation.set(0,.35,a,'ZXY');
                pose.scale.set(4.2,3.8,5.6);pose.updateMatrix();
                cone.merge(scale,pose.matrix);
            }
        }
        return new THREE.BufferGeometry().fromGeometry(cone);
    }
    const coneShape=pineconeGeometry();
    const coneMaterial=new THREE.MeshLambertMaterial({vertexColors:THREE.FaceColors});
    const rollingCones=[{z:-1120,phase:.4,speed:1.55},{z:-1940,phase:2.5,speed:1.95}];
    for(const cone of rollingCones){
        cone.mesh=new THREE.Mesh(coneShape,coneMaterial);
        cone.footprint=terrain.collision.circle(0,cone.z,13,'cone');
        scene.add(cone.mesh);
    }
    function moveCones(){
        for(const cone of rollingCones){
            const offset=64*Math.sin(elapsed*cone.speed+cone.phase);
            const x=terrain.pathCenter(cone.z)+offset;
            cone.footprint.x=x;
            cone.mesh.position.set(x,terrain.heightAt(x,cone.z)+10,cone.z);
            cone.mesh.rotation.z=-offset/10;
        }
    }
    moveCones();
    const checkpoint={x:terrain.bridge.x,z:terrain.bridge.z+terrain.bridge.halfLength+13};
    function fallInWater(){
        health--;el('health').textContent='♥ '+digits.format(health);sound(knock);
        if(!health){end('lake');return;}
        fox.position.set(checkpoint.x,terrain.heightAt(checkpoint.x,checkpoint.z),checkpoint.z);
        fox.rotation.y=0;lastHit=elapsed;
        kit.returnToBank(fox);
        releaseControls();
        announce('Back on the bank · One life lost',1800);
    }
    const updateFish = createForestFish(scene,terrain);
    const clues=createCubClues(scene,terrain,stones,kit);
    plantForestFlowers(scene,terrain,trees,stones,clues);
    const updateBirds=createForestBirds(scene,terrain,stones,trees);
    const updateDeer=createForestDeer(scene,terrain,trees,stones);
    const ambience=createForestAmbience();
    const chime=new Audio('music/eat1.mp3'), knock=new Audio('music/1.mp3');
    chime.volume=.34; knock.volume=.25;
    let muted=false;
    try{muted=localStorage.getItem('laki.trail.muted')==='true';}catch(e){}
    function updateAudio(){
        chime.muted=knock.muted=muted;
        if(muted)ambience.pause();
        el('audio').textContent=muted?'Unmute':'Mute';
        el('audio').setAttribute('aria-pressed',String(muted));
    }
    updateAudio();
    el('audio').onclick=()=>{
        muted=!muted; updateAudio();
        try{localStorage.setItem('laki.trail.muted',String(muted));}catch(e){}
        if(!muted)unlockAudio();
    };
    function unlockAudio(){
        if(!muted&&!paused&&!finished&&!document.hidden)ambience.play();
    }
    renderer.domElement.addEventListener('click',unlockAudio);
    window.addEventListener('pagehide',()=>ambience.pause());
    function sound(clip){clip.currentTime=0;clip.play().catch(()=>{});}
    function announce(text,duration){
        clearTimeout(notice);el('feedback').textContent=text;el('feedback').hidden=false;
        notice=setTimeout(()=>{el('feedback').hidden=true;},duration);
    }
    for(let i=0;i<goal;i++)el('dots').appendChild(document.createElement('i'));
    function end(reason){
        if(finished)return;
        finished=true;ambience.pause();
        const seconds=Math.ceil(elapsed);
        const result=new URLSearchParams({reason,score,elapsed:seconds});
        if(reason==='home'){
            const earned={unhurt:health===trailRules.lives,honey:honeyCollected};
            for(const {id} of rescueChallenges){
                result.set(id,earned[id]?'1':'0');
                if(earned[id]){
                    try{localStorage.setItem(challengeKey(id),'1');}catch(e){}
                }
            }
            try{const best=Number(localStorage.getItem('laki.trail.home.fastest'));if(!best||seconds<best)localStorage.setItem('laki.trail.home.fastest',seconds);}catch(e){}
        }
        location.href='game_over.html?'+result;
    }
    function setPaused(value, focusButton=false){
        if(finished||!roundReady)return;
        paused=value;releaseControls();clock.getDelta();
        el('break').hidden=!value;el('pause').hidden=value;
        if(value)ambience.pause();else unlockAudio();
        if(focusButton)el(value?'resume':'pause').focus();
    }
    el('pause').onclick=e=>setPaused(true,e.detail===0);el('resume').onclick=e=>setPaused(false,e.detail===0);
    const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
    window.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!e.repeat)setPaused(!paused,true);
        if(e.key==='Shift'&&!paused)pressed.add('Shift');
        if(arrows.includes(e.key)){e.preventDefault();if(!paused){pressed.add(e.key);unlockAudio();}}
    });
    window.addEventListener('keyup',e=>pressed.delete(e.key));
    document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseControls();ambience.pause();setPaused(true);}});
    window.addEventListener('blur',releaseControls);
    window.addEventListener('orientationchange',releaseControls);
    const pedals=document.querySelector('.pedals');
    const pedalButtons=Array.from(pedals.querySelectorAll('[data-key]'));
    function updatePedal(id,button){
        if(touch.get(id)===button)return;
        if(button)touch.set(id,button);else touch.delete(id);
        for(const pedal of pedalButtons)pedal.classList.toggle('held',Array.from(touch.values()).includes(pedal));
    }
    const resetPedals=bindTrailContacts(pedals,(id,point)=>{
        if(paused||finished)return;
        const button=point.target.closest('[data-key]');
        if(button){updatePedal(id,button);unlockAudio();}
    },(id,point)=>{
        if(paused||finished)return;
        const node=document.elementFromPoint(point.clientX,point.clientY);
        updatePedal(id,node && pedals.contains(node) ? node.closest('[data-key]') : null);
    },id=>updatePedal(id,null));
    window.addEventListener('pagehide',releaseControls);
    function held(key){return pressed.has(key)||Array.from(touch.values()).some(button=>button.dataset.key===key);}
    let pressingTree=false;
    function checkObstacles(motion){
        const struckTree=motion.tree && !pressingTree;
        pressingTree=motion.tree;
        if(elapsed-lastHit<1.6)return;
        if(motion.cone || rollingCones.some(cone=>terrain.collision.overlapsFox(cone.footprint,fox))){
            lastHit=elapsed;health--;el('health').textContent='♥ '+digits.format(health);sound(knock);
            if(!health)end('pinecone');else announce('Pinecone hit · One life lost',1200);
            return;
        }
        if(struckTree){
            lastHit=elapsed;health--;el('health').textContent='♥ '+digits.format(health);sound(knock);
            if(!health)end('tree');else announce('Tree hit · One life lost',1200);
        }
    }
    function checkPickups(){
        for(let i=pickups.length-1;i>=0;i--){
            const piece=pickups[i], pos=piece.position;
            pos.y=piece.userData.rest+1.6*Math.sin(elapsed*3+i);
            piece.rotation.y=.55*Math.sin(elapsed*2+i);
            const honey=piece.userData.value===3;
            if((score===goal && !honey) || Math.hypot(pos.x-fox.position.x,pos.z-fox.position.z)>17)continue;
            pickups.splice(i,1);scene.remove(piece);
            if(honey)honeyCollected=true;
            const previousScore=score;
            score=Math.min(goal,score+piece.userData.value);
            el('score').textContent=digits.format(score)+' of '+goal+' donuts';
            for(let slot=previousScore;slot<score;slot++)el('dots').children[slot].className='full';
            sound(chime);
            announce(honey?'Honey donut collected!':score===goal?'Basket full!':score===6?'Basket half full!':'One more donut!',800);
        }
    }
    const look=new THREE.Vector3(), wolfOffset=new THREE.Vector3();
    const back=new THREE.Vector3(), right=new THREE.Vector3(), viewUp=new THREE.Vector3();
    const verticalSlope=Math.tan(THREE.Math.degToRad(camera.fov*.5));
    let cameraDistance=163, chaseBlend=0;
    function framePlayers(dt){
        const ease=1-Math.exp(-5*dt);
        if(homecoming!==null){
            look.copy(fox.position).lerp(kit.position,.45);
            look.y+=11;
            back.set(32,32,89).add(look);
            camera.position.lerp(back,ease);
            camera.lookAt(look);
            return;
        }
        chaseBlend+=((wolf.chasing?1:0)-chaseBlend)*ease;
        const yaw=fox.rotation.y+.65*chaseBlend;
        back.set(Math.sin(yaw),.36+.14*chaseBlend,Math.cos(yaw)).normalize();
        right.crossVectors(camera.up,back).normalize();
        viewUp.crossVectors(back,right);
        wolfOffset.subVectors(wolf.model.position,fox.position);
        const midpoint=.5*chaseBlend;
        look.copy(fox.position).addScaledVector(wolfOffset,midpoint);
        look.y+=18;
        let distance=163+25*chaseBlend;
        if(wolf.chasing){
            // Fit both animals, including their head and tail, in the perspective frustum.
            const depth=wolfOffset.dot(back);
            const horizontal=Math.abs(wolfOffset.dot(right));
            const vertical=Math.abs(wolfOffset.dot(viewUp));
            for(const fraction of [-midpoint,1-midpoint]){
                const width=(horizontal*Math.abs(fraction)+36)/(verticalSlope*camera.aspect*.86);
                const height=(vertical*Math.abs(fraction)+35)/(verticalSlope*.79);
                distance=Math.max(distance,depth*fraction+Math.max(width,height)+30);
            }
        }
        cameraDistance=Math.max(distance,cameraDistance+(distance-cameraDistance)*ease);
        camera.position.copy(look).addScaledVector(back,cameraDistance);
        camera.lookAt(look);
    }
    let forkSeen=false, homecoming=null;
    function frame(){
        requestAnimationFrame(frame);
        const actual=clock.getDelta(), dt=Math.min(.1,actual);
        if(homecoming!==null && !paused && !finished){
            homecoming+=actual;
            kit.nuzzle(dt,fox);
            animatePlayerFox(fox,dt,false,false,false);
            if(homecoming>=2){end('home');return;}
        }else if(roundReady&&!paused&&!finished){
            elapsed=Math.min(limit,elapsed+actual);
            const left=Math.ceil(limit-elapsed);
            if(left!==previousTime){el('time').textContent=digits.format(left)+' s';el('time').classList.toggle('urgent',left<=10);previousTime=left;}
            if(left===0){end('time');return;}
            const touchSprint=held('SprintForward');
            const run=Number(held('ArrowUp')||touchSprint)-Number(held('ArrowDown'));
            const wantsSprint=run>0&&(held('Shift')||touchSprint);
            const boost=wantsSprint?Math.min(stamina,dt):0;
            stamina=wantsSprint?Math.max(0,stamina-boost):Math.min(4,stamina+dt*.75);
            staminaMeter.value=stamina;
            const steering=THREE.Math.clamp(Number(held('ArrowLeft'))-Number(held('ArrowRight'))+wheel.turn,-1,1);
            const turn=steering*dt*Math.PI/2;
            moveCones();
            const motion=terrain.collision.move(fox,turn,-run*dt*100-boost*80);
            fox.position.x=THREE.Math.clamp(fox.position.x,-3450,3450);
            fox.position.z=THREE.Math.clamp(fox.position.z,-3450,3450);
            groundPlayerFox(fox,terrain);
            animatePlayerFox(fox,dt,motion.moved,run<0,boost>0);
            if(terrain.isInWater(fox.position.x,fox.position.z)){fallInWater();return;}
            const wolfEvent=wolf.update(dt,fox.position);
            const wasFollowing=kit.following;
            const kitEvent=kit.update(dt,fox,wolf.model.position,wolf.alerting || wolf.chasing,wolf.chasing);
            if(wolfEvent){
                chaseAlert.hidden=wolfEvent!=='spotted';
                if(wolfEvent==='escaped')announce('You lost the wolf!',1500);
                if(wolfEvent==='caught'&&elapsed-lastHit>=1.6){
                    lastHit=elapsed;health--;el('health').textContent='♥ '+digits.format(health);sound(knock);
                    if(!health){end('wolf');return;}
                    announce('Wolf caught you · One life lost',1500);
                }
            }
            checkObstacles(motion);if(!finished)checkPickups();
            if(!forkSeen && terrain.onBridge(fox.position.x,fox.position.z) && fox.position.z<terrain.bridge.z){
                forkSeen=true;
                announce('Flowers hide you. The wolf guards the honey donut.',4500);
            }
            if(!finished && wolfEvent!=='caught'){
                if(!wasFollowing && kit.following)announce('Together again! Head back across the bridge.',2600);
                else if(kitEvent==='warning'){
                    ambience.cubWhine();
                    announce('Your cub hears the wolf. The flowers offer cover.',3000);
                }
                else if(kitEvent==='frightened')announce('Your cub ran to your side!',1700);
            }
            if(!finished && kit.following){
                const atHome=terrain.atCottage(fox.position);
                if(atHome && terrain.atCottage(kit.position)){
                    homecoming=0;releaseControls();chaseAlert.hidden=true;
                    el('feedback').hidden=true;
                    el('objective').textContent='Safe at home';
                }
                const objective=atHome?'Wait for your cub':'Bring your cub to the porch';
                if(homecoming===null && el('objective').textContent!==objective)el('objective').textContent=objective;
                // Falling on the way back returns the pair to the bank they came from.
                const riverOffset=fox.position.z-terrain.riverCenter(fox.position.x);
                if(Math.abs(riverOffset)>85){
                    checkpoint.z=terrain.bridge.z+Math.sign(riverOffset)*(terrain.bridge.halfLength+13);
                }
            }
            updateFish(dt);
            const warningSource=wolfEvent==='warning'?wolf.model.position:null;
            if(warningSource){
                wolfOffset.subVectors(warningSource,camera.position).normalize();
                ambience.alarmCall(THREE.Math.clamp(wolfOffset.dot(right),-1,1));
            }
            updateBirds(dt,warningSource);
            updateDeer(dt,fox);
        }
        framePlayers(paused?0:dt);
        terrain.habitatVisibility.update(dt,camera.position);
        const visualTime=elapsed+(homecoming || 0);
        const darkness=updateAtmosphere(visualTime,fox.position,camera);
        if(roundReady && !finished){
            clues.update(elapsed,fox.position);
            if(!kit.following){
                const hint=fox.position.z<terrain.bridge.z-terrain.bridge.halfLength?clues.hint():'Find your cub across the bridge';
                if(el('objective').textContent!==hint)el('objective').textContent=hint;
            }
        }
        terrain.updateCottageYard(visualTime,terrain.groundWeather.value.x,darkness);
        ambience.update(terrain.groundWeather.value.x,terrain.groundWeather.value.y);
        renderer.render(scene,camera);
    }
    window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
    frame();
})();
