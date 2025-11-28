const DEFAULT_ICONS = {
  info: `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15"/>
        <path d="M11 10h2v7h-2zM11 7h2v2h-2z" fill="currentColor"/>
      </svg>`,
  success: `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15"/>
        <path d="M9.5 12.5l2 2 4-4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
  warn: `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M12 3l10 18H2L12 3z" fill="currentColor" opacity="0.15"/>
        <path d="M12 9v5m0 3v.01" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
      </svg>`,
  error: `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15"/>
        <path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
      </svg>`
};

function ensureStack() {
  let stack = document.getElementById('toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toast-stack';
    stack.setAttribute('aria-live', 'polite');
    stack.setAttribute('aria-atomic', 'false');
    document.body.appendChild(stack);
  }
  return stack;
}

function makeToast(message, { type = 'info', duration = 3000, icon = null } = {}) {
  const stack = ensureStack();

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'status');
  toast.tabIndex = 0;

  const iconWrap = document.createElement('span');
  iconWrap.className = 'toast__icon';
  iconWrap.innerHTML = icon ?? DEFAULT_ICONS[type] ?? DEFAULT_ICONS.info;

  const body = document.createElement('div');
  body.className = 'toast__body';
  body.textContent = message;

  let progressEl = null;
  if (duration > 0) {
    progressEl = document.createElement('div');
    progressEl.className = 'toast__progress';
    progressEl.style.setProperty('--toast-dur', `${duration}ms`);
  }

  toast.appendChild(iconWrap);
  toast.appendChild(body);
  if (progressEl) toast.appendChild(progressEl);

  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));

  const kill = () => {
    toast.classList.remove('is-visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  };

  let hideTimer;
  if (duration > 0) hideTimer = setTimeout(kill, duration);

  toast.addEventListener('click', () => { clearTimeout(hideTimer); kill(); });
  toast.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { clearTimeout(hideTimer); kill(); }
  });

  return kill; 
}

export const notify = {
  show: (msg, opts) => makeToast(msg, opts),
  info: (msg, opts = {}) => makeToast(msg, { type: 'info', ...opts }),
  success: (msg, opts = {}) => makeToast(msg, { type: 'success', ...opts }),
  warn: (msg, opts = {}) => makeToast(msg, { type: 'warn', ...opts }),
  error: (msg, opts = {}) => makeToast(msg, { type: 'error', ...opts }),
};
