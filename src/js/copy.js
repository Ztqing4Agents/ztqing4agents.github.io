(() => {
  const timers = new WeakMap();
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy-button]');
    if (!button) return;
    const scope = button.closest('.project-card__install, .feature-quickstart');
    const feedback = document.getElementById(button.getAttribute('aria-describedby'));
    if (!scope || !feedback) return;
    const previous = timers.get(button);
    if (previous !== undefined) clearTimeout(previous);
    const done = (ok) => {
      const active = timers.get(button);
      if (active !== undefined) clearTimeout(active);
      button.dataset.copyState = ok ? 'copied' : 'failed';
      feedback.dataset.copyKind = ok ? 'copied' : 'failed';
      feedback.textContent = button.dataset[ok ? 'copySuccess' : 'copyError'];
      feedback.hidden = !feedback.textContent;
      timers.set(button, setTimeout(() => {
        button.dataset.copyState = 'idle';
        feedback.hidden = true;
        timers.delete(button);
      }, 1600));
    };
    try { navigator.clipboard.writeText(scope.querySelector('[data-copy-text]').textContent).then(() => done(true), () => done(false)); }
    catch { done(false); }
  });
})();
