// Cue times are measured from the spoken phonemes in the bundled recordings.
// A group can contain two words where the narrator joins them in speech.
const PalaceNarration = (() => {
  const passages = [
    {times:[.046,.383,.720,1.428,1.637,2.183,2.357,2.694,3.427,3.671,4.217,4.565,4.832,5.076,5.285,5.621,6.214,6.666,6.945,7.433,7.618,7.804,8.129],
     joined:[0,17]},
    {times:[.058,.395,.662,.848,1.173,1.509,2.197,2.382,2.556,2.835,3.218,3.497,3.810,4.170,4.588,4.762,5.122,5.598,5.761,5.842,6.306,6.889,7.063,7.470,8.213,8.387,8.677,8.898,9.188,9.374,9.699],
     joined:[10,27]}
  ];
  return function create(passage,button,{fallback,ended}) {
    const player=new Audio();
    let clip=null, enabled=true, held=false, active=false, raf=0, attempt=0, watchdog=0;
    let spans=[],cue,wholeText='';
    function clearWork() {
      cancelAnimationFrame(raf); clearTimeout(watchdog); raf=0; watchdog=0;
    }
    function update() {
      if(!clip || !active) return;
      const t=clip.currentTime;
      spans.forEach((span,i)=>{ span.style.visibility=cue.times[i]<=t?'visible':'hidden'; });
      if(!held && !clip.paused && !clip.ended) raf=requestAnimationFrame(update);
    }
    function textOnly() {
      ++attempt;clearWork();active=false;
      if(clip) clip.pause();
      passage.textContent=wholeText;
      button.textContent='Play narration';
      if(!held) fallback();
    }
    function renderWords() {
      passage.replaceChildren();
      const words=wholeText.split(/\s+/);
      spans=cue.times.map((_,i)=>{
        const span=document.createElement('span');
        span.textContent=words.splice(0,cue.joined.includes(i)?2:1).join(' ')+' ';
        span.setAttribute('aria-hidden','true');
        span.style.visibility='hidden'; passage.append(span);return span;
      });
    }
    function play() {
      if(!clip || held || !enabled) return;
      const track=clip, token=++attempt;
      active=true;button.textContent='Mute narration';
      const fail=()=>{ if(clip===track && token===attempt) textOnly(); };
      // A missing or unplayable file must never trap someone on the prologue.
      watchdog=setTimeout(fail,4000);
      track.play().then(()=>{
        if(track!==clip || token!==attempt) return;
        clearWork();update();
      },fail);
    }
    function stop() {
      ++attempt;clearWork();active=false;button.hidden=true;
      if(clip){clip.onended=null;clip.onerror=null;clip.onwaiting=null;clip.onplaying=null;clip.pause();clip=null;}
    }
    button.addEventListener('click',()=>{
      if(!clip) return;
      if(active) { enabled=false;textOnly();return; }
      enabled=true;clip.currentTime=0;renderWords();active=true;button.textContent='Mute narration';
      if(held) update(); else play();
    });
    return {
      get active(){return active;},
      start(index,text,onHold) {
        stop();wholeText=text;cue=passages[index];held=onHold;
        passage.setAttribute('aria-label',text);
        button.hidden=false;clip=player;clip.preload='auto';
        clip.src='assets/game/palace-opening/prologue-'+(index+1)+'.mp3';
        clip.load();
        const thisClip=clip;
        clip.onended=()=>{if(clip===thisClip && clip.ended && active && !held){clearWork();ended();}};
        clip.onerror=()=>{if(clip===thisClip && clip.error)textOnly();};
        clip.onwaiting=()=>{if(active && !held){clearTimeout(watchdog);watchdog=setTimeout(()=>{if(clip===thisClip)textOnly();},5000);}};
        clip.onplaying=()=>{clearTimeout(watchdog);};
        if(!enabled){textOnly();return;}
        renderWords(); active=true;button.textContent='Mute narration';
        if(!held)play();
      },
      hold(value) {
        held=value;
        if(!active || !clip) return;
        ++attempt;clearWork();
        if(held)clip.pause();
        else if(clip.ended)ended();
        else play();
      }, stop
    };
  };
})();
