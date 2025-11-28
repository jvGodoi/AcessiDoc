// /static/js/atalhos.js
import { notify } from './notifications.js';

const $ = (sel) => document.querySelector(sel);
const byId = (id) => document.getElementById(id);
const click = (el) => { if (el) el.click(); return !!el; };

const DEBUG_ATALHOS = true;
function log(...args) { if (DEBUG_ATALHOS) console.log('[ATALHOS]', ...args); }

const isApple = (() => {
  const p = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  return /mac|iphone|ipad|ipod/.test(p);
})();

function ctrlOrCmd(e) {
  return e.ctrlKey || (isApple && e.metaKey);
}

function isTypingContext(e) {
  const t = e.target;
  const tag = (t?.tagName || '').toLowerCase();
  return t?.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select';
}

let live;
function liveAnnounce(msg) {
  if (!live) {
    live = document.createElement('div');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    live.className = 'sr-only';
    live.style.position = 'absolute';
    live.style.left = '-9999px';
    document.body.appendChild(live);
  }
  live.textContent = '';
  setTimeout(() => (live.textContent = msg), 10);
}

let falarCooldown = false;
function acionarFalar() {
  const btn = byId('btn-falar') || $('[data-action="falar"]');
  if (!btn) { log('Falar: botão não encontrado'); return false; }

  const ariaDisabled = btn.getAttribute('aria-disabled') === 'true';
  if (btn.disabled || ariaDisabled) { log('Falar: botão desabilitado'); return false; }

  if (falarCooldown) { return true; }
  falarCooldown = true;
  setTimeout(() => (falarCooldown = false), 250);

  try { btn.focus({ preventScroll: true }); } catch (_) { btn.focus?.(); }
  btn.click();
  liveAnnounce('Falar acionado');
  log('ação: Falar (atalho)');

  return true;
}

function existeAudioConvertido() {
  const a = byId('elemento-audio');
  const src = (a?.currentSrc || a?.src || '').trim();
  return !!src;
}

function avisarSemAudio() {
  const mensagem = "Não é possível. Nenhum áudio foi convertido ainda.";

  if (typeof window.notificarComNarracao === 'function') {
    window.notificarComNarracao(mensagem, {
      tipo: "warn",
      duracao: 4000,
      narracao: true
    });
  } else {
    notify.warn("Não é possível: nenhum áudio convertido.");
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce("Nenhum áudio convertido.");
}

function arquivoProntoParaConversao() {
  const fileInput = byId('entrada-arquivo');
  if (!fileInput || !fileInput.files || fileInput.files.length === 0) return false;

  const file = fileInput.files[0];
  if (!file) return false;

  const ext = file.name.split('.').pop().toLowerCase();
  const validExts = ['pdf', 'docx', 'txt', 'odt'];
  if (!validExts.includes(ext)) return false;

  const limite = 40 * 1024 * 1024; // 40MB
  if (file.size > limite) return false;

  return true;
}

function alternarLeitorTela() {
  const acContent = byId('ac-content');
  if (!acContent) {
    log('Leitor de tela: conteúdo do menu não encontrado');
    liveAnnounce('Menu de acessibilidade não encontrado');
    return false;
  }

  const navegacaoSection = Array.from(acContent.querySelectorAll('.ac-block'))
    .find(section => {
      const heading = section.querySelector('.ac-heading');
      return heading && heading.textContent.includes('NAVEGAÇÃO');
    });

  if (!navegacaoSection) {
    log('Leitor de tela: seção de navegação não encontrada');
    liveAnnounce('Seção de navegação não encontrada');
    return false;
  }

  const dropdownWrap = navegacaoSection.querySelector('.ac-ddwrap');
  const dropdown = dropdownWrap ? dropdownWrap.querySelector('.ac-dd') : null;
  const menu = dropdownWrap ? dropdownWrap.querySelector('.ac-menu') : null;

  if (!dropdown || !menu) {
    log('Leitor de tela: dropdown não encontrado');
    liveAnnounce('Dropdown do leitor de tela não encontrado');
    return false;
  }

  try {
    const textoAtual = dropdown.querySelector('span').textContent.trim();
    const isAtivo = textoAtual.includes('Desativar');
    dropdown.click();

    setTimeout(() => {
      const opcoes = menu.querySelectorAll('.ac-menu__item');
      if (opcoes.length >= 2) {
        const opcaoClicar = isAtivo ? opcoes[1] : opcoes[0];
        if (opcaoClicar) {
          opcaoClicar.click();
          const novoEstado = isAtivo ? 'desativado' : 'ativado';
          liveAnnounce(`Leitor de tela ${novoEstado}`);
          log(`ação: Leitor de tela ${novoEstado}`);
        }
      } else {
        log('Erro: Não foram encontradas opções suficientes no menu');
        liveAnnounce('Erro ao alternar leitor de tela');
      }
    }, 300);

    return true;
  } catch (error) {
    log('Erro ao alternar leitor de tela:', error);
    liveAnnounce('Erro ao alternar leitor de tela');
    return false;
  }
}
const FONT_LEVELS = [1.00, 1.25, 1.50, 2.00];

function getFonteNivel() {
  const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
  return Number(state.fontScale) || 1.00;
}

function aplicarFonteNivel(v) {
  document.documentElement.style.fontSize = `${v}rem`;
  const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
  state.fontScale = v;
  localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));
}

function ajustarFontePorNivel(delta) {
  let atual = getFonteNivel();
  let idx = FONT_LEVELS.indexOf(Number(atual.toFixed(2)));
  if (idx === -1) idx = 0;

  if (delta > 0 && idx < FONT_LEVELS.length - 1) idx++;
  else if (delta < 0 && idx > 0) idx--;

  const novo = FONT_LEVELS[idx];
  aplicarFonteNivel(novo);

  const msg = `Tamanho da fonte ajustado para ${novo}x`;

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(msg, { tipo: "info", duracao: 2000, narracao: true });
  } else {
    notify.info(msg);
  }

  if (typeof window.falarTexto === "function") window.falarTexto(msg);
  liveAnnounce(msg);
}

function resetarFonteNivel() {
  aplicarFonteNivel(1.00);

  const msg = "Tamanho da fonte redefinido para 1x";
  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(msg, { tipo: "info", duracao: 2000, narracao: true });
  } else {
    notify.info(msg);
  }

  if (typeof window.falarTexto === "function") window.falarTexto(msg);
  liveAnnounce(msg);
}

function alternarTemaAtalho() {
  const botaoTema = byId('trocarTema') || byId('toggle-dark-mode');

  if (botaoTema) {
    botaoTema.click();
  }

  const root = document.documentElement;
  let temaAtual = root.getAttribute('data-theme') || 'light';

  if (temaAtual === 'dark') temaAtual = 'escuro';
  if (temaAtual === 'light') temaAtual = 'claro';

  const mensagemToast = `Tema ${temaAtual} ativado`;

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagemToast, {
      tipo: "info",
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagemToast, { duration: 2500 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagemToast);
  }

  liveAnnounce(mensagemToast);

  log("ação: Tema alternado →", mensagemToast);
  return true;
}

function avisarSemAnexo() {
  const mensagem = "Não é possível. Nenhum anexo foi selecionado.";

  if (typeof window.notificarComNarracao === 'function') {
    window.notificarComNarracao(mensagem, {
      tipo: "warn",
      duracao: 3000,
      narracao: true
    });
  } else {
    notify.warn(mensagem, { duration: 3000 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
}

function avisarAbrindoSeletor() {
  const mensagem = "Abrindo seletor para selecionar arquivo.";

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagem, {
      tipo: "info",
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2500 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
}

function removerAnexoIrHome() {
  const fileInput = byId('entrada-arquivo');

  if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
    avisarSemAnexo();
    return;
  }

  const removeBtn = byId('btn-remover-anexo') || $('[data-action="remover-anexo"]');

  if (removeBtn) { try { removeBtn.click(); } catch { } }
  try { fileInput.value = ''; } catch { }

  const mensagem = 'Anexo removido. Voltando à página inicial.';

  if (typeof window.notificarComNarracao === 'function') {
    window.notificarComNarracao(mensagem, {
      tipo: 'info',
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2500 });
  }

  if (typeof window.falarTexto === 'function') {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
  log('ação: Remover anexo → redirecionar para home');

  window.location.replace('/');
}

function overlayConversaoVisivel() {
  const el = byId('sobreposicao-conversao');
  return !!el && el.style.display && el.style.display !== 'none';
}

function cancelarConversaoAtalho() {
  const btn = byId('btnConvCancel');
  if (!btn) {
    log('Cancelar: botão não encontrado');
    return false;
  }

  const wasDisabled = btn.disabled;

  try {
    if (wasDisabled) btn.disabled = false;

    try { btn.focus({ preventScroll: true }); } catch { btn.focus?.(); }
    btn.click();

    const mensagem = "Conversão cancelada.";

    // Toast + narração
    if (typeof window.notificarComNarracao === 'function') {
      window.notificarComNarracao(mensagem, {
        tipo: "warn",
        duracao: 3000,
        narracao: true
      });
    } else {
      notify.warn(mensagem);
    }

    if (typeof window.falarTexto === 'function') {
      window.falarTexto(mensagem);
    }

    // aria-live
    liveAnnounce(mensagem);

    log('🔥 ação: Conversão cancelada (atalho)');

    return true;

  } finally {
    if (wasDisabled) btn.disabled = true;
  }
}


function atualizarBarraVolume(nivelVolume) {
  const elementosVolume = [
    byId('barra-volume'),
    byId('volume-slider'),
    $('[data-volume]'),
    $('.volume-bar'),
    $('.volume-slider'),
    $('input[type="range"][aria-label*="volume" i]'),
    $('input[type="range"][title*="volume" i]'),
    $('.controle-volume input[type="range"]')
  ];

  const elementoVolume = elementosVolume.find(el => el && el.type === 'range');

  if (elementoVolume) {
    elementoVolume.value = nivelVolume * (elementoVolume.max || 100);
    elementoVolume.dispatchEvent(new Event('input', { bubbles: true }));
    elementoVolume.dispatchEvent(new Event('change', { bubbles: true }));
    log('Barra de volume atualizada →', nivelVolume);
  } else {
    log('Barra de volume não encontrada');
  }
}

function atualizarIconeVolume(nivelVolume) {
  const ic = byId('icone-volume') || $('.icone-volume') || $('[data-volume-icon]');
  if (!ic) return;

  let iconeSrc = '/static/icones/volume.svg';

  if (nivelVolume === 0) {
    iconeSrc = '/static/icones/som-mutado.svg';
  } else if (nivelVolume < 0.3) {
    iconeSrc = '/static/icones/volume-baixo.svg';
  } else if (nivelVolume < 0.7) {
    iconeSrc = '/static/icones/volume-medio.svg';
  }

  if (ic.src) {
    ic.src = iconeSrc;
  } else if (ic.getAttribute('xlink:href')) {
    ic.setAttribute('xlink:href', iconeSrc);
  }
}

function diminuirVolume() {
  const a = byId('elemento-audio');
  if (!a) {
    log('Diminuir volume: elemento de áudio não encontrado');
    return false;
  }

  const novoVolume = Math.max(0, (a.volume ?? 1) - 0.1);
  a.volume = novoVolume;

  if (novoVolume === 0) {
    a.muted = true;
  } else if (a.muted && novoVolume > 0) {
    a.muted = false;
  }

  atualizarIconeVolume(novoVolume);
  atualizarBarraVolume(novoVolume);

  liveAnnounce(`Volume diminuído para ${Math.round(novoVolume * 100)}%`);
  log('ação: Volume diminuído →', novoVolume);

  return true;
}

function aumentarVolume() {
  const a = byId('elemento-audio');
  if (!a) {
    log('Aumentar volume: elemento de áudio não encontrado');
    return false;
  }

  const novoVolume = Math.min(1, (a.volume ?? 1) + 0.1);
  a.volume = novoVolume;

  if (a.muted && novoVolume > 0) {
    a.muted = false;
  }

  atualizarIconeVolume(novoVolume);
  atualizarBarraVolume(novoVolume);

  liveAnnounce(`Volume aumentado para ${Math.round(novoVolume * 100)}%`);
  log('ação: Volume aumentado →', novoVolume);

  return true;
}

function alternarMudo() {
  const a = byId('elemento-audio');
  if (!a) {
    log('Alternar mudo: elemento de áudio não encontrado');
    return false;
  }

  a.muted = !a.muted;
  const novoVolume = a.muted ? 0 : (a.volume || 1);

  atualizarIconeVolume(novoVolume);

  if (!a.muted) atualizarBarraVolume(novoVolume);

  liveAnnounce(a.muted ? 'Áudio silenciado' : `Áudio ativado - volume ${Math.round(novoVolume * 100)}%`);
  log('ação: Mute toggle →', a.muted);

  return true;
}

function alternarVoz() {
  const vozMasculina = byId('voz-masculina');
  const vozFeminina = byId('voz-feminina');

  if (!vozMasculina || !vozFeminina) {
    log('Alternar voz: controles de voz não encontrados');
    liveAnnounce('Controles de voz não encontrados');
    return false;
  }

  let vozSelecionada;

  if (vozMasculina.checked) {
    vozFeminina.checked = true;
    vozFeminina.dispatchEvent(new Event('change', { bubbles: true }));
    vozFeminina.dispatchEvent(new Event('input', { bubbles: true }));
    vozSelecionada = 'feminina';
  } else {
    vozMasculina.checked = true;
    vozMasculina.dispatchEvent(new Event('change', { bubbles: true }));
    vozMasculina.dispatchEvent(new Event('input', { bubbles: true }));
    vozSelecionada = 'masculina';
  }

  const mensagem = `Voz ${vozSelecionada} selecionada para conversão.`;

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagem, {
      tipo: "info",
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2500 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);

  log('ação: Voz alternada →', vozSelecionada);
  return true;
}

function alterarFonte(delta) {
  try {
    const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
    let atual = state.fontScale || 1.00;

    atual = Math.max(0.5, Math.min(2.5, atual + delta));

    state.fontScale = Number(atual.toFixed(2));
    localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

    document.documentElement.style.fontSize = `${state.fontScale}rem`;

    const msg = delta > 0
      ? `Tamanho da fonte aumentado para ${Math.round(state.fontScale * 100)}%`
      : `Tamanho da fonte diminuído para ${Math.round(state.fontScale * 100)}%`;

    if (typeof window.notificarComNarracao === "function") {
      window.notificarComNarracao(msg, {
        tipo: "info",
        duracao: 2500,
        narracao: true
      });
    } else {
      notify.info(msg, { duration: 2500 });
    }

    if (typeof window.falarTexto === "function") window.falarTexto(msg);
    liveAnnounce(msg);

  } catch (e) {
    console.error("Erro ao ajustar fonte:", e);
  }
}

function resetarFonte() {
  try {
    const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
    state.fontScale = 1.00;
    localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

    document.documentElement.style.fontSize = `1rem`;

    const msg = "Tamanho da fonte restaurado para 100%";

    if (typeof window.notificarComNarracao === "function") {
      window.notificarComNarracao(msg, {
        tipo: "info",
        duracao: 2500,
        narracao: true
      });
    } else {
      notify.info(msg, { duration: 2500 });
    }

    if (typeof window.falarTexto === "function") window.falarTexto(msg);
    liveAnnounce(msg);

  } catch (e) {
    console.error("Erro ao resetar fonte:", e);
  }
}

function alterarEspacamentoLinhas(delta) {
  try {
    const levels = [1.00, 1.25, 1.50, 2.00];

    const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
    let atual = Number((state.lineScale || 1.00).toFixed(2));

    let idx = levels.indexOf(atual);
    if (idx === -1) idx = 0;

    if (delta > 0 && idx < levels.length - 1) idx++;
    if (delta < 0 && idx > 0) idx--;

    const novo = levels[idx];
    state.lineScale = novo;
    localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

    document.documentElement.style.setProperty('--a11y-line-scale', novo);
    document.documentElement.classList.toggle('a11y-line-custom', novo !== 1.00);

    const msg = `Espaçamento entre linhas ajustado para ${novo}x`;

    if (window.notificarComNarracao)
      window.notificarComNarracao(msg, { tipo: "info", duracao: 2500, narracao: true });
    else notify.info(msg);

    if (window.falarTexto) window.falarTexto(msg);
    liveAnnounce(msg);

  } catch (e) {
    console.error("Erro ao ajustar espaçamento entre linhas:", e);
  }
}

function alterarEspacamentoLetras(delta) {
  try {
    const map = ["1x", "1.25x", "1.50x", "2x"];
    const css = {
      "1x": "normal",
      "1.25x": "0.02em",
      "1.50x": "0.05em",
      "2x": "0.10em"
    };

    const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
    let atual = state.letterSpace || "1x";

    let idx = map.indexOf(atual);
    if (idx === -1) idx = 0;

    if (delta > 0 && idx < map.length - 1) idx++;
    if (delta < 0 && idx > 0) idx--;

    const novo = map[idx];
    state.letterSpace = novo;
    localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

    document.documentElement.style.setProperty('--a11y-letter-spacing', css[novo]);
    document.documentElement.classList.toggle('a11y-letter-custom', novo !== "1x");

    const msg = `Espaçamento entre letras ajustado para ${novo}`;

    if (window.notificarComNarracao)
      window.notificarComNarracao(msg, { tipo: "info", duracao: 2500, narracao: true });
    else notify.info(msg);

    if (window.falarTexto) window.falarTexto(msg);
    liveAnnounce(msg);

  } catch (e) {
    console.error("Erro ao ajustar espaçamento entre letras:", e);
  }
}

function avisarPlayPause(isPlaying) {
  const mensagem = isPlaying ? "Ouvindo áudio." : "Áudio pausado.";

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagem, {
      tipo: "info",
      duracao: 2000,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2000 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
}

function avisarMuteToggle(muted) {
  const mensagem = muted ? "Áudio silenciado." : "Áudio ativado.";

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagem, {
      tipo: "info",
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2500 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
}

function avisarDownloadIniciado() {
  const mensagem = "Download iniciado.";

  if (typeof window.notificarComNarracao === "function") {
    window.notificarComNarracao(mensagem, {
      tipo: "info",
      duracao: 2500,
      narracao: true
    });
  } else {
    notify.info(mensagem, { duration: 2500 });
  }

  if (typeof window.falarTexto === "function") {
    window.falarTexto(mensagem);
  }

  liveAnnounce(mensagem);
}

export function inicializarAtalhos() {
  console.log('[ATALHOS] inicializado');

  function onKeyDown(e) {
    const altGraph = e.getModifierState && e.getModifierState('AltGraph');

    if (isTypingContext(e)) return;

    const code = e.code;
    const key = (e.key || '').toLowerCase();

    // ----------------------------------------------------------
    //  LEITOR DE TELA (PRIORIDADE MÁXIMA NO ONKEYDOWN)
    // ----------------------------------------------------------
    if (ctrlOrCmd(e) && e.altKey) {

      // CTRL + ALT + W → Ativar leitor
      if (code === 'KeyW') {
        e.preventDefault();

        const mensagem = "Leitor de tela ativado.";

        const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
        state.srWeb = true;
        localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

        if (typeof window.srInit === 'function') window.srInit();

        if (typeof window.notificarComNarracao === 'function') {
          window.notificarComNarracao(mensagem, { tipo: "success", duracao: 3000, narracao: true });
        } else {
          notify.success(mensagem);
        }

        if (typeof window.falarTexto === 'function') window.falarTexto(mensagem);

        liveAnnounce(mensagem);
        log("🔥 Atalho: Leitor de tela ATIVADO");
        return;
      }

      // CTRL + ALT + E → Desativar leitor
      if (code === 'KeyE') {
        e.preventDefault();

        const mensagem = "Leitor de tela desativado.";

        const state = JSON.parse(localStorage.getItem('acessidoc_a11y_state') || '{}');
        state.srWeb = false;
        localStorage.setItem('acessidoc_a11y_state', JSON.stringify(state));

        if (typeof window.srStop === 'function') window.srStop();
        if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();

        if (typeof window.notificarComNarracao === 'function') {
          window.notificarComNarracao(mensagem, { tipo: "warn", duracao: 3000, narracao: true });
        } else {
          notify.warn(mensagem);
        }

        if (typeof window.falarTexto === 'function') window.falarTexto(mensagem);

        liveAnnounce(mensagem);
        log("🔥 Atalho: Leitor de tela DESATIVADO");
        return;
      }
    }


    // Ctrl + Seta para Baixo: Diminuir volume
    if (e.ctrlKey && code === 'ArrowDown') {
      e.preventDefault();
      if (!existeAudioConvertido()) return avisarSemAudio();
      diminuirVolume();
      return;
    }

    // Ctrl + Seta para Cima: Aumentar volume
    if (e.ctrlKey && code === 'ArrowUp') {
      e.preventDefault();
      if (!existeAudioConvertido()) return avisarSemAudio();
      aumentarVolume();
      return;
    }

    if (key === 'escape' && overlayConversaoVisivel()) {
      e.preventDefault();
      cancelarConversaoAtalho();
      return;
    }

    const themeCombo =
      ((ctrlOrCmd(e) || altGraph) && e.altKey) &&
      (code === 'KeyT' || key === 't');

    if (themeCombo) {
      e.preventDefault();
      alternarTemaAtalho();
      return;
    }

    const comboOK = ((ctrlOrCmd(e) || altGraph) && e.altKey);
    if (!comboOK) return;

    log('keydown combo:', {
      code, key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, altGraph, isApple
    });

    let handled = true;

    switch (code) {
      case 'KeyA': {
        const fab = byId('ac-fab');
        if (!fab) { handled = false; break; }

        const wasExpanded = fab.getAttribute('aria-expanded') === 'true';

        fab.click();

        const estadoNovo = wasExpanded ? 'fechado' : 'aberto';
        const mensagem = `Menu de acessibilidade ${estadoNovo}`;

        if (typeof window.notificarComNarracao === "function") {
          window.notificarComNarracao(mensagem, {
            tipo: "info",
            duracao: 2500,
            narracao: true
          });
        } else {
          notify.info(mensagem, { duration: 2500 });
        }

        if (typeof window.falarTexto === "function") {
          window.falarTexto(mensagem);
        }

        liveAnnounce(mensagem);

        log('ação: Menu de acessibilidade →', estadoNovo);

        if (!wasExpanded) {
          setTimeout(() => {
            const first = $('#ac-content .ac-dd');
            if (first) first.focus();
          }, 0);
        }
        break;
      }

      case 'KeyJ': {
        removerAnexoIrHome();
        break;
      }

      case 'Enter': {
        log('ação: Converter');

        if (!arquivoProntoParaConversao()) {
          avisarSemAudio();
          handled = true;
          break;
        }

        if (typeof window.notificarComNarracao === 'function') {
          window.notificarComNarracao(
            "Iniciando conversão...",
            { tipo: "info", duracao: 1500, narracao: true }
          );
        } else {
          notify.info("Iniciando conversão...");
        }

        click($('.botao-converter'));
        break;
      }

      case 'KeyB': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          handled = true;
          break;
        }

        log('ação: Baixar');

        avisarDownloadIniciado();

        if (!click(byId('link-download'))) {
          click($('.botao-download'));
        }

        break;
      }

      case 'KeyU': {
        const input = byId('entrada-arquivo');

        if (!input) {
          const msg = "Campo para selecionar arquivo não encontrado.";
          if (typeof window.notificarComNarracao === "function") {
            window.notificarComNarracao(msg, { tipo: "warn", duracao: 2500, narracao: true });
          } else {
            notify.warn(msg, { duration: 2500 });
          }
          if (typeof window.falarTexto === "function") window.falarTexto(msg);
          liveAnnounce(msg);
          break;
        }

        avisarAbrindoSeletor();

        log('ação: Abrir seletor');
        click(input);
        break;
      }

      case 'KeyV':
        handled = acionarFalar();
        break;

      case 'KeyX': {
        if (overlayConversaoVisivel()) {
          e.preventDefault();
          cancelarConversaoAtalho();
          return;
        }
        log('ação: Ir para página inicial imediatamente');
        e.preventDefault();
        window.location.replace('/');
        return;
      }

      case 'Delete': {
        log('ação: Ir para página inicial imediatamente');
        e.preventDefault();
        window.location.replace('/');
        return;
      }

      case 'KeyR': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }

        log('ação: Repetir');
        click(byId('botao-repetir'));
        break;
      }

      case 'KeyK': {
        const a = byId('elemento-audio');

        if (!existeAudioConvertido()) {
          avisarSemAudio();
          handled = true;
          break;
        }

        const willPlay = a.paused;
        willPlay ? a.play() : a.pause();

        avisarPlayPause(willPlay);

        log('ação: Play/Pause →', willPlay ? 'play' : 'pause');
        break;
      }

      // Espaçamento entre linhas — Ctrl + Alt + ← / →
      case 'ArrowLeft': {
        alterarEspacamentoLinhas(-1);
        break;
      }

      case 'ArrowRight': {
        alterarEspacamentoLinhas(+1);
        break;
      }

      // Espaçamento entre letras — Ctrl + Alt + 1 / 2
      case 'Digit1': {
        alterarEspacamentoLetras(-1);
        break;
      }

      case 'Digit2': {
        alterarEspacamentoLetras(+1);
        break;
      }

      case 'Comma': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }
        const a = byId('elemento-audio');
        a.currentTime = Math.max(0, a.currentTime - 5);
        log('ação: Retroceder 5s →', a.currentTime);
        break;
      }

      case 'Period': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }
        const a = byId('elemento-audio');
        a.currentTime = Math.min(a.duration ?? a.currentTime + 5, a.currentTime + 5);
        log('ação: Avançar 5s →', a.currentTime);
        break;
      }

      case 'Semicolon':
      case 'BracketLeft': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }
        handled = diminuirVolume();
        break;
      }

      case 'Quote':
      case 'BracketRight': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }
        handled = aumentarVolume();
        break;
      }

      case 'KeyM': {
        if (!existeAudioConvertido()) {
          avisarSemAudio();
          break;
        }

        const a = byId('elemento-audio');

        a.muted = !a.muted;

        const novoVolume = a.muted ? 0 : (a.volume || 1);
        atualizarIconeVolume(novoVolume);
        if (!a.muted) atualizarBarraVolume(novoVolume);

        avisarMuteToggle(a.muted);

        handled = true;
        break;
      }

      case 'KeyH': {
        handled = alternarVoz();
        break;
      }

      // Atalhos de fonte (Ctrl + Alt + = | - | 0)
      case 'Equal':
      case 'NumpadAdd':
        ajustarFontePorNivel(+1);
        break;

      case 'Minus':
      case 'NumpadSubtract':
        ajustarFontePorNivel(-1);
        break;

      case 'Digit0':
      case 'Numpad0':
        resetarFonteNivel();
        break;

      default:
        handled = false;
        break;
    }

    if (handled) e.preventDefault();
  }

  document.addEventListener('keydown', onKeyDown, { capture: true });
  return () => document.removeEventListener('keydown', onKeyDown, { capture: true });
}
