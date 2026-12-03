window.addEventListener('DOMContentLoaded',()=>{
  window.__bridgeQA={startedAt:performance.now(),status:'loading'};
  VillageOpening.play(()=>window.__bridgeQA.status='finished');
  const marker=document.querySelector('.opening-loading');
  const poll=()=>{if(marker?.hidden && window.__bridgeQA.status==='loading') {
    window.__bridgeQA.status='ready';
    window.__bridgeQA.readyAt=performance.now();
  } else if(window.__bridgeQA.status==='loading')requestAnimationFrame(poll);};
  poll();
});
