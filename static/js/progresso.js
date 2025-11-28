export function mostrarOverlayConversao() {
  const el = document.getElementById('sobreposicao-conversao');
  if (el) el.style.display = 'flex';
}

export function ocultarOverlayConversao() {
  const el = document.getElementById('sobreposicao-conversao');
  if (el) el.style.display = 'none';
}


export function atualizarProgresso(percent, etapa) {
  const fill = document.getElementById('conversao-fill');
  const topFill = document.getElementById('conversao-topo-fill');
  const pct = document.getElementById('conversao-percentual');
  const lab = document.getElementById('conversao-etapa');
  const bar = document.getElementById('conversao-progressbar');

  const p = Math.max(0, Math.min(100, Math.round(percent || 0)));

  if (fill) fill.style.width = p + '%';
  if (topFill) topFill.style.width = p + '%';
  if (pct) pct.textContent = p;
  if (lab && etapa) {
    // Remove qualquer texto entre parênteses, ex: (7/60)
    const etapaLimpa = etapa.replace(/\([^)]*\)/g, '').trim();
    lab.textContent = etapaLimpa;
  }
  if (bar) bar.setAttribute('aria-valuenow', String(p));
}


let ultimoMarcoProgresso = 0;
let algumProgressoAnunciado = false;



function anunciarProgressoConversao(progress) {
  const perc = Math.round(progress);
  const marcoAtual = Math.floor(perc / 10) * 10; 

  if (marcoAtual < 10 || marcoAtual === ultimoMarcoProgresso) {
    return;
  }

  ultimoMarcoProgresso = marcoAtual;
  algumProgressoAnunciado = true;

  const mensagem = `Progresso da conversão: ${marcoAtual} por cento.`;

  if (typeof window.notificarComNarracao === 'function') {
    window.notificarComNarracao(
      mensagem,
      { tipo: 'info', duracao: 600, narracao: true }
    );
  } else if (typeof window.liveAnnounce === 'function') {
    window.liveAnnounce(mensagem);
  } else {
    console.log('[CONVERSÃO]', mensagem);
  }
}

let currentJobId = null;
let pendingCancel = false;
let cancelBound = false;

function $(id) { return document.getElementById(id); }

function setBtnCancelState({ disabled = false, label = "Cancelar" } = {}) {
  const b = $('btnConvCancel');
  if (!b) return;
  b.disabled = disabled;
  b.textContent = label;
}

function announceCancel(msg) {
  const el = $('cancel-status');
  if (el) el.textContent = msg || 'Conversão cancelada.';
}

function unbindCancelButton() {
  const btn = $('btnConvCancel');
  if (!btn || !cancelBound) return;
  const clone = btn.cloneNode(true);
  btn.parentNode.replaceChild(clone, btn);
  cancelBound = false;
}

function bindCancelButton(controller) {
  const btn = $('btnConvCancel');
  if (!btn) return;

  unbindCancelButton();
  cancelBound = true;
  setBtnCancelState({ disabled: false, label: 'Cancelar' });

  btn.addEventListener('click', async () => {
    if (!currentJobId) {
      pendingCancel = true;
      setBtnCancelState({ disabled: true, label: 'Cancelando…' });
      return;
    }

    setBtnCancelState({ disabled: true, label: 'Cancelando…' });

    try {
      if (controller && typeof controller.cancel === 'function') {
        await controller.cancel();
      } else {
        const r = await fetch(`/cancel/${currentJobId}`, { method: 'POST' });
        if (!r.ok) throw new Error('Falha ao cancelar');
      }
      announceCancel('Cancelamento solicitado.');
    } catch (e) {
      console.error('[cancel]', e);
      setBtnCancelState({ disabled: false, label: 'Cancelar' });
    }
  });
}


export async function iniciarConversaoComProgresso(form, opts = {}) {
  let es = null;
  let finished = false;
  ultimoMarcoProgresso = 0;
  algumProgressoAnunciado = false;

  const safe = (fn, ...args) => { try { fn && fn(...args); } catch { } };

  const finish = (cb) => {
    if (finished) return;
    finished = true;

    try { if (es) es.close(); } catch { }

    setTimeout(() => ocultarOverlayConversao(), 250);

    cb && cb();

    setBtnCancelState({ disabled: true, label: 'Cancelar' });
    pendingCancel = false;
    cancelBound = false;
    currentJobId = null;
  };


  const controller = {
    get jobId() { return currentJobId; },

    async cancel() {
      if (!currentJobId) {
        pendingCancel = true;
        return;
      }
      const resp = await fetch(`/cancel/${currentJobId}`, { method: 'POST' });
      if (!resp.ok) throw new Error('Falha ao cancelar');
      return resp;
    },

    close() {
      try { if (es) es.close(); } catch { }
      es = null;
    }
  };


  try {
    mostrarOverlayConversao();
    atualizarProgresso(0, 'Iniciando…');
    bindCancelButton(controller);

    const formData = form instanceof FormData ? form : new FormData(form);

    const resp = await fetch('/converter_async', {
      method: 'POST',
      body: formData
    });

    if (!resp.ok) throw new Error('Falha ao iniciar a conversão.');

    const payload = await resp.json();
    currentJobId = payload?.job_id || null;
    if (!currentJobId) throw new Error('job_id ausente.');

    safe(opts.onStart, currentJobId);

    if (pendingCancel) {
      try {
        setBtnCancelState({ disabled: true, label: 'Cancelando…' });
        await controller.cancel();
        announceCancel('Cancelamento solicitado.');
      } catch (e) {
        console.error('[cancel-deferred]', e);
        setBtnCancelState({ disabled: false, label: 'Cancelar' });
      }
    }

    es = new EventSource(`/progress/${currentJobId}`);

    es.onmessage = (e) => {
      if (!e?.data || finished) return;

      let data = {};
      try { data = JSON.parse(e.data); } catch { return; }

      const percent = data.value ?? data.progress ?? 0;
      const etapa = data.stage || 'Processando…';

      atualizarProgresso(percent, etapa);
      anunciarProgressoConversao(percent);

      if (data.done) {
        controller.close();

        if (data.cancelled || data.result?.cancelled) {
          finish(() => safe(opts.onCancelled));
          return;
        }

        const result = data.result ?? data;

        finish(() => {
          if (!algumProgressoAnunciado) {
            if (typeof window.notificarComNarracao === 'function') {
              window.notificarComNarracao(
                "Progresso da conversão: 10 por cento.",
                { tipo: "info", duracao: 500, narracao: true }
              );
            } else if (typeof window.liveAnnounce === 'function') {
              window.liveAnnounce("Progresso da conversão: 10 por cento");
            }
          }

          if (typeof window.notificarComNarracao === 'function') {
            window.notificarComNarracao(
              "Conversão concluída com sucesso.",
              { tipo: "success", duracao: 4000, narracao: true }
            );
          } else if (typeof window.notify !== 'undefined' && window.notify?.success) {
            window.notify.success("Conversão concluída com sucesso.");
          }

          safe(opts.onDone, result);
        });

        return;
      }
    };


    es.onerror = () => {
      if (finished) return;
      console.warn('[SSE] desconectado.');
    };


    return controller;

  } catch (err) {
    console.error('[Conversão] erro:', err);
    finish(() => safe(opts.onError, err));
    return controller;
  }
}
