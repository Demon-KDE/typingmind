(() => {
  try {
    const MARK = '__tmBackGuard';
    if (window[MARK]) return;
    window[MARK] = true;

    if (!('CloseWatcher' in window)) return;
    if (!matchMedia('(display-mode: standalone)').matches) return;

    let cw = null;
    let cwActive = false;
    let armedForExit = false;
    let armTimer = null;
    let toastEl = null;

    function showToast(text) {
      if (toastEl) toastEl.remove();
      toastEl = document.createElement('div');
      toastEl.textContent = text;
      toastEl.style.cssText =
        'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);' +
        'z-index:2147483647;background:rgba(20,20,24,.92);color:#fff;' +
        'padding:10px 16px;border-radius:10px;font:14px/1.3 system-ui;' +
        'box-shadow:0 4px 16px rgba(0,0,0,.35);pointer-events:none;' +
        'white-space:nowrap;transition:opacity .2s';
      document.body.appendChild(toastEl);
      setTimeout(() => {
        if (toastEl) toastEl.style.opacity = '0';
      }, 1700);
      setTimeout(() => {
        if (toastEl) {
          toastEl.remove();
          toastEl = null;
        }
      }, 2000);
    }

    function armWatcher(fromGesture) {
      if (armedForExit) return;
      if (cw && cwActive) return;

      if (cw) {
        try { cw.destroy(); } catch {}
        cw = null;
      }

      try {
        const hasActivation = Boolean(fromGesture || navigator.userActivation?.isActive);
        const instance = new CloseWatcher();
        cw = instance;
        cwActive = hasActivation;

        instance.oncancel = (e) => {
          e.preventDefault();
          try { instance.destroy(); } catch {}
          if (cw === instance) {
            cw = null;
            cwActive = false;
          }

          armedForExit = true;
          showToast('Нажмите «Назад» ещё раз, чтобы выйти');

          clearTimeout(armTimer);
          armTimer = setTimeout(() => {
            armedForExit = false;
            armWatcher(false);
          }, 2000);
        };

        instance.onclose = () => {
          if (cw === instance) {
            cw = null;
            cwActive = false;
          }
        };
      } catch {
        cw = null;
        cwActive = false;
      }
    }

    armWatcher(false);
    const onGesture = () => armWatcher(true);
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  } catch (e) {
    console.warn('tm-back-guard error:', e);
  }
})();
