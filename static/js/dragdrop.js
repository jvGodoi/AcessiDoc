// /static/js/dragdrop.js
import { zonaSoltar, entradaArquivo } from './dom.js';
import { notify } from './notifications.js'; 

const EXT_PERMITIDAS = ['pdf', 'docx', 'txt'];
const LIMITE_BYTES = 40 * 1024 * 1024; // 40 MB
const LIMITE_MB = 40;
const liveRegion = document.getElementById('upload-feedback'); 

const getExt = (nome = '') => {
  const m = /\.([a-z0-9]+)$/i.exec(nome);
  return m ? m[1].toLowerCase() : '';
};

const anunciar = (msg) => {
  if (liveRegion) liveRegion.textContent = msg;
  console.log('[UPLOAD]', msg);
};

const marcarErro = (msg) => {
  zonaSoltar?.classList.add('erro');
  zonaSoltar?.setAttribute('aria-invalid', 'true');
  anunciar(msg);
};

const limparErro = () => {
  zonaSoltar?.classList.remove('erro');
  zonaSoltar?.removeAttribute('aria-invalid');
};

const validarArquivo = (file) => {
  if (!file) return { ok: false, msg: 'Nenhum arquivo selecionado.' };

  const ext = getExt(file.name);
  if (!EXT_PERMITIDAS.includes(ext)) {
    return {
      ok: false,
      msg: `Formato “.${ext || '—'}” não suportado. Aceitos: ${EXT_PERMITIDAS.join(', ').toUpperCase()}.`
    };
  }

  if (file.size > LIMITE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    const msg = `Arquivo muito grande! O limite é ${LIMITE_MB} Selecione outro.`;

    if (typeof window.narrarErroTamanhoArquivo === 'function') {
      window.narrarErroTamanhoArquivo(file.name, mb);
    } else if (typeof window.notificarComNarracao === 'function') {
      window.notificarComNarracao(msg, {
        tipo: 'error',
        duracao: 8000,
        descricao: `Limite: ${LIMITE_MB} MB. Arquivo: ${file.name}`,
        narracao: true
      });
    } else {
      notify.error(msg, {
        duration: 8000,
        icon: `
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15"/>
            <path d="M12 8v4m0 4v.01" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
            <path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" fill="none" stroke="currentColor" stroke-width="2"/>
          </svg>`
      });
    }

    return {
      ok: false,
      msg: msg,
      tipo: 'tamanho_excedido'
    };
  }

  return { ok: true, msg: `Arquivo “${file.name}” pronto para conversão.` };
};

const aplicarArquivoNoInput = (file) => {
  const dt = new DataTransfer();
  dt.items.add(file);
  entradaArquivo.files = dt.files;
  entradaArquivo.dispatchEvent(new Event('change', { bubbles: true }));
};

const processarArquivo = (file, origem = 'input') => {
  const { ok, msg, tipo } = validarArquivo(file);

  if (!ok) {
    marcarErro(msg);
    entradaArquivo.value = '';

    // Dispara evento específico para tamanho excedido
    if (tipo === 'tamanho_excedido') {
      entradaArquivo.dispatchEvent(new CustomEvent('upload:size_exceeded', {
        detail: {
          msg,
          fileSize: file.size,
          fileSizeMB: (file.size / 1024 / 1024).toFixed(1),
          fileName: file.name
        }
      }));
    } else {
      entradaArquivo.dispatchEvent(new CustomEvent('upload:invalid', { detail: { msg } }));
    }
    return false;
  }

  limparErro();
  anunciar(msg);

  if (origem === 'drop') {
    aplicarArquivoNoInput(file);
  }

  entradaArquivo.dispatchEvent(new CustomEvent('upload:ready', { detail: { file } }));
  return true;
};

export function inicializarDragDrop() {
  ['dragover', 'drop'].forEach((evt) => {
    window.addEventListener(
      evt,
      (e) => { e.preventDefault(); },
      { passive: false }
    );
  });

  if (!zonaSoltar || !entradaArquivo) return;

  const ehArrastoDeArquivos = (e) =>
    e?.dataTransfer?.types?.includes?.('Files');

  let dragCounter = 0;
  const addHighlight = () => zonaSoltar.classList.add('arraste-sobre');
  const removeHighlight = () => zonaSoltar.classList.remove('arraste-sobre');

  entradaArquivo.addEventListener('change', () => {
    const file = entradaArquivo.files?.[0];
    if (file) {
      processarArquivo(file, 'input');
    }
  });

  zonaSoltar.addEventListener(
    'dragenter',
    (e) => {
      if (!ehArrastoDeArquivos(e)) return;
      e.preventDefault();
      dragCounter++;
      addHighlight();
    },
    { passive: false }
  );

  zonaSoltar.addEventListener(
    'dragover',
    (e) => {
      if (!ehArrastoDeArquivos(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      addHighlight();

      const arquivos = e.dataTransfer?.files;
      if (arquivos && arquivos.length > 0) {
        const file = arquivos[0];
        if (file.size > LIMITE_BYTES) {
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
          zonaSoltar.classList.add('arraste-invalido');
        } else {
          zonaSoltar.classList.remove('arraste-invalido');
        }
      }
    },
    { passive: false }
  );

  zonaSoltar.addEventListener('dragleave', (e) => {
    if (!ehArrastoDeArquivos(e)) return;
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) {
      removeHighlight();
      zonaSoltar.classList.remove('arraste-invalido');
    }
  });

  zonaSoltar.addEventListener(
    'drop',
    (e) => {
      if (!ehArrastoDeArquivos(e)) return;
      e.preventDefault();
      dragCounter = 0;
      removeHighlight();
      zonaSoltar.classList.remove('arraste-invalido');

      const arquivos = e.dataTransfer?.files;
      if (!arquivos || !arquivos.length) return;

      const file = arquivos[0];
      processarArquivo(file, 'drop');
    },
    { passive: false }
  );

  zonaSoltar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      entradaArquivo.click();
    }
  });
}

export function validarTamanhoArquivo(file) {
  if (file.size > LIMITE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    const msg = `Arquivo muito grande! O limite é ${LIMITE_MB} MB. Selecione outro.`;

    if (typeof window.narrarErroTamanhoArquivo === 'function') {
      window.narrarErroTamanhoArquivo(file.name, mb);
    } else if (typeof window.notificarComNarracao === 'function') {
      window.notificarComNarracao(msg, {
        tipo: 'error',
        duracao: 8000,
        descricao: `Limite: ${LIMITE_MB} MB. Arquivo: ${file.name}`,
        narracao: true
      });
    } else {
      notify.error(msg, { duration: 8000 });
    }

    return false;
  }
  return true;
}
