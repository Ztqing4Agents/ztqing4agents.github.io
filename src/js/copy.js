(() => {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy-button]');
    if (!button) return;
    const scope = button.closest('.project-card__install, .feature-quickstart');
    const feedback = document.getElementById(button.getAttribute('aria-describedby'));
    if (!scope || !feedback) return;
    const done = (ok) => {
      button.dataset.copyState = ok ? 'copied' : 'failed';
      feedback.dataset.copyKind = ok ? 'copied' : 'failed';
      feedback.textContent = button.dataset[ok ? 'copySuccess' : 'copyError'];
      feedback.hidden = !feedback.textContent;
    };
    try { navigator.clipboard.writeText(scope.querySelector('[data-copy-text]').textContent).then(() => done(true), () => done(false)); }
    catch { done(false); }
  });
})();
