// Cue times are measured from the spoken phonemes in the bundled recordings.
// A group can contain two words where the narrator joins them in speech.
const PalaceNarration = (() => {
  const passages = [
    {times:[0.046,0.337,0.639,0.94,1.231,1.533,1.753,2.229,2.38,2.67,3.45,3.671,4.228,4.565,4.809,5.111,5.32,5.668,6.295,6.724,6.968,7.467,7.653,7.851,8.164],
     joined:[0,19]},
    {times:[0.058,0.395,0.662,0.848,1.173,1.474,2.173,2.371,2.545,2.8,3.172,3.404,3.729,4.054,4.46,4.646,4.983,5.471,5.633,5.738,6.179,6.762,6.936,7.388,7.714,8.015,8.375,8.561,8.863,9.084,9.362,9.548,9.861],
     joined:[10,29]}
  ];
  return function create(defaultPassage,button,{fallback,ended}) {
    const player=new Audio();
    let clip=null, enabled=true, held=false, active=false, raf=0, attempt=0, watchdog=0;
    let passage=defaultPassage, spans=[],cue,wholeText='';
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
      button.textContent=palaceText('Play narration');
      if(!held) fallback();
    }
    function renderWords() {
      if (!cue) { spans=[]; passage.textContent=wholeText; return; }
      passage.replaceChildren();
      const words=wholeText.split(/\s+/);
      spans=cue.times.map((_,i)=>{
        const span=document.createElement('span');
        span.textContent=cue.phrases ? cue.phrases[i] : words.splice(0,cue.joined.includes(i)?2:1).join(' ')+' ';
        span.setAttribute('aria-hidden','true');
        span.style.visibility='hidden'; passage.append(span);return span;
      });
    }
    function play() {
      if(!clip || held || !enabled) return;
      const track=clip, token=++attempt;
      active=true;button.textContent=palaceText('Mute narration');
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
      if(active) { enabled=false;if(palaceLocale) palaceLocale.voiceEnabled=false;textOnly();return; }
      enabled=true;if(palaceLocale) palaceLocale.voiceEnabled=true;clip.currentTime=0;renderWords();active=true;button.textContent=palaceText('Mute narration');
      if(held) update(); else play();
    });
    return {
      get active(){return active;},
      start(index,text,onHold,target=defaultPassage) {
        stop();
        const recording=palaceLocale?.recording(text);
        passage=target;
        wholeText=palaceText(text);
        cue=recording ? (recording.phrases ? recording : null) : passages[index];
        held=onHold;
        if(palaceLocale) enabled=palaceLocale.voiceEnabled;
        passage.setAttribute('aria-label',wholeText);
        button.hidden=false;clip=player;clip.preload='auto';
        clip.src=recording ? 'assets/game/palace-opening/my/'+recording.clip+'.mp3'
          : 'assets/game/palace-opening/prologue-'+(index+1)+'.mp3?v=little-kyan';
        clip.load();
        const thisClip=clip;
        clip.onended=()=>{if(clip===thisClip && clip.ended && active && !held){clearWork();active=false;button.textContent=palaceText('Play narration');ended();}};
        clip.onerror=()=>{if(clip===thisClip && clip.error)textOnly();};
        clip.onwaiting=()=>{if(active && !held){clearTimeout(watchdog);watchdog=setTimeout(()=>{if(clip===thisClip)textOnly();},5000);}};
        clip.onplaying=()=>{clearTimeout(watchdog);};
        if(!enabled){textOnly();return;}
        renderWords(); active=true;button.textContent=palaceText('Mute narration');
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
