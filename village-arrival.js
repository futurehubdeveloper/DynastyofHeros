function playVillageArrival(after) {
  const my = /^(my|mm)$/.test(new URLSearchParams(location.search).get('lang') || '');
  const tr = (english, burmese) => my ? burmese : english;
  const arrival = document.getElementById('villageArrival');
  const roll = arrival.querySelector('.arrival-roll');
  const skip = document.getElementById('arrivalSkip');
  const paragraphs = [
    tr('After escaping the palace, Princess Pyin Sa and her newborn son moved from one hiding place to the next. A May Mya and little Mg Kan stayed with them until they reached a village deep in the hills. There, General Min Sithu and his family gave them a home.',
      'နန်းတော်က လွတ်လာပြီးနောက် မင်းသမီးပဉ္စနဲ့ မွေးကင်းစသားတော်လေးဟာ တစ်နေရာကနေ တစ်နေရာကို ပြောင်းရွှေ့ပုန်းအောင်းခဲ့ရတယ်။ အမေမြနဲ့ မောင်ကံလေးလည်း အတူလိုက်ပါလာကြတယ်။ နောက်ဆုံးမှာတော့ တောင်တွေကြားက ရွာလေးတစ်ရွာကို ရောက်လာကြပြီး စစ်သူကြီးဟောင်း မင်းစည်သူတို့ မိသားစုက သူတို့ကို လက်ခံစောင့်ရှောက်ထားခဲ့တယ်။'),
    tr('In time, the princess stopped waking at every footstep outside. She began to imagine her son growing up in that village.',
      'ရက်တွေကြာလာတော့ အိမ်အပြင်မှာ ခြေသံကြားတိုင်း မင်းသမီး လန့်နိုးမနေတော့ဘူး။ သားလေး ဒီရွာမှာ ကြီးပြင်းလာမယ့်ပုံကိုတောင် သူ မြင်ယောင်မိလာတယ်။'),
    tr('Then one day, on their way home from gathering firewood, the general and his sons spotted royal guards on the village road.',
      'ဒီလိုနဲ့ တစ်နေ့မှာတော့ စစ်သူကြီးဟောင်းနဲ့ သူ့သားနှစ်ယောက်ဟာ ထင်းခွေပြီး အိမ်အပြန် ရွာကိုလာတဲ့ လမ်းပေါ်မှာ နန်းစောင့်တပ်သားတွေကို လှမ်းမြင်လိုက်ကြတယ်။')
  ];
  document.getElementById('arrivalNarration').replaceChildren(...paragraphs.map(text => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    return paragraph;
  }));
  arrival.lang = my ? 'my' : 'en';
  document.getElementById('arrivalTitle').textContent = tr('Escape from the Village', 'ရွာမှ လွတ်မြောက်ရေး');
  skip.firstChild.textContent = tr('Skip to cutscene ', 'ဇာတ်ဝင်ခန်းသို့ ');
  arrival.showModal();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movement = still ? [{opacity: 1}, {opacity: 1}]
    : [{transform: 'translateY(0)'}, {transform: 'translateY(-100%)'}];
  const credits = roll.animate(movement, {duration: my ? 45000 : 36000, fill: 'forwards'});

  function syncVisibility() {
    if (document.hidden) credits.pause();
    else credits.play();
  }
  function enterScene() {
    if (!arrival.open) return;
    document.removeEventListener('visibilitychange', syncVisibility);
    credits.cancel();
    arrival.close();
    after();
  }
  function handleEscape(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    // A held key must not also dismiss the newly opened bridge scene.
    const held = new AbortController();
    const options = {capture: true, signal: held.signal};
    window.addEventListener('keydown', repeat => {
      if (repeat.key !== 'Escape') return;
      if (!repeat.repeat) { held.abort(); return; }
      repeat.preventDefault();
      repeat.stopPropagation();
    }, options);
    window.addEventListener('keyup', release => {
      if (release.key !== 'Escape') return;
      release.preventDefault();
      release.stopPropagation();
      held.abort();
    }, options);
    window.addEventListener('blur', () => held.abort(), {signal: held.signal});
    enterScene();
  }
  arrival.onkeydown = handleEscape;
  arrival.oncancel = event => { event.preventDefault(); enterScene(); };
  skip.onclick = enterScene;
  credits.onfinish = enterScene;
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();
}
