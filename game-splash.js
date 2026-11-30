// Resolve before starting the scene clock so the first line is always visible.
window.playGameSplash = function () {
  const mobile = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!mobile || reducedMotion || new URLSearchParams(location.search).get('from') === 'palace') {
    return Promise.resolve();
  }
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'game-splash';
    dialog.setAttribute('aria-label', 'Dynasty of Heroes');
    const video = document.createElement('video');
    video.src = 'assets/game/doh-loading.mp4?v=hd-title';
    video.muted = true;
    video.playsInline = true;
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.textContent = /^(my|mm)$/.test(new URLSearchParams(location.search).get('lang')) ? 'ကျော်ရန်' : 'Skip';
    dialog.append(video, skip);
    document.body.append(dialog);
    const timeout = setTimeout(finish, 5500);
    function finish() {
      if (!dialog.isConnected) return;
      clearTimeout(timeout);
      video.pause();
      dialog.close();
      dialog.remove();
      resolve();
    }
    skip.onclick = finish;
    video.onended = video.onerror = finish;
    dialog.oncancel = event => { event.preventDefault(); finish(); };
    dialog.showModal();
    video.play().catch(finish);
  });
};
