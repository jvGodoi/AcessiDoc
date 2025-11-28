// /static/js/conversao.js
import { notify } from './notifications.js';
import { iniciarConversaoComProgresso } from './progresso.js';
import { formatarTempo } from './util.js';

function getLocaleFromVoice(voiceShortname) {
  if (!voiceShortname) return null;
  const p = voiceShortname.split('-');
  return p.length >= 3 ? `${p[0]}-${p[1]}` : null;
}
function formatVoiceLabel(short) {
  if (!short) return '';
  const labels = {
    'pt-BR-AntonioNeural': 'Antônio Neural',
    'pt-BR-FranciscaNeural': 'Francisca Neural',
    'pt-PT-DuarteNeural': 'Duarte Neural',
    'pt-PT-RaquelNeural': 'Raquel Neural',
    'en-US-GuyNeural': 'Guy Neural',
    'en-US-JennyNeural': 'Jenny Neural',
    'es-ES-AlvaroNeural': 'Álvaro Neural',
    'fr-FR-HenriNeural': 'Henri Neural',
    'de-DE-ConradNeural': 'Conrad Neural',
    'it-IT-DiegoNeural': 'Diego Neural',
    'ru-RU-DmitryNeural': 'Dmitry Neural'
  };
  if (labels[short]) return labels[short];
  const raw = short.split('-').slice(2).join('-');
  return raw.replace(/Neural$/, ' Neural');
}
function formatLanguageLabel(voiceShort, detectedLangCode) {
  const LOCALE_NAMES = {
    'pt-BR': 'Português - BR', 'pt-PT': 'Português - PT', 'en-US': 'Inglês - EUA',
    'es-ES': 'Espanhol - ES', 'fr-FR': 'Francês - FR', 'de-DE': 'Alemão - DE',
    'it-IT': 'Italiano - IT', 'ru-RU': 'Russo - RU'
  };
  const LANG_CODE_NAMES = {
    pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês',
    de: 'Alemão', it: 'Italiano', ru: 'Russo'
  };
  const loc = getLocaleFromVoice(voiceShort);
  if (loc && LOCALE_NAMES[loc]) return LOCALE_NAMES[loc];
  if (detectedLangCode && LANG_CODE_NAMES[detectedLangCode]) return LANG_CODE_NAMES[detectedLangCode];
  return detectedLangCode || '';
}

function iconByExt(name = '') {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const map = {
    pdf: '/static/icones/pdf.svg',
    doc: '/static/icones/docx.svg',
    docx: '/static/icones/docx.svg',
    txt: '/static/icones/txt.svg'
  };
  return map[ext] || '/static/icones/file.svg';
}
function formatKB(bytes) {
  if (!Number.isFinite(bytes)) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
}

class AudioManager {
  constructor() {
    this.audioEl = null;
    this.currentListeners = new Map();
    this.timeoutIds = new Set();
  }
  setAudioElement(element) { this.audioEl = element; }
  clearAllListeners() {
    if (this.audioEl) {
      this.currentListeners.forEach((listener, event) => {
        this.audioEl.removeEventListener(event, listener);
      });
    }
    this.currentListeners.clear();
    this.timeoutIds.forEach(id => clearTimeout(id));
    this.timeoutIds.clear();
  }
  addListener(event, callback, options = {}) {
    if (!this.audioEl) return;
    this.audioEl.addEventListener(event, callback, options);
    this.currentListeners.set(event, callback);
  }
  setTimeout(callback, delay) {
    const id = setTimeout(() => {
      callback();
      this.timeoutIds.delete(id);
    }, delay);
    this.timeoutIds.add(id);
    return id;
  }
  prepareForNewAudio() {
    this.clearAllListeners();
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
    }
  }
}
const audioManager = new AudioManager();
let currentJobId = null;
let cancelBound = false;

function $(id) { return document.getElementById(id); }
function setBtnCancelState({ disabled = false, label = "Cancelar" } = {}) {
  const b = $("btnConvCancel");
  if (!b) return;
  b.disabled = disabled;
  b.textContent = label;
}
function announceCancel(msg) {
  const el = $("cancel-status");
  if (el) el.textContent = msg || "Conversão cancelada.";
}
function unbindCancelButton() {
  const btn = $("btnConvCancel");
  if (!btn || !cancelBound) return;
  const clone = btn.cloneNode(true);
  btn.parentNode.replaceChild(clone, btn);
  cancelBound = false;
}

function goHome(status = 'cancelled') {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  window.location.assign('/' + q);
}

function bindCancelButton(jobId, controller) {
  const btn = $("btnConvCancel");
  if (!btn) return;
  unbindCancelButton();
  cancelBound = true;
  setBtnCancelState({ disabled: false, label: "Cancelar" });

  btn.addEventListener('click', async () => {
    if (!currentJobId) return;
    setBtnCancelState({ disabled: true, label: "Cancelando…" });
    try {
      let ok = false;
      if (controller && typeof controller.cancel === 'function') {
        const r = await controller.cancel();
        ok = (r === true || r?.ok === true);
      } else {
        const resp = await fetch(`/cancel/${currentJobId}`, { method: 'POST' });
        ok = resp.ok;
      }

      if (ok) {
        announceCancel('Cancelamento solicitado.');
        notify.info('Cancelamento solicitado', { duration: 1500 });
        goHome('cancelled');
      } else {
        throw new Error('Falha ao cancelar');
      }
    } catch (e) {
      console.error('[cancel]', e);
      setBtnCancelState({ disabled: false, label: "Cancelar" });
      notify.error('Não foi possível cancelar agora.');
    }
  });
}

export function inicializarConversao() {
  const btnConverter = document.querySelector('.botao-converter');
  const inputArquivo = document.getElementById('entrada-arquivo');
  const infoAnexo = document.getElementById('info-anexo');

  const secaoPlayer = document.getElementById('secao-player');
  const audioEl = document.getElementById('elemento-audio');
  const nomeAudio = document.getElementById('nome-audio');
  const metaAudio = document.getElementById('meta-audio');
  const linkDownload = document.getElementById('link-download');

  const tempoInicial = document.getElementById('tempo-inicial');
  const tempoFinal = document.getElementById('tempo-final');
  const barraProgresso = document.getElementById('barra-progresso');

  audioManager.setAudioElement(audioEl);
  try { audioEl.removeAttribute('controls'); } catch { }

  const bindPlayerListeners = () => {
    audioEl.addEventListener('timeupdate', () => {
      tempoInicial.textContent = formatarTempo(audioEl.currentTime);
      if (!Number.isNaN(audioEl.duration) && audioEl.duration > 0) {
        barraProgresso.value = Math.min(barraProgresso.max, audioEl.currentTime);
      }
    });
    barraProgresso.addEventListener('input', () => {
      if (!Number.isNaN(audioEl.duration) && audioEl.duration > 0) {
        audioEl.currentTime = Number(barraProgresso.value || 0);
      }
    });
  };
  bindPlayerListeners();

  inputArquivo?.addEventListener('change', () => {
    if (inputArquivo.files?.length) {
      const file = inputArquivo.files[0];
      infoAnexo.innerHTML = `
        <div class="info-arquivo">
          <img src="${iconByExt(file.name)}" alt="ícone do arquivo" class="icone-arquivo" />
          <div>
            <div class="nome-arquivo">${file.name}</div>
            <div class="tamanho-arquivo">${formatKB(file.size)}</div>
          </div>
        </div>
        <button type="button" class="botao-remover">✕ Remover Anexo</button>
      `;
      const img = infoAnexo.querySelector('.icone-arquivo');
      if (img) img.onerror = () => { img.onerror = null; img.src = '/static/icones/audio.svg'; };

      infoAnexo.querySelector('.botao-remover')?.addEventListener('click', () => {
        try { inputArquivo.value = ''; } catch { }
        infoAnexo.innerHTML = '<h4>Nenhum Arquivo Selecionado</h4>';
        audioManager.prepareForNewAudio();
        secaoPlayer.style.display = 'none';
        tempoInicial.textContent = '00:00';
        tempoFinal.textContent = '00:00';
        barraProgresso.value = 0;
        linkDownload.removeAttribute('href');
        linkDownload.dataset.convertido = 'false';
        notify.info('Anexo removido.', { duration: 2500 });
      });
    } else {
      infoAnexo.innerHTML = '<h4>Nenhum Arquivo Selecionado</h4>';
    }
  });

  async function converter() {
    if (!inputArquivo?.files?.length) {
      notify.warn('Selecione um arquivo para converter.');
      return;
    }

    const file = inputArquivo.files[0];
    const fd = new FormData();
    fd.append('file', file);

    const generoFem = document.getElementById('voz-feminina');
    const genero = generoFem?.checked ? 'Female' : 'Male';
    fd.append('preferred_gender', genero);

    const selectVoz = document.getElementById('select-voz');
    if (selectVoz?.value) fd.append('voice', selectVoz.value);

    audioManager.prepareForNewAudio();
    tempoInicial.textContent = '00:00';
    tempoFinal.textContent = '00:00';
    barraProgresso.value = 0;
    barraProgresso.min = 0;
    barraProgresso.max = 0;

    currentJobId = null;
    setBtnCancelState({ disabled: true, label: "Cancelar" });
    announceCancel(''); // limpa live-region

    const controller = await iniciarConversaoComProgresso(fd, {
      onStart: (jobId) => {
        currentJobId = jobId;
        bindCancelButton(jobId, controller);
      },
      onCancelled: () => {
        try { toastClose?.(); } catch { }
        announceCancel('Conversão cancelada.');
        notify.warn('Conversão cancelada.');
        setBtnCancelState({ disabled: true, label: "Cancelar" });
        currentJobId = null;
      },
      onDone: (data) => {
        try { toastClose?.(); } catch { }

        const audioUrlFromAPI = data?.audio_stream_url
          || data?.audio_url
          || data?.audioPath
          || data?.path;

        const voiceShort = data?.voice || '';
        const detected = data?.detected_language || data?.lang || '';

        if (!audioUrlFromAPI) {
          notify.error(data?.error || 'Falha na conversão.');
          currentJobId = null;
          setBtnCancelState({ disabled: true, label: "Cancelar" });
          return;
        }

        const streamBase = String(audioUrlFromAPI).split('?')[0];
        const streamUrl = data?.v ? `${streamBase}?v=${encodeURIComponent(data.v)}` : streamBase;
        const downloadBase = (data?.audio_download_url || String(audioUrlFromAPI)).split('?')[0];
        const downloadUrl = data?.v ? `${downloadBase}?v=${encodeURIComponent(data.v)}` : (data?.audio_download_url || String(audioUrlFromAPI));

        try {
          tempoInicial.textContent = '00:00';
          tempoFinal.textContent = '00:00';
          barraProgresso.value = 0;

          const onLoadedMeta = () => {
            if (audioEl.duration && !isNaN(audioEl.duration) && audioEl.duration > 0 && audioEl.duration !== Infinity) {
              tempoFinal.textContent = formatarTempo(audioEl.duration);
              barraProgresso.min = 0;
              barraProgresso.max = Math.floor(audioEl.duration);
            } else {
              audioManager.setTimeout(() => {
                if (audioEl.duration && audioEl.duration > 0) {
                  tempoFinal.textContent = formatarTempo(audioEl.duration);
                  barraProgresso.min = 0;
                  barraProgresso.max = Math.floor(audioEl.duration);
                }
              }, 500);
            }
          };
          const onError = () => {
            audioManager.setTimeout(() => {
              audioEl.src = streamBase + '?cb=' + Date.now();
              audioEl.load();
            }, 100);
          };

          audioManager.clearAllListeners();
          audioManager.addListener('loadedmetadata', onLoadedMeta, { once: true });
          audioManager.addListener('error', onError, { once: true });

          audioEl.src = streamUrl;
          audioEl.load();

          audioManager.setTimeout(() => {
            if (audioEl.duration === Infinity || audioEl.duration === 0 || isNaN(audioEl.duration)) {
              audioEl.src = streamBase + '?cb=' + Date.now() + '&force=true';
              audioEl.load();
            }
          }, 2000);

        } catch (e) {
          console.warn('[player] Falha ao preparar áudio:', e);
        }

        const nomeExibicao = file?.name || data?.audio_name || 'Áudio convertido';
        document.getElementById('nome-audio').textContent = nomeExibicao;

        const voiceLabel = formatVoiceLabel(voiceShort);
        const langLabel = formatLanguageLabel(voiceShort, detected);
        document.getElementById('meta-audio').innerHTML = `
          <span>Voz: ${voiceLabel || '—'}</span>
          <span class="separador"></span>
          <span>Idioma: ${langLabel || '—'}</span>
        `;

        const linkDownload = document.getElementById('link-download');
        linkDownload.href = downloadUrl;
        linkDownload.dataset.convertido = 'true';
        linkDownload.setAttribute('download', (nomeExibicao.replace(/\.[^.]+$/, '') || 'audio') + '.mp3');

        document.getElementById('secao-player').style.display = 'block';
/*         notify.success('Conversão concluída com sucesso!');
 */        currentJobId = null;
        setBtnCancelState({ disabled: true, label: "Cancelar" });
        unbindCancelButton();
      },
      onError: (err) => {
        try { toastClose?.(); } catch { }
        notify.error(err?.message || 'Não foi possível converter o arquivo. Tente novamente.');
        currentJobId = null;
        setBtnCancelState({ disabled: true, label: "Cancelar" });
        unbindCancelButton();
      }
    });

    if (controller?.jobId && !currentJobId) {
      currentJobId = controller.jobId;
      bindCancelButton(controller.jobId, controller);
    } else if (!controller && !currentJobId) {
      // Sem jobId — desabilita o botão por segurança
      setBtnCancelState({ disabled: true, label: "Cancelar" });
    }
  }

  btnConverter?.addEventListener('click', converter);

  inputArquivo?.addEventListener('keydown', (e) => { if (e.key === 'Enter') converter(); });

  linkDownload?.addEventListener('click', (e) => {
    if (linkDownload.dataset.convertido !== 'true') {
      e.preventDefault();
      notify.warn('Nenhum áudio para baixar ainda.');
    } /* else {
      notify.info('Download iniciado.', { duration: 2500 });
    } */
  });

  setBtnCancelState({ disabled: true, label: "Cancelar" });
}
