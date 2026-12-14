(() => {
  try {
    const MARK = '__tmCwDiag';
    if (window[MARK]) return;
    window[MARK] = true;

    const btn = document.createElement('button');
    btn.textContent = 'ТЕСТ Назад';
    btn.style.cssText =
      'position:fixed;right:12px;bottom:12px;z-index:2147483647;padding:10px 14px;' +
      'border-radius:10px;border:0;background:#e5484d;color:#fff;font:13px system-ui';
    document.body.appendChild(btn);

    const log = (t) => {
      const el = document.createElement('div');
      el.textContent = t;
      el.style.cssText =
        'position:fixed;left:12px;right:12px;bottom:64px;z-index:2147483647;' +
        'background:rgba(0,0,0,.92);color:#fff;padding:10px;border-radius:10px;' +
        'font:13px/1.4 system-ui;pointer-events:none';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 4000);
    };

    const cwSupport = 'CloseWatcher' in window;
    const standalone = matchMedia('(display-mode: standalone)').matches;
    log(`CloseWatcher: ${cwSupport} | standalone: ${standalone} | history: ${history.length}`);

    btn.onclick = () => {
      if (!cwSupport) return log('CloseWatcher не поддерживается в этой версии Brave');
      try {
        const cw = new CloseWatcher();
        cw.oncancel = (e) => {
          e.preventDefault();
          log('УСПЕХ: кнопка Назад перехвачена!');
          cw.destroy();
          btn.onclick();
        };
        cw.onclose = () => log('close: выход не предотвращён');
        log('Watcher активен. Нажмите системную кнопку/жест Назад.');
      } catch (err) {
        log('Ошибка: ' + err.message);
      }
    };
  } catch (e) {
    console.warn('tm-back-test error', e);
  }
})();
