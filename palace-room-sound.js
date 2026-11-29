// Quiet room effects follow the earthquake and each actor's foot contacts.
function PalaceRoomSound(stage) {
  const AudioEngine=window.AudioContext || window.webkitAudioContext;
  if (!AudioEngine) return null;
  let context,noise,lastStep=-1;
  const active=new Set();
  function prepare() {
    if (!context) {
      context=new AudioEngine();
      noise=context.createBuffer(1,Math.ceil(context.sampleRate*2.7),context.sampleRate);
      const data=noise.getChannelData(0);
      for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
    }
  }
  function unlock() {
    prepare();
    if (context.state==='suspended') context.resume().catch(()=>{});
  }
  stage.addEventListener('pointerdown',unlock);
  stage.addEventListener('keydown',unlock);
  function brush(delay,duration,frequency,volume,attack) {
    prepare();
    if (context.state!=='running') return;
    const source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain();
    const start=context.currentTime+delay;
    source.buffer=noise;
    tone.type='lowpass'; tone.frequency.value=frequency;
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(tone);tone.connect(gain);gain.connect(context.destination);
    active.add(source);
    source.onended=()=>{active.delete(source);source.disconnect();tone.disconnect();gain.disconnect();};
    source.start(start,Math.random()*.15,duration);
  }
  function stop() {
    for (const source of active) source.stop();
    active.clear();
  }
  return {
    quake() {
      brush(0,2.25,230,.42,.28);
      brush(.32,.17,1900,.055,.012);
      brush(.52,.12,1450,.037,.008);
    },
    step() {
      prepare();
      if (context.state!=='running' || context.currentTime-lastStep<.13) return;
      lastStep=context.currentTime;
      brush(0,.135,650,.15,.009);
      brush(.035,.085,1400,.045,.008);
    },
    stop,
    close() {
      stop();
      stage.removeEventListener('pointerdown',unlock);
      stage.removeEventListener('keydown',unlock);
      if (context) context.close().catch(()=>{});
    }
  };
}
