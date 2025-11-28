const STORAGE_STATE = 'acessidoc_a11y_state';
const STORAGE_OPEN = 'acessidoc_a11y_open';

const DEFAULT_STATE = {
  fontScale: 1.00,   // zoom global (1.00 = 100%)
  lineScale: 1.00,   // espaçamento de linhas (1.00 = normal)
  theme: 'claro',    // 'claro' | 'escuro'
  srWeb: false,      // Leitor de Tela (Web) ativado?
  letterSpace: '1x', // '1x' | '1.25x' | '1.50x' | '2x'
};

const LETTER_SPACE_MAP = {
  '1x': 'normal',
  '1.25x': '0.02em',
  '1.50x': '0.05em',
  '2x': '0.10em'
};

const isApple = (() => {
  const p = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  return /mac|iphone|ipad|ipod/.test(p);
})();
const ctrlCmdLabel = () => (isApple ? '⌘' : 'Ctrl');

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_STATE);
    if (!raw) return { ...DEFAULT_STATE };
    const merged = { ...DEFAULT_STATE, ...JSON.parse(raw) };
    if (!('letterSpace' in merged)) merged.letterSpace = DEFAULT_STATE.letterSpace;
    return merged;
  } catch { return { ...DEFAULT_STATE }; }
}
function saveState(st) { localStorage.setItem(STORAGE_STATE, JSON.stringify(st)); }
function isDefault(st) {
  const d = DEFAULT_STATE;
  return (
    Math.abs(st.fontScale - d.fontScale) < 0.0001 &&
    Math.abs(st.lineScale - d.lineScale) < 0.0001 &&
    st.theme === d.theme &&
    st.srWeb === d.srWeb &&
    st.letterSpace === d.letterSpace
  );
}

function applyFontScale(scale) {
  document.documentElement.style.fontSize = `${Math.round(scale * 100)}%`;
}
function applyLineScale(scale) {
  document.documentElement.style.setProperty('--a11y-line-scale', String(scale));
  document.documentElement.classList.toggle('a11y-line-custom', Math.abs(scale - 1) > 0.001);
}
function applyLetterSpace(label) {
  const val = LETTER_SPACE_MAP[label] ?? 'normal';
  document.documentElement.style.setProperty('--a11y-letter-spacing', val);
  document.documentElement.classList.toggle('a11y-letter-custom', label !== '1x');
}
function applyTheme(theme) {
  const html = document.documentElement;
  html.classList.toggle('a11y-theme-dark', theme === 'escuro');
  html.classList.toggle('a11y-theme-light', theme === 'claro');
  html.style.colorScheme = (theme === 'escuro') ? 'dark' : 'light';
}

let srObserver = null;
let srToastObserver = null;
let srAnexoObserver = null;
let srEnabled = false;

function ensureLiveRegion() {
  let live = document.getElementById('sr-live');
  if (!live) {
    live = document.createElement('div');
    live.id = 'sr-live';
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    document.body.appendChild(live);
  }
  return live;
}

function speak(text) {
  if (!srEnabled) return;
  if (!window.speechSynthesis || !text) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'pt-BR';
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch { }
}

function attachAnexoControlsHandlers() {
  const box = document.getElementById('info-anexo');
  if (!box) return;

  const btn = box.querySelector('.botao-remover');
  if (!btn || btn.dataset.srBound === '1') return;

  const nome = box.querySelector('.nome-arquivo')?.textContent?.trim();
  if (nome) btn.setAttribute('aria-label', `Remover anexo ${nome}`);
  else btn.setAttribute('aria-label', 'Remover anexo');

  btn.addEventListener('focus', () => {
    const rotulo = btn.getAttribute('aria-label') || 'Remover anexo';
    speak(`${rotulo}. Pressione Enter para remover.`);
  });
  btn.addEventListener('click', () => {
    speak('Anexo removido.');
  });

  btn.dataset.srBound = '1';
}

function startObservingStatus() {
  const ids = ['status-conversao', 'status-voz'];
  const targets = ids.map(id => document.getElementById(id)).filter(Boolean);
  if (!targets.length) return;
  srObserver = new MutationObserver(() => {
    const text = targets.map(t => t.textContent.trim()).filter(Boolean).join('. ');
    if (text) speak(text);
  });
  targets.forEach(t => srObserver.observe(t, { childList: true, subtree: true, characterData: true }));
}
function startObservingToasts() {
  const cont = document.getElementById('toast-container');
  if (!cont) return;
  srToastObserver = new MutationObserver((mutList) => {
    mutList.forEach(m => {
      m.addedNodes.forEach(node => {
        if (!(node instanceof HTMLElement)) return;
        const text = node.textContent?.trim();
        if (text) speak(text);
      });
    });
  });
  srToastObserver.observe(cont, { childList: true, subtree: false });
}
function startObservingAnexo() {
  const box = document.getElementById('info-anexo');
  if (!box) return;

  const speakSnapshot = () => {
    const nome = box.querySelector('.nome-arquivo')?.textContent?.trim();
    const tam = box.querySelector('.tamanho-arquivo')?.textContent?.trim();
    if (nome) speak(`Anexo: ${nome}${tam ? ', tamanho ' + tam : ''}.`);
    else {
      const vazio = box.querySelector('h4')?.textContent?.trim() || 'Nenhum arquivo selecionado';
      speak(`Anexo: ${vazio}.`);
    }
  };

  srAnexoObserver = new MutationObserver(() => {
    speakSnapshot();
    attachAnexoControlsHandlers();
  });
  srAnexoObserver.observe(box, { childList: true, subtree: true, characterData: true });

  box.addEventListener('focus', speakSnapshot, { once: false });

  const fileInput = document.getElementById('entrada-arquivo');
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (f) {
        const size = f.size;
        const human = size < 1024 ? `${size} bytes`
          : size < 1024 * 1024 ? `${(size / 1024).toFixed(0)} KB`
            : `${(size / 1024 / 1024).toFixed(1)} MB`;
        speak(`Arquivo selecionado: ${f.name}, ${human}.`);
      } else {
        speak('Nenhum arquivo selecionado.');
      }
      setTimeout(attachAnexoControlsHandlers, 0);
    });
  }

  attachAnexoControlsHandlers();
}

function configurarToggleTemaNoLeitor() {
  const trocarTema = document.getElementById('trocarTema');
  if (!trocarTema) return;

  trocarTema.addEventListener('focus', () => {
    const isDark = document.body.classList.contains('a11y-theme-dark');
    const estado = isDark ? 'escuro ativado' : 'claro ativado';
    speak(`Toggle de tema. Tema ${estado}. Pressione Enter ou Espaço para alternar.`);
  });

  trocarTema.addEventListener('click', () => {
    setTimeout(() => {
      const isDark = document.body.classList.contains('a11y-theme-dark');
      const novoEstado = isDark ? 'escuro' : 'claro';
      speak(`Tema ${novoEstado} ativado.`);
    }, 100);
  });

  trocarTema.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      trocarTema.click();
    }
  });
}

function initShortcutsA11y() {
  const root = document.getElementById('ac-content');
  if (!root) return;

  (function normalizeFalarShortcut() {
    const card = root.querySelector('[data-shortcut="falar"]');
    if (!card) return;

    const kbdGroup = card.querySelector('.acc-item__kbd');
    const asParts = (labels) => labels.map(t => {
      const span = document.createElement('span');
      span.className = 'acc-kbd';
      span.textContent = t;
      return span;
    });

    const combo = [ctrlCmdLabel(), 'Alt', 'V'];
    if (kbdGroup) {
      kbdGroup.innerHTML = '';
      asParts(combo).forEach((el, i) => {
        if (i) kbdGroup.append(' + ');
        kbdGroup.appendChild(el);
      });
    }
  })();

  const accs = Array.from(root.querySelectorAll('.acc-card'));
  accs.forEach((det, i) => {
    const summary = det.querySelector('.acc-card__summary');
    const titleEl = det.querySelector('.acc-card__title');
    const title = titleEl?.textContent?.trim() || `Seção ${i + 1}`;
    if (!summary) return;

    summary.setAttribute('role', 'button');
    summary.setAttribute('aria-expanded', det.open ? 'true' : 'false');

    const body = det.querySelector('.acc-card__body');
    if (body) {
      if (!det.id) det.id = `acc-${i + 1}`;
      if (!body.id) body.id = `${det.id}-body`;
      summary.setAttribute('aria-controls', body.id);
    }

    summary.addEventListener('focus', () => {
      const st = summary.getAttribute('aria-expanded') === 'true' ? 'aberto' : 'fechado';
      speak(`${title}. ${st}. Pressione Enter para ${st === 'aberto' ? 'fechar' : 'abrir'}.`);
    });

    det.addEventListener('toggle', () => {
      const expanded = det.open;
      summary.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      speak(`${title} ${expanded ? 'aberto' : 'fechado'}.`);
    });
  });

  const bodyEls = Array.from(root.querySelectorAll('.acc-card__body'));
  const buildAnnouncement = (card) => {
    const acao = card.querySelector('.acc-item__acao')?.textContent?.trim();

    const comboGroups = Array.from(card.querySelectorAll('.acc-item__kbd')).map(group => {
      const keys = Array.from(group.querySelectorAll('.acc-kbd'))
        .map(k => k.textContent.trim().replace(/\s+/g, ' '))
        .map(t => t.replaceAll('Ctrl/⌘', ctrlCmdLabel()));
      return keys.join(' + ');
    }).filter(Boolean);

    let voicePhrases = Array.from(card.querySelectorAll('.acc-item__ex .acc-kbd'))
      .map(el => el.textContent.trim())
      .filter(Boolean);

    if (!voicePhrases.length) {
      const raw = card.querySelector('.acc-item__ex')?.textContent || '';
      voicePhrases = raw
        .replace(/^\s*Exemplos:\s*/i, '')
        .split(/;|\/|,\s| \| /g)
        .map(s => s.trim())
        .filter(Boolean);
    }

    const parts = [];
    if (acao) parts.push(acao);
    if (comboGroups.length) parts.push(`Teclas: ${comboGroups.join(' ou ')}`);
    if (voicePhrases.length) parts.push(`Exemplos de voz: ${voicePhrases.slice(0, 6).join(', ')}`);
    return parts.join('. ');
  };

  const announceCard = (card) => {
    const msg = buildAnnouncement(card);
    if (!msg) return;
    const last = card.dataset._srLastMsg || '';
    if (last !== msg) {
      card.dataset._srLastMsg = msg;
      speak(msg);
    }
  };

  bodyEls.forEach(body => {
    body.addEventListener('focusin', (e) => {
      const card = e.target.closest('.acc-item');
      if (card) announceCard(card);
    });
  });

  const items = Array.from(root.querySelectorAll('.acc-item'));
  items.forEach((card) => {
    if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
    card.addEventListener('focus', () => announceCard(card));
    card.addEventListener('click', () => {
      const acao = card.querySelector('.acc-item__acao')?.textContent?.trim();
      speak(acao || 'Item selecionado.');
    });
  });
}

function closeDefaultAccordions() {
  document.querySelectorAll('.acc-card[open]').forEach(d => d.removeAttribute('open'));
}

function stopObserving() {
  if (srObserver) { srObserver.disconnect(); srObserver = null; }
  if (srToastObserver) { srToastObserver.disconnect(); srToastObserver = null; }
  if (srAnexoObserver) { srAnexoObserver.disconnect(); srAnexoObserver = null; }
}

function startWebSR() {
  if (srEnabled) return;
  srEnabled = true;
  ensureLiveRegion();

  startObservingStatus();
  startObservingToasts();
  startObservingAnexo();
  configurarToggleTemaNoLeitor();

  const customMsgs = [
    ['#entrada-arquivo', 'Caixa de upload. Clique para selecionar ou arraste e solte. Aceita PDF, DOCX e TXT.'],
    ['.caixa-upload', 'Caixa de upload. Clique para selecionar ou arraste e solte.'],
    ['#trocarTema', 'Toggle de tema. Pressione Enter ou Espaço para alternar entre tema claro e escuro.']
  ];

  const focusables = [
    '#marca-link', '.marca a',
    '#entrada-arquivo', '.caixa-upload',
    '#trocarTema',
    '.botao-converter', '#btn-falar',
    '#botao-ouvir', '#botao-repetir', '#volume', '#link-download'
  ];

  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  focusables.forEach(sel => {
    const el = document.querySelector(sel);
    if (!el) return;

    el.addEventListener('focus', () => {
      const custom = customMsgs.find(([s]) => el.matches(s))?.[1];

      if (el.id === 'marca-link' || el.closest?.('.marca')) {
        speak('Logo AcessiDoc. Link para a página inicial.');
      } else if (el.id === 'trocarTema') {
        const isDark = document.body.classList.contains('a11y-theme-dark');
        const estado = isDark ? 'escuro ativado' : 'claro ativado';
        speak(`Toggle de tema. Tema ${estado}. Pressione Enter ou Espaço para alternar.`);
      } else if (custom) {
        speak(custom);
      } else {
        const fallback = el.textContent?.trim() || 'controle';
        const name = el.getAttribute('aria-label') || fallback;
        speak(`Foco em ${name}`);
      }
    }, { once: false });

    if (el.matches('#entrada-arquivo, .caixa-upload')) {
      const sayHover = debounce(() => {
        const custom = customMsgs.find(([s]) => el.matches(s))?.[1];
        if (custom) speak(custom);
      }, 250);
      el.addEventListener('mouseenter', sayHover);
    }
  });

  const radios = Array.from(document.querySelectorAll('.voz-genero-opcoes input[type="radio"]'));
  const labels = Array.from(document.querySelectorAll('.voz-genero-rotulo'));

  radios.forEach(r => {
    r.addEventListener('focus', () => {
      const lbl = document.querySelector(`label[for="${r.id}"]`)?.textContent?.trim();
      if (lbl) speak(`Voz ${lbl}. ${r.checked ? 'Selecionada.' : 'Pressione as setas para alterar.'}`);
    });
    r.addEventListener('change', () => {
      const lbl = document.querySelector(`label[for="${r.id}"]`)?.textContent?.trim();
      if (lbl) speak(`Voz ${lbl} selecionada.`);
    });
    r.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        setTimeout(() => {
          const sel = document.querySelector('.voz-genero-opcoes input[type="radio"]:checked');
          if (sel) {
            const l = document.querySelector(`label[for="${sel.id}"]`)?.textContent?.trim();
            if (l) speak(`Voz ${l} selecionada.`);
          }
        }, 0);
      }
    });
  });
  labels.forEach(lb => {
    if (!lb.hasAttribute('tabindex')) lb.setAttribute('tabindex', '0');
    lb.addEventListener('focus', () => {
      const txt = lb.textContent?.trim();
      if (txt) speak(`Voz ${txt}. Pressione Enter para selecionar.`);
    });
    lb.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        const id = lb.getAttribute('for');
        const input = id && document.getElementById(id);
        if (input) {
          input.click();
          input.focus();
        }
      }
    });
  });

  const acPanel = document.querySelector('.ac-panel');
  const acContent = document.getElementById('ac-content');

  if (acPanel && acContent) {
    acContent.addEventListener('focusin', (e) => {
      const ddBtn = e.target.closest('.ac-dd');
      if (ddBtn) {
        const title = ddBtn.querySelector('span:first-child')?.textContent?.trim() || 'Menu';
        const badge = ddBtn.querySelector('.ac-badge')?.textContent?.trim();
        const resumo = badge ? `, atual: ${badge}` : '';
        speak(`${title}${resumo}. Pressione Enter para abrir, use as setas para navegar, Enter para selecionar.`);
        return;
      }
      const opt = e.target.closest('.ac-menu__item');
      if (opt) {
        const txt = opt.textContent?.trim();
        if (txt) speak(`${txt}. Pressione Enter para selecionar, ou Escape para fechar.`);
      }
    });

    acContent.addEventListener('click', (e) => {
      const ddBtn = e.target.closest('.ac-dd');
      if (!ddBtn) return;
      const wrap = ddBtn.closest('.ac-ddwrap');
      const isOpen = wrap?.classList.contains('is-open');
      if (isOpen) {
        const title = ddBtn.querySelector('span:first-child')?.textContent?.trim() || 'Menu';
        speak(`${title} aberto. Use seta para cima e para baixo para navegar, Enter para selecionar, Escape para fechar.`);
      }
    });

    acContent.addEventListener('click', (e) => {
      const opt = e.target.closest('.ac-menu__item');
      if (!opt) return;
      const txt = opt.textContent?.trim();
      if (!txt) return;

      const wrap = opt.closest('.ac-ddwrap');
      const title = wrap?.querySelector('.ac-dd span:first-child')?.textContent?.trim();

      setTimeout(() => {
        const badge = wrap?.querySelector('.ac-badge')?.textContent?.trim();
        if (title) {
          const complemento = badge ? `, agora: ${badge}` : '';
          speak(`${title} ajustado para ${txt}${complemento}.`);
        } else {
          speak(`${txt} selecionado.`);
        }
      }, 60);
    });
  }

  const resetBtnSR = document.querySelector('.ac-reset');
  if (resetBtnSR) {
    resetBtnSR.addEventListener('focus', () => {
      const off = resetBtnSR.disabled;
      speak(`Botão Restaurar Padrões. ${off ? 'Indisponível' : 'Disponível'}. Pressione Enter para restaurar as configurações.`);
    });

    const moReset = new MutationObserver((muts) => {
      if (muts.some(m => m.attributeName === 'disabled')) {
        const off = resetBtnSR.disabled;
        resetBtnSR.setAttribute('aria-disabled', off ? 'true' : 'false');
      }
    });
    moReset.observe(resetBtnSR, { attributes: true, attributeFilter: ['disabled'] });
    resetBtnSR.setAttribute('aria-disabled', resetBtnSR.disabled ? 'true' : 'false');
  }

  initShortcutsA11y();

  speak(`Leitor de Tela Web ativado. Atalhos do teclado usam ${ctrlCmdLabel()} mais Alt. 
  Exemplos: ${ctrlCmdLabel()} + Alt + A para abrir o menu, e ${ctrlCmdLabel()} + Alt + V para falar.`);
}

function stopWebSR() {
  srEnabled = false;
  try { speechSynthesis?.cancel(); } catch { }
  stopObserving();
}

/* 🔊 NOVO: expor controle global do leitor de tela para atalhos.js */
window.srInit = function () {
  const st = readState();   // lê estado atual salvo
  st.srWeb = true;          // marca leitor como ligado
  saveState(st);            // salva no localStorage
  applyAll(st);             // reaplica e chama startWebSR()
};

window.srStop = function () {
  const st = readState();
  st.srWeb = false;         // marca leitor como desligado
  saveState(st);
  applyAll(st);             // reaplica e chama stopWebSR()
};

function applyAll(st) {
  applyFontScale(st.fontScale);
  applyLineScale(st.lineScale);
  applyLetterSpace(st.letterSpace);
  applyTheme(st.theme);

  if (st.srWeb) startWebSR(); else stopWebSR();
}

function closeAllDropdowns() {
  document.querySelectorAll('.ac-ddwrap.is-open').forEach(w => {
    w.classList.remove('is-open');
    w.querySelector('.ac-dd')?.setAttribute('aria-expanded', 'false');
  });
}
function toggleDropdown(wrapper) {
  const isOpen = wrapper.classList.contains('is-open');
  closeAllDropdowns();
  wrapper.classList.toggle('is-open', !isOpen);
  const btn = wrapper.querySelector('.ac-dd');
  btn && btn.setAttribute('aria-expanded', String(!isOpen));
  if (!isOpen) wrapper.querySelector('.ac-menu__item')?.focus();
  else btn?.focus();
}

function cacheStaticLabels(root) {
  root.querySelectorAll('.ac-dd').forEach(btn => {
    const span = btn.querySelector('span:first-child');
    if (span && !btn.dataset.label) {
      btn.dataset.label = span.textContent.trim();
    }
  });
}
function restoreStaticLabel(wrapper) {
  const btn = wrapper.querySelector('.ac-dd');
  const span = btn?.querySelector('span:first-child');
  if (btn && span) {
    const staticText = btn.dataset.label || span.textContent;
    span.textContent = staticText;
  }
}
function ensureBadge(wrapper) {
  const btn = wrapper.querySelector('.ac-dd');
  if (!btn) return null;
  let badge = btn.querySelector('.ac-badge');
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'ac-badge';
    const caret = btn.querySelector('.ac-caret');
    btn.insertBefore(badge, caret || null);
  }
  return badge;
}
function updateBadge(wrapper, text) {
  const badge = ensureBadge(wrapper);
  if (!badge) return;
  if (!text) {
    badge.textContent = '';
    badge.setAttribute('hidden', 'hidden');
    badge.classList.add('is-muted');
  } else {
    badge.textContent = text;
    badge.removeAttribute('hidden');
    const muted = ['Padrão', 'Média', 'Claro', 'Desativado', 'Desativada', 'Ativo', 'Ativa', '1x'].includes(text);
    badge.classList.toggle('is-muted', muted);
  }
}

function parseX(text) {
  const m = String(text).toLowerCase().match(/([\d.,]+)x/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}
function normaliza(txt) { return String(txt).trim().toLowerCase(); }

function handleFonteOption(st, label) { const v = parseX(label); if (v) st.fontScale = v; }
function handleEspacamentoLinhasOption(st, label) { const v = parseX(label); if (v) st.lineScale = v; }
function handleEspacamentoLetrasOption(st, label) {
  const key = (label || '').trim();
  if (LETTER_SPACE_MAP[key]) st.letterSpace = key;
}
function handleLeitorTelaOption(st, label) {
  const opt = normaliza(label);
  if (opt === 'ativar') {
    st.srWeb = true;
  } else {
    st.srWeb = false;
    speak('Leitor de Tela Web desativado.');
  }
}
function handleTemaOption(st, label) {
  const t = normaliza(label);
  if (t.includes('escuro')) st.theme = 'escuro';
  else st.theme = 'claro';
}

function labelFromStateFor(wrap, st) {
  const title = (wrap.querySelector('.ac-dd span:first-child')?.textContent || '').toLowerCase();

  if (title.includes('tamanho')) {
    let n = st.fontScale;
    const s = (Math.round(n * 100) % 100 === 0) ? `${n.toFixed(0)}x` : `${n.toFixed(2)}x`;
    return s.replace('.00', '');
  }

  if (title.includes('entre linhas')) {
    let n = st.lineScale;
    const s = (Math.round(n * 100) % 100 === 0) ? `${n.toFixed(0)}x` : `${n.toFixed(2)}x`;
    return s.replace('.00', '');
  }

  if (title.includes('entre letras')) {
    return st.letterSpace || '1x';
  }

  if (title.includes('leitor de tela')) return st.srWeb ? 'Ativo' : 'Desativado';

  if (title.includes('cores da página')) {
    if (st.theme === 'escuro') return 'Escuro';
    return 'Claro';
  }
  return '';
}
function syncBadgesFromState(st) {
  document.querySelectorAll('.ac-ddwrap').forEach(wrap => {
    restoreStaticLabel(wrap);
    updateBadge(wrap, labelFromStateFor(wrap, st));
  });
}

let _getState = () => DEFAULT_STATE;

function findWrapByTitleFrag(frag) {
  const f = frag.toLowerCase();
  return Array.from(document.querySelectorAll('.ac-ddwrap')).find(w =>
  ((w.querySelector('.ac-dd span:first-child')?.textContent || '')
    .trim().toLowerCase().includes(f))
  );
}
function ensureRowForWrap(wrap) {
  const dd = wrap.querySelector('.ac-dd');
  if (!dd) return null;
  let row = wrap.querySelector('.ac-ddrow');
  if (!row) {
    row = document.createElement('div');
    row.className = 'ac-ddrow';
    wrap.insertBefore(row, dd);
    row.appendChild(dd);
  }
  return row;
}
function ensureInlineResetFor(wrap, ariaLabel, onReset, isDefault, msg) {
  if (!wrap) return null;

  let btn = wrap.querySelector('.ac-inline-reset');
  if (!btn) {
    const row = ensureRowForWrap(wrap); if (!row) return null;

    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ac-inline-reset';
    btn.setAttribute('aria-label', ariaLabel);
    btn.title = ariaLabel;
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 5V1l-4 4 4 4V5a7 7 0 1 1-7 7H3a9 9 0 1 0 9-9z"></path>
      </svg>
    `;
    row.appendChild(btn);

    btn.addEventListener('focus', () => speak(`${ariaLabel}. Pressione Enter para restaurar.`));
    btn.addEventListener('click', () => {
      const S = _getState();
      onReset(S);
      applyAll(S);
      saveState(S);
      updateBadge(wrap, labelFromStateFor(wrap, S));
      syncAllInlineResetVisibility(S);
      const texto = typeof msg === 'function' ? msg(S) : msg;
      if (texto) speak(texto);
      wrap.querySelector('.ac-dd')?.focus();
    });
  }

  // guarda o predicado para sincronizar
  btn._isDefault = isDefault;
  return btn;
}
function syncAllInlineResetVisibility(st) {
  document.querySelectorAll('.ac-inline-reset').forEach(btn => {
    const ok = typeof btn._isDefault === 'function' ? btn._isDefault(st) : true;
    btn.disabled = ok;
    btn.setAttribute('aria-disabled', ok ? 'true' : 'false');
    btn.classList.toggle('is-hidden', ok);
  });
}
function setupInlineResetForAll(st) {
  ensureInlineResetFor(
    findWrapByTitleFrag('tamanho'),
    'Restaurar tamanho para 1x',
    (S) => { S.fontScale = 1.0; },
    (S) => Math.abs((S.fontScale ?? 1) - 1) < 0.001,
    'Tamanho restaurado para 1x.'
  );
  ensureInlineResetFor(
    findWrapByTitleFrag('entre linhas'),
    'Restaurar espaçamento entre linhas para 1x',
    (S) => { S.lineScale = 1.0; },
    (S) => Math.abs((S.lineScale ?? 1) - 1) < 0.001,
    'Espaçamento entre linhas restaurado para 1x.'
  );
  ensureInlineResetFor(
    findWrapByTitleFrag('entre letras'),
    'Restaurar espaçamento entre letras para 1x',
    (S) => { S.letterSpace = '1x'; },
    (S) => (S.letterSpace ?? '1x') === '1x',
    'Espaçamento entre letras restaurado para 1x.'
  );
  ensureInlineResetFor(
    findWrapByTitleFrag('leitor de tela'),
    'Desativar Leitor de Tela',
    (S) => { S.srWeb = false; },
    (S) => S.srWeb === false,
    'Leitor de Tela desativado.'
  );
  ensureInlineResetFor(
    findWrapByTitleFrag('cores da página'),
    'Restaurar cores para Claro',
    (S) => { S.theme = 'claro'; },
    (S) => (S.theme ?? 'claro') === 'claro',
    'Tema restaurado para Claro.'
  );

  syncAllInlineResetVisibility(st);
}

export function inicializarAcessibilidade() {
  const panel = document.querySelector('.ac-panel');
  const fab = document.getElementById('ac-fab');
  const content = document.getElementById('ac-content');
  const resetBtn = document.querySelector('.ac-reset');

  if (!panel || !fab || !content) {
    console.warn('[Acessibilidade] Elementos do menu não encontrados no DOM.');
    return;
  }

  cacheStaticLabels(panel);

  let st = readState();
  _getState = () => st;
  applyAll(st);
  syncBadgesFromState(st);
  setupInlineResetForAll(st);

  closeDefaultAccordions();

  function setPanelOpen(open) {
    panel.classList.toggle('is-collapsed', !open);
    fab.setAttribute('aria-expanded', String(open));
    try { localStorage.setItem(STORAGE_OPEN, open ? '1' : '0'); } catch { }
    if (!open) closeAllDropdowns();
  }

  setPanelOpen(false);
  document.documentElement.classList.remove('a11y-panel-closed');
  try {
    const saved = localStorage.getItem(STORAGE_OPEN);
    if (saved === '1') setPanelOpen(true);
  } catch { }

  fab.addEventListener('click', () => {
    const open = !panel.classList.contains('is-collapsed');
    setPanelOpen(!open);
    if (!open) content.querySelector('.ac-dd')?.focus();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('is-collapsed') && panel.contains(document.activeElement)) {
      e.preventDefault(); setPanelOpen(false); fab.focus();
    }
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.ac-dd');
    const wrap = e.target.closest('.ac-ddwrap');

    if (btn && wrap && panel.contains(btn)) {
      e.preventDefault();
      toggleDropdown(wrap);
      return;
    }
    if (panel.contains(e.target) && !e.target.closest('.ac-ddwrap')) {
      closeAllDropdowns();
    }
  });

  document.addEventListener('keydown', (e) => {
    const openWrap = document.querySelector('.ac-ddwrap.is-open');
    if (!openWrap || !panel.contains(openWrap)) return;

    const items = Array.from(openWrap.querySelectorAll('.ac-menu__item'));
    if (!items.length) return;

    const idx = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); toggleDropdown(openWrap); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (items[Math.min(idx + 1, items.length - 1)] || items[0]).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (items[Math.max(idx - 1, 0)] || items[items.length - 1]).focus(); }
    else if (e.key === 'Enter' || e.key === ' ') {
      if (document.activeElement.classList.contains('ac-menu__item')) {
        e.preventDefault();
        document.activeElement.click();
      }
    }
  });

  content.addEventListener('click', (e) => {
    const item = e.target.closest('.ac-menu__item');
    if (!item) return;

    const wrap = item.closest('.ac-ddwrap');
    const label = item.textContent.trim();
    const title = (wrap.querySelector('.ac-dd span:first-child')?.textContent || '').toLowerCase();
    if (title.includes('tamanho')) handleFonteOption(st, label);
    else if (title.includes('entre linhas')) handleEspacamentoLinhasOption(st, label);
    else if (title.includes('entre letras')) handleEspacamentoLetrasOption(st, label);
    else if (title.includes('leitor de tela')) handleLeitorTelaOption(st, label);
    else if (title.includes('cores da página')) handleTemaOption(st, label);

    applyAll(st);
    saveState(st);

    updateBadge(wrap, labelFromStateFor(wrap, st));
    syncAllInlineResetVisibility(st);

    toggleDropdown(wrap);
  });

  resetBtn?.addEventListener('click', () => {
    st = { ...DEFAULT_STATE };
    _getState = () => st;
    applyAll(st);
    saveState(st);
    document.querySelectorAll('.ac-ddwrap').forEach(wrap => {
      restoreStaticLabel(wrap);
      updateBadge(wrap, labelFromStateFor(wrap, st));
    });
    speak('Padrões restaurados. Tamanho 1x, espaçamento entre linhas 1x, espaçamento entre letras 1x, tema claro e leitor de tela web desativado.');
    syncAllInlineResetVisibility(st);
  });

  console.log('[Acessibilidade] inicializado (badges + SR Web + upload/anexo/voz + menu narrado + ACCORDIONS + FAB + reset, inicia fechado, espaçamento entre letras e botões ↺ em todos os controles)');
}

function inicializarToggleTema() {
  const trocarTema = document.getElementById('trocarTema');
  if (!trocarTema) return;

  trocarTema.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.click();
    }
  });

  trocarTema.addEventListener('click', function () {
    setTimeout(() => {
      if (srEnabled) {
        const isDark = document.body.classList.contains('a11y-theme-dark');
        const novoEstado = isDark ? 'escuro' : 'claro';
        speak(`Tema ${novoEstado} ativado.`);
      }
    }, 100);
  });

  console.log('Toggle de tema inicializado (sem conflito com modo-escuro.js)');
}

document.addEventListener('DOMContentLoaded', function () {
  console.log('DOM carregado - controles de voz prontos para uso');
  inicializarToggleTema();
  configurarToggleTemaNoLeitor();
});

window.srInit = function () {
  const state = readState();
  if (state.srWeb && window._srInitialized) return;
  window._srInitialized = true;r
  srEnabled = true;


  startObservingStatus();
  startObservingToasts();
  startObservingAnexo();
  configurarToggleTemaNoLeitor();

  ensureLiveRegion();

  console.log('[A11Y] Screen Reader iniciado manualmente');
};

window.srStop = function () {
  srEnabled = false;

  if (srObserver) { srObserver.disconnect(); srObserver = null; }
  if (srToastObserver) { srToastObserver.disconnect(); srToastObserver = null; }
  if (srAnexoObserver) { srAnexoObserver.disconnect(); srAnexoObserver = null; }

  console.log('[A11Y] Screen Reader desligado manualmente');
};
