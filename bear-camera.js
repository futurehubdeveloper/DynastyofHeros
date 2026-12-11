(() => {
  const view = document.querySelector('.map-scroll');
  const board = document.querySelector('#battlefield');
  const out = document.querySelector('#zoom-out');
  const more = document.querySelector('#zoom-in');
  let zoom = 1;
  function zoomTo(value, x = view.clientWidth / 2, y = view.clientHeight / 2) {
    const next = Math.min(3, Math.max(1, value));
    const ratio = next / zoom;
    const left = (view.scrollLeft + x) * ratio - x;
    const top = (view.scrollTop + y) * ratio - y;
    zoom = next;
    board.style.setProperty('--map-width', zoom * 100 + '%');
    view.scrollTo(left, top);
    document.querySelector('#map-zoom').value = Math.round(zoom * 100) + '%';
    out.disabled = zoom === 1;
    more.disabled = zoom === 3;
  }
  more.onclick = () => zoomTo(zoom * 1.25);
  out.onclick = () => zoomTo(zoom / 1.25);
  document.querySelector('#fit-map').onclick = () => zoomTo(1);
  view.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = view.getBoundingClientRect();
    zoomTo(zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12), event.clientX - rect.left, event.clientY - rect.top);
  }, {passive:false});

  // Touch uses the browser's native scrolling and tap cancellation.
  let drag, suppressClick = false;
  view.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (zoom === 1 || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('#battle-talk')) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, left:view.scrollLeft, top:view.scrollTop};
  });
  window.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!suppressClick && Math.hypot(dx,dy) < 5) return;
    suppressClick = true;
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
    view.scrollTo(drag.left - dx, drag.top - dy);
  });
  function finish() { drag = null; view.classList.remove('dragging'); }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('blur', finish);
  view.addEventListener('dragstart', e => e.preventDefault());
  view.addEventListener('click', e => {
    if (suppressClick && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
    suppressClick = false;
  }, true);
  board.addEventListener('fighter-camera', event => {
    if (event.detail.start) zoomTo(1.8);
    if (zoom === 1 || drag) return;
    const frame = view.getBoundingClientRect();
    const tile = event.target.getBoundingClientRect();
    view.scrollTo({
      left: view.scrollLeft + tile.left + tile.width / 2 - frame.left - view.clientWidth / 2,
      top: view.scrollTop + tile.top - frame.top - view.clientHeight / 2,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  });
  zoomTo(1);
})();
