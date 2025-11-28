import { inicializarDragDrop } from './dragdrop.js';             
import { inicializarConversao } from './conversao.js';
import { inicializarPlayer } from './player.js';                 
import { inicializarVolume } from './volume.js';                 
import { inicializarPreviewAnexo } from './preview_anexo.js';    
import { inicializarAtalhos } from './atalhos.js';               
import { inicializarAcessibilidade } from './acessibilidade.js';

function safeInit(fn, nome) {
  try {
    if (typeof fn === 'function') {
      fn();
      console.log(`[MAIN] ${nome} inicializado`);
    }
  } catch (err) {
    console.warn(`[MAIN] Falha ao inicializar ${nome}:`, err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  safeInit(inicializarConversao, 'Conversão');
  safeInit(inicializarPlayer, 'Player');
  safeInit(inicializarVolume, 'Volume');
  safeInit(inicializarDragDrop, 'Drag & Drop');
  safeInit(inicializarPreviewAnexo, 'Preview de Anexo');
  safeInit(inicializarAtalhos, 'Atalhos');
  safeInit(inicializarAcessibilidade, 'Acessibilidade');
});
