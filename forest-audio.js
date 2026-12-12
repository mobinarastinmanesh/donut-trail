// The visual weather front supplies the rain and snow weights for this mix.
function createForestAmbience() {
    const layers = ['clear','rain','snow'].map(name => ({name, level:0}));
    let context, output, enabled = false;

    async function startLayer(layer) {
        try {
            const response = await fetch('music/forest-'+layer.name+'.m4a');
            if (!response.ok) throw new Error('HTTP '+response.status);
            const buffer = await context.decodeAudioData(await response.arrayBuffer());
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            layer.gain = context.createGain();
            layer.gain.gain.value = layer.level;
            source.connect(layer.gain).connect(output);
            source.start();
        } catch (error) {
            console.warn('Could not load forest ambience:',layer.name,error);
        }
    }

    function play() {
        const AudioEngine = window.AudioContext || window.webkitAudioContext;
        if (!AudioEngine) return;
        if (!context) {
            context = new AudioEngine();
            output = context.createGain();
            output.gain.value = 0;
            output.connect(context.destination);
            layers.forEach(startLayer);
        }
        if (context.state !== 'running') context.resume().catch(()=>{});
        if (enabled) return;
        enabled = true;
        output.gain.setTargetAtTime(.8,context.currentTime,.12);
    }

    function pause() {
        if (!enabled) return;
        enabled = false;
        output.gain.setTargetAtTime(0,context.currentTime,.025);
    }

    function update(rain,snow) {
        const clear = Math.max(0,1-rain-snow);
        for (const [i,weight] of [clear,rain,snow].entries()) {
            const layer = layers[i];
            const level = Math.sqrt(weight);
            if (level === layer.level) continue;
            layer.level = level;
            if (layer.gain) layer.gain.gain.setTargetAtTime(level,context.currentTime,.12);
        }
    }

    function alarmCall(pan){
        if(!enabled || !context || context.state!=='running')return;
        const stereo=context.createStereoPanner ? context.createStereoPanner() : null;
        if(stereo){stereo.pan.value=pan;stereo.connect(output);}
        for(let i=0;i<3;i++){
            const start=context.currentTime+i*.14, end=start+.11;
            const voice=context.createOscillator(), envelope=context.createGain();
            voice.frequency.setValueAtTime(1750+i*110,start);
            voice.frequency.exponentialRampToValueAtTime(2850,end-.035);
            voice.frequency.exponentialRampToValueAtTime(2100,end);
            envelope.gain.setValueAtTime(.0001,start);
            envelope.gain.exponentialRampToValueAtTime(.045,start+.02);
            envelope.gain.exponentialRampToValueAtTime(.0001,end);
            voice.connect(envelope);envelope.connect(stereo || output);
            voice.onended=()=>{voice.disconnect();envelope.disconnect();if(i===2 && stereo)stereo.disconnect();};
            voice.start(start);voice.stop(end);
        }
    }
    function cubWhine(){
        if(!enabled || context.state!=='running')return;
        const start=context.currentTime, voice=context.createOscillator(), envelope=context.createGain();
        voice.type='triangle';
        voice.frequency.setValueAtTime(590,start);
        voice.frequency.exponentialRampToValueAtTime(910,start+.13);
        voice.frequency.exponentialRampToValueAtTime(480,start+.42);
        envelope.gain.setValueAtTime(.0001,start);
        envelope.gain.exponentialRampToValueAtTime(.085,start+.06);
        envelope.gain.exponentialRampToValueAtTime(.0001,start+.43);
        voice.connect(envelope).connect(output);
        voice.onended=()=>{voice.disconnect();envelope.disconnect();};
        voice.start(start);voice.stop(start+.44);
    }
    return {play,pause,update,alarmCall,cubWhine};
}
