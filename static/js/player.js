import {
  elementoAudio, barra, tempoFinal, tempoInicial, botaoOuvir, botaoRepetir
} from './dom.js';
import { formatarTempo } from './util.js';

const audio = document.getElementById('elemento-audio');
const botao = document.getElementById('btn-play');

audio.addEventListener('play', () => avisarPlayPause(true));
audio.addEventListener('pause', () => avisarPlayPause(false));


let repetirAtivado = false;

function getRepeatIcon() {
  const isDarkMode = document.documentElement.getAttribute('data-theme') === 'dark';

  if (repetirAtivado) {
    return '/static/icones/repetir-ativo.svg';
  } else {
    return isDarkMode ? '/static/icones/repetir-ativo.svg' : '/static/icones/repetir.svg';
  }
}

function atualizarIconeRepetir() {
  const iconeSrc = getRepeatIcon();
  const img = botaoRepetir.querySelector('img');
  if (img) {
    img.src = iconeSrc;
  }
}

function observarMudancasTema() {
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      if (mutation.attributeName === 'data-theme') {
        atualizarIconeRepetir();
      }
    });
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
}

export function inicializarPlayer() {
  observarMudancasTema();

  elementoAudio.addEventListener('loadedmetadata', () => {
    barra.max = elementoAudio.duration || 0;
    tempoFinal.textContent = formatarTempo(elementoAudio.duration);
    barra.style.background = `linear-gradient(to right, #3498db 0%, #ddd 0%)`;
  });

  elementoAudio.addEventListener('timeupdate', () => {
    barra.value = elementoAudio.currentTime || 0;
    tempoInicial.textContent = formatarTempo(elementoAudio.currentTime);
    const progresso = elementoAudio.duration ? (elementoAudio.currentTime / elementoAudio.duration) * 100 : 0;
    barra.style.background = `linear-gradient(to right, #3498db ${progresso}%, #ddd ${progresso}%)`;
  });

  elementoAudio.addEventListener('ended', () => {
    if (repetirAtivado) {
      elementoAudio.currentTime = 0;
      elementoAudio.play();
    } else {
      botaoOuvir.innerHTML = '<img src="/static/icones/fone.svg" alt="Ouvir"><span>Ouvir</span>';
    }
  });

  barra.addEventListener('input', () => {
    elementoAudio.currentTime = Number(barra.value || 0);
  });

  botaoOuvir.addEventListener('click', () => {
    if (elementoAudio.paused) {
      elementoAudio.play();
      botaoOuvir.innerHTML = '<img src="/static/icones/pause.svg" alt="Pausar"><span>Pausar</span>';
    } else {
      elementoAudio.pause();
      botaoOuvir.innerHTML = '<img src="/static/icones/fone.svg" alt="Ouvir"><span>Ouvir</span>';
    }
  });

  botaoRepetir.addEventListener('click', () => {
    repetirAtivado = !repetirAtivado;

    if (repetirAtivado) {
      botaoRepetir.classList.add('ativo');
      botaoRepetir.innerHTML = `<img src="/static/icones/repetir-ativo.svg" alt="Repetir Ativado"> <span>Repetir</span>`;
    } else {
      botaoRepetir.classList.remove('ativo');
      const iconeSrc = getRepeatIcon();
      botaoRepetir.innerHTML = `<img src="${iconeSrc}" alt="Repetir"> <span>Repetir</span>`;
    }
  });

  atualizarIconeRepetir();
}