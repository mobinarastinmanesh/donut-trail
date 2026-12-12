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

    return {play,pause,update};
}
