// /static/js/voice-control.js
import { notify } from './notifications.js';
import { iniciarConversaoComProgresso } from './progresso.js';

(function () {
  'use strict';

  const LIMITE_TAMANHO_ARQUIVO = 40 * 1024 * 1024; // 40 MB
  const LIMITE_TAMANHO_MB = 40;

  const VOICE_LABELS = {
    'pt-BR-AntonioNeural': 'Antônio Neural',
    'pt-BR-FranciscaNeural': 'Francisca Neural',
    'pt-PT-DuarteNeural': 'Duarte Neural',
    'pt-PT-RaquelNeural': 'Raquel Neural',
    'en-US-GuyNeural': 'Guy Neural',
    'en-US-JennyNeural': 'Jenny Neural',
    'es-ES-AlvaroNeural': 'Álvaro Neural',
    'es-ES-ElviraNeural': 'Elvira Neural',
    'fr-FR-HenriNeural': 'Henri Neural',
    'de-DE-ConradNeural': 'Conrad Neural',
    'it-IT-DiegoNeural': 'Diego Neural',
    'ru-RU-DmitryNeural': 'Dmitry Neural'
  };
  const LOCALE_NAMES = {
    'pt-BR': 'Português - BR', 'pt-PT': 'Português - PT',
    'en-US': 'Inglês - EUA', 'es-ES': 'Espanhol - ES',
    'fr-FR': 'Francês - FR', 'de-DE': 'Alemão - DE',
    'it-IT': 'Italiano - IT', 'ru-RU': 'Russo - RU'
  };
  const LANG_CODE_NAMES = {
    'pt': 'Português', 'en': 'Inglês', 'es': 'Espanhol',
    'fr': 'Francês', 'de': 'Alemão', 'it': 'Italiano', 'ru': 'Russo'
  };
  const getLocaleFromVoice = (short) => {
    if (!short) return null;
    const p = short.split('-');
    return p.length >= 3 ? `${p[0]}-${p[1]}` : null;
  };
  const formatVoiceLabel = (short) => {
    if (!short) return '';
    if (VOICE_LABELS[short]) return VOICE_LABELS[short];
    const raw = short.split('-').slice(2).join('-');
    return raw.replace(/Neural$/, ' Neural');
  };
  const formatLanguageLabel = (short, detected) => {
    const loc = getLocaleFromVoice(short);
    if (loc && LOCALE_NAMES[loc]) return LOCALE_NAMES[loc];
    if (detected && LANG_CODE_NAMES[detected]) return LANG_CODE_NAMES[detected];
    return detected || '';
  };

  const COMANDOS_CORTADOS = {
    'con': 'converter',
    'conv': 'converter',
    'conve': 'converter',
    'convert': 'converter',
    'converte': 'converter',
    'fem': 'voz feminina',
    'femi': 'voz feminina',
    'femin': 'voz feminina',
    'mas': 'voz masculina',
    'masc': 'voz masculina',
    'mascul': 'voz masculina',
    'rep': 'repetir',
    'repe': 'repetir',
    'baix': 'baixar',
    'baixa': 'baixar',
    'rem': 'remover',
    'remove': 'remover',
    'sel': 'selecionar arquivo',
    'sele': 'selecionar arquivo',
    'selec': 'selecionar arquivo',
    'ouv': 'ouvir',
    'pau': 'pausar',
    'avan': 'avancar',
    'volt': 'voltar',
    'vol': 'voltar',
    'mut': 'mutar',
    'desm': 'desmutar',
    'arqu': 'arquivo',
    'arqui': 'arquivo',
    'hom': 'homem',
    'home': 'homem'
  };

  const fileInput = document.getElementById('entrada-arquivo');
  const falarBtn = document.getElementById('btn-falar');

  const secaoPlayer = document.getElementById('secao-player');
  const audioEl = document.getElementById('elemento-audio');
  const audioSrc = document.getElementById('fonte-audio');
  const nomeAudio = document.getElementById('nome-audio');
  const linkDownload = document.getElementById('link-download');
  const metaAudio = document.getElementById('meta-audio');

  const acPanel = document.querySelector('.ac-panel');
  const acFab = document.getElementById('ac-fab');

  let modoRepetirAtivo = false;

  let comandosProcessados = new Set();
  let ultimoComandoHash = '';
  const COOLDOWN_GERAL = 1000;

  function debugCommands(frase) {
    console.group('🔍 DEBUG COMMANDS');
    console.log('Frase recebida:', frase);

    const f = norm(frase);
    console.log('Frase normalizada:', f);

    let encontrou = false;
    for (const [categoria, comandos] of Object.entries(COMMANDS)) {
      for (const cmd of comandos) {
        const similaridade = sim(f, norm(cmd));
        if (similaridade >= 0.65) {
          console.log(`✅ ENCONTRADO: "${frase}" → "${cmd}" (${categoria}, similaridade: ${similaridade.toFixed(2)})`);
          encontrou = true;
        }
      }
    }

    if (!encontrou) {
      console.log('❌ Nenhum comando encontrado no COMMANDS');
    }

    console.groupEnd();
    return encontrou;
  }

  function gerarHashComando(frase) {
    return norm(frase).substring(0, 20);
  }

  function comandoJaProcessado(frase) {
    const hash = gerarHashComando(frase);

    // ✅ PERMITIR comandos de volume E repetição mesmo com hash similar
    const comandosPermitidosDuplicados = [
      'diminuir volume', 'aumentar volume', 'mais volume', 'menos volume',
      'volume mais', 'volume menos', 'subir volume', 'baixar volume',
      'ativar repetição', 'desativar repetição', 'ligar repetição', 'desligar repetição',
      'repetir', 'repetição', 'ativar repetir', 'desativar repetir'
    ];

    const ehComandoPermitido = comandosPermitidosDuplicados.some(comando =>
      norm(frase).includes(norm(comando))
    );

    // Se for comando permitido, SEMPRE permitir (não bloquear por duplicação)
    if (ehComandoPermitido) {
      console.log('✅ Comando permitido (ignorando duplicação):', frase);
      ultimoComandoHash = hash; // Atualizar hash mas não bloquear
      return false;
    }

    // Para outros comandos, manter a verificação normal
    if (hash === ultimoComandoHash) {
      console.log('⏭️ Comando já processado, ignorando:', frase);
      return true;
    }

    ultimoComandoHash = hash;
    return false;
  }


  function validarTamanhoArquivo(file) {
    if (!file) return { valido: false, mensagem: 'Nenhum arquivo selecionado.' };

    const tamanhoMB = (file.size / (1024 * 1024)).toFixed(1);
    const dentroDoLimite = file.size <= LIMITE_TAMANHO_ARQUIVO;

    return {
      valido: dentroDoLimite,
      tamanhoMB: tamanhoMB,
      mensagem: dentroDoLimite
        ? `Pronto para conversão.`
        : `Arquivo muito grande! O limite é ${LIMITE_TAMANHO_MB} MB. Seu arquivo tem ${tamanhoMB} MB.`
    };
  }

  function narrarErroTamanhoArquivo(fileName, tamanhoMB) {
    const mensagemNarracao = `Arquivo muito grande detectado. O arquivo ${fileName} tem ${tamanhoMB} megabytes, mas o limite máximo é de ${LIMITE_TAMANHO_MB} megabytes. Por favor, selecione um arquivo menor.`;

    console.log('🔊 Narrando erro de tamanho:', mensagemNarracao);

    notificarComNarracao(`Arquivo muito grande: ${tamanhoMB} MB`, {
      tipo: 'error',
      duracao: 8000,
      narracao: true,
      descricao: `Limite: ${LIMITE_TAMANHO_MB} MB. Arquivo: ${fileName}`
    });
  }

  window.narrarErroTamanhoArquivo = narrarErroTamanhoArquivo;


  function validarArquivoAtual() {
    const fileInput = document.getElementById('entrada-arquivo');
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
      notificarComNarracao('Nenhum arquivo selecionado para validar.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }

    const file = fileInput.files[0];
    const validacao = validarTamanhoArquivo(file);

    if (!validacao.valido) {
      narrarErroTamanhoArquivo(file.name, validacao.tamanhoMB);
      return false;
    } else {
      notificarComNarracao(validacao.mensagem, {
        tipo: 'success',
        duracao: 4000,
        narracao: true
      });
      return true;
    }
  }

  function corrigirComandoCortado(transcript) {
    if (!transcript || transcript.length < 2) return transcript;

    const transcriptLower = transcript.toLowerCase().trim();

    for (const [cortado, completo] of Object.entries(COMANDOS_CORTADOS)) {
      if (transcriptLower === cortado) {
        console.log(`🔧 Comando cortado detectado: "${cortado}" -> "${completo}"`);
        return completo;
      }
    }

    const prefixosConhecidos = ['con', 'conv', 'fem', 'mas', 'masc', 'hom', 'rep', 'baix', 'rem', 'sel', 'sele', 'arqu'];
    for (const prefixo of prefixosConhecidos) {
      if (transcriptLower.startsWith(prefixo) && transcriptLower.length <= prefixo.length + 2) {
        const comandoCompleto = COMANDOS_CORTADOS[prefixo] || transcript;
        console.log(`🔧 Prefixo cortado detectado: "${transcript}" -> "${comandoCompleto}"`);
        return comandoCompleto;
      }
    }

    return transcript;
  }

  function validarComprimentoComando(transcript) {
    if (!transcript) return false;

    const trimmed = transcript.trim();

    if (trimmed.length <= 2) {
      console.log(`❌ Comando muito curto ignorado: "${transcript}"`);
      return false;
    }

    if (trimmed.length <= 4) {
      const comandosValidosCurto = ['con', 'fem', 'mas', 'masc', 'hom', 'rep', 'sim', 'não', 'ouv', 'pau', 'sel', 'arqu'];
      const isValido = comandosValidosCurto.includes(trimmed.toLowerCase());
      if (!isValido) {
        console.log(`⚠️ Comando curto suspeito: "${transcript}"`);
      }
      return isValido;
    }

    return true;
  }

  function detectarComandoPorContexto(transcript) {
    if (!transcript) return null;

    const t = norm(transcript);

    if (t.startsWith('con') && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "con" detectado, provavelmente "converter"');
      return 'converter';
    }

    if (t.startsWith('fem') && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "fem" detectado, provavelmente "feminina"');
      return 'voz feminina';
    }

    if ((t.startsWith('mas') || t.startsWith('hom')) && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "mas/hom" detectado, provavelmente "masculina"');
      return 'voz masculina';
    }

    if (t.startsWith('rep') && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "rep" detectado, provavelmente "repetir"');
      return 'repetir';
    }

    if (t.startsWith('bai') && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "bai" detectado, provavelmente "baixar"');
      return 'baixar';
    }

    if (t.startsWith('rem') && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "rem" detectado, provavelmente "remover"');
      return 'remover anexo';
    }

    if ((t.startsWith('sel') || t.startsWith('arqu')) && t.length <= 5) {
      console.log('🎯 Contexto: prefixo "sel/arqu" detectado, provavelmente "selecionar arquivo"');
      return 'selecionar arquivo';
    }

    return null;
  }

  function tentarDeteccaoFallback(transcript) {
    const t = norm(transcript);

    const deteccoes = [
      { padrao: /^con|conv|conve|convert$/, comando: 'converter' },
      { padrao: /^fem|femi|femin$/, comando: 'voz feminina' },
      { padrao: /^mas|masc|mascul$/, comando: 'voz masculina' },
      { padrao: /^hom|home$/, comando: 'voz masculina' },
      { padrao: /^rep|repe|repet$/, comando: 'repetir' },
      { padrao: /^bai|baix|baixa$/, comando: 'baixar' },
      { padrao: /^rem|remo|remov$/, comando: 'remover anexo' },
      { padrao: /^sel|sele|selec$/, comando: 'selecionar arquivo' },
      { padrao: /^arqu|arqui$/, comando: 'selecionar arquivo' },
      { padrao: /^ouv|ouvi$/, comando: 'ouvir' },
      { padrao: /^pau|paus$/, comando: 'pausar' }
    ];

    for (const deteccao of deteccoes) {
      if (deteccao.padrao.test(t)) {
        return deteccao.comando;
      }
    }

    return null;
  }

  function notificarComNarracao(mensagem, opcoes = {}) {
    const {
      tipo = 'info',
      duracao = 3000,
      narracao = true,
      descricao = null
    } = opcoes;

    switch (tipo) {
      case 'success':
        notify.success(mensagem, {
          duration: duracao,
          description: descricao
        });
        break;
      case 'error':
        notify.error(mensagem, {
          duration: duracao,
          description: descricao
        });
        break;
      case 'warn':
        notify.warn(mensagem, {
          duration: duracao,
          description: descricao
        });
        break;
      default:
        notify.info(mensagem, {
          duration: duracao,
          description: descricao
        });
    }

    if (narracao && 'speechSynthesis' in window) {
      try {
        const textoNarracao = descricao ? `${mensagem}. ${descricao}` : mensagem;
        const utterance = new SpeechSynthesisUtterance(textoNarracao);
        utterance.lang = 'pt-BR';
        utterance.rate = 1.0;
        utterance.pitch = 1.0; speechSynthesis.cancel();
        speechSynthesis.speak(utterance);

        console.log('🔊 Narração do toast:', textoNarracao);
      } catch (error) {
        console.warn('Erro na narração do toast:', error);
      }
    }
  }

  window.notificarComNarracao = notificarComNarracao;

  function bloquearDownload() {
    if (!linkDownload) return;
    linkDownload.removeAttribute('href');
    linkDownload.removeAttribute('download');
    linkDownload.setAttribute('aria-disabled', 'true');
    linkDownload.classList?.add('is-disabled');
    linkDownload.dataset.convertido = 'false';
    linkDownload.dataset.url = '';
    linkDownload.dataset.filename = '';
  }
  function habilitarDownload(href, filename) {
    if (!linkDownload) return;

    linkDownload.dataset.url = href || '';
    linkDownload.dataset.filename = filename || '';

    const isAnchor = (linkDownload.tagName || '').toLowerCase() === 'a';
    if (isAnchor) {
      linkDownload.href = href || '#';
      if (filename) linkDownload.setAttribute('download', filename);
    }

    linkDownload.removeAttribute('aria-disabled');
    linkDownload.classList?.remove('is-disabled');
    linkDownload.dataset.convertido = 'true';
  }
  function dispararDownload(url, filename) {
    console.log('🚀 Executando dispararDownload:', { url, filename });

    if (!url || url === '#' || url.includes('undefined')) {
      console.error('❌ URL de download inválida:', url);
      throw new Error('URL de download inválida');
    }

    try {
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', filename);
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        if (a.parentNode) {
          a.parentNode.removeChild(a);
        }
      }, 100);

      console.log('✅ Download disparado com sucesso');
      return true;
    } catch (error) {
      console.error('❌ Erro ao disparar download:', error);
      throw error;
    }
  }

  bloquearDownload();

  let ultimoAudioUrl = '';
  let ultimoNomeArquivo = '';
  let volumeAntesMute = 1;
  let abrindoSeletor = false;
  let seletorTimeout = null;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  let lastTranscript = ''; let lastTranscriptTs = 0;
  const cmdCooldown = {}; let converting = false;

  const canRun = (k, ms = 1500) => {
    const now = Date.now();
    const comandosPermitidosCooldown = [
      'baixar', 'download', 'download audio', 'baixar audio',
      'ouvir', 'play', 'reproduzir', 'pausar', 'pause',
      'aumentar volume', 'diminuir volume', 'volume mais', 'volume menos',
      'mutar', 'silenciar', 'desmutar'
    ];

    const ehComandoPermitido = comandosPermitidosCooldown.some(comando =>
      k.toLowerCase().includes(comando) || (typeof k === 'string' && norm(k).includes(norm(comando)))
    );
    const ultimoComandoGlobal = cmdCooldown['_global'] || 0;
    if (now - ultimoComandoGlobal < COOLDOWN_GERAL && !ehComandoPermitido) {
      console.log('⏳ Cooldown global ativo, ignorando comando:', k);
      return false;
    }
    const cooldownEspecifico = ehComandoPermitido ? Math.min(ms, 800) : ms;
    if ((cmdCooldown[k] || 0) + cooldownEspecifico > now) {
      console.log(`⏳ Cooldown para ${k}, ignorando`);
      return false;
    }

    cmdCooldown[k] = now;
    cmdCooldown['_global'] = now;
    return true;
  };
  function temAudioNoPlayer() {
    const s1 = (audioEl?.currentSrc || audioEl?.src || '').trim();
    const s2 = (audioSrc?.src || '').trim();
    return !!(s1 || s2);
  }

  function setPreferredGender(genero) {
    console.log(`🎯 Definindo gênero preferido: ${genero}`);

    const femId = document.getElementById('voz-feminina');
    const mascId = document.getElementById('voz-masculina');

    console.log('Elementos encontrados:', { feminina: !!femId, masculina: !!mascId });

    if (femId || mascId) {
      if (femId) femId.checked = (genero === 'Female');
      if (mascId) mascId.checked = (genero === 'Male');
    } else {
      const radios = document.querySelectorAll('input[name="preferred_gender"]');
      radios.forEach(r => { if (r && r.value === genero) r.checked = true; });
    }
    highlightGenderSelection(genero);
  }
  function highlightGenderSelection(genero) {
    const femininaLabel = document.querySelector('label[for="voz-feminina"]');
    const masculinaLabel = document.querySelector('label[for="voz-masculina"]');
    if (femininaLabel) {
      femininaLabel.style.backgroundColor = '';
      femininaLabel.style.boxShadow = '';
    }
    if (masculinaLabel) {
      masculinaLabel.style.backgroundColor = '';
      masculinaLabel.style.boxShadow = '';
    }
    if (genero === 'Female' && femininaLabel) {
      femininaLabel.style.backgroundColor = '#e8f5e8';
      femininaLabel.style.boxShadow = '0 0 0 2px #4CAF50';
      femininaLabel.style.transition = 'all 0.3s ease';
      setTimeout(() => {
        femininaLabel.style.backgroundColor = '';
        femininaLabel.style.boxShadow = '';
      }, 3000);
    } else if (genero === 'Male' && masculinaLabel) {
      masculinaLabel.style.backgroundColor = '#e8f5e8';
      masculinaLabel.style.boxShadow = '0 0 0 2px #2196F3';
      masculinaLabel.style.transition = 'all 0.3s ease';

      setTimeout(() => {
        masculinaLabel.style.backgroundColor = '';
        masculinaLabel.style.boxShadow = '';
      }, 3000);
    }
  }

  const COMMANDS = {
    abrirMenu: [
      "abrir menu de acessibilidade", "abrir acessibilidade", "abrir menu"
    ],
    fecharMenu: [
      "fechar menu de acessibilidade", "fechar acessibilidade", "fechar menu"
    ], ativarLeitor: [
      "ativar leitor de tela", "ligar leitor de tela", "iniciar leitor de tela", "habilitar leitor de tela"
    ], desativarLeitor: [
      "desativar leitor de tela", "desligar leitor de tela", "parar leitor de tela", "desabilitar leitor de tela"
    ],
    selecionar: [
      "selecionar arquivo", "escolher arquivo", "abrir arquivo", "anexar arquivo", "abrir documento", "selecione", "selecionar"
    ],
    convFem: [
      "voz feminina", "mulher", "feminina", "feminino", "voz de mulher",
      "usar voz feminina", "selecionar voz feminina", "mudar para feminino",
      "feminina", "mulher", "feminino", "voz mulher"
    ],
    convMasc: [
      "voz masculina", "homem", "masculino", "masculina", "voz de homem",
      "usar voz masculina", "selecionar voz masculina", "mudar para masculino",

      "masculina", "homem", "masculino", "voz homem"
    ],
    converterMasculino: [
      "converter na voz masculina", "converter com voz masculina", "converter voz masculina",
      "converter na voz de homem", "converter com voz de homem", "converter masculina",
      "converter homem", "voz masculina converter", "masculina converter"
    ],

    converterFeminino: [
      "converter na voz feminina", "converter com voz feminina", "converter voz feminina",
      "converter na voz de mulher", "converter com voz de mulher", "converter feminina",
      "converter mulher", "voz feminina converter", "feminina converter"
    ],
    ativarRepetir: [
      "ativar repetição", "ativar repetir", "ligar repetição", "ligar repetir"
    ],
    desativarRepetir: [
      "desativar repetição", "desativar repetir", "desligar repetição", "desligar repetir"
    ],
    temaEscuro: [
      "tema escuro", "modo escuro", "ativar modo escuro", "escuro"
    ],
    temaClaro: [
      "tema claro", "modo claro", "ativar modo claro", "claro"
    ],
    converter: [
      "converter", "iniciar conversao", "fazer conversao", "comecar conversao", "começar conversao", "realizar conversao", "converte"
    ],
    baixar: [
      "baixar", "baixar audio", "baixar o audio", "salvar audio", "download do audio", "fazer download do audio", "baixar o arquivo"
    ],
    remover: [
      "remover anexo", "remover arquivo", "limpar anexo", "excluir anexo", "tirar anexo", "limpar arquivo", "apagar arquivo"
    ],
    ouvir: [
      "ouvir", "tocar", "reproduzir", "ouvir áudio convertido", "play"
    ],
    pausar: [
      "pausar", "parar"
    ],
    avancar: [
      "avancar", "avancar 10 segundos", "avancar dez segundos", "pular 10 segundos", "pular dez segundos"
    ],
    voltar: [
      "voltar", "voltar 10 segundos", "voltar dez segundos", "retroceder 10 segundos"
    ],
    volMais: [
      "aumentar volume", "mais volume", "subir volume", "volume mais"
    ],
    volMenos: [
      "diminuir volume", "menos volume", "baixar volume", "volume menos"
    ],
    mutar: [
      "mutar", "silenciar", "sem som"
    ],
    desmutar: [
      "desmutar", "ativar som", "voltar som"
    ],
    validarTamanho: [
      "verificar tamanho", "validar tamanho", "tamanho do arquivo", "verificar tamanho do arquivo"
    ]
  };

  const norm = (s = '') => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const lev = (a, b) => {
    a = norm(a); b = norm(b); const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    const d = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++)d[i][0] = i; for (let j = 0; j <= n; j++)d[0][j] = j;
    for (let i = 1; i <= m; i++)for (let j = 1; j <= n; j++) { const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c); } return d[m][n];
  };
  const sim = (a, b) => { const L = Math.max(norm(a).length, norm(b).length) || 1; return 1 - (lev(a, b) / L); };

  const matchesLoose = (frase, lista, thr = 0.65) => {
    if (!frase || !lista || lista.length === 0) return false;

    const f = norm(frase);

    for (const cmd of lista) {
      const cmdNorm = norm(cmd);

      if (f === cmdNorm) {
        console.log(`✅ matchesLoose EXATO: "${frase}" -> "${cmd}"`);
        return true;
      }

      if (f.includes(cmdNorm) && cmdNorm.length >= 3) {
        console.log(`✅ matchesLoose CONTÉM: "${frase}" -> "${cmd}"`);
        return true;
      }

      if (cmdNorm.includes(f) && f.length >= 3) {
        console.log(`✅ matchesLoose CONTIDO: "${frase}" -> "${cmd}"`);
        return true;
      }

      const similaridade = sim(f, cmdNorm);
      if (similaridade >= thr) {
        console.log(`✅ matchesLoose SIMILAR: "${frase}" -> "${cmd}" (${similaridade.toFixed(2)})`);
        return true;
      }
    }

    return false;
  };

  function detectarComandoRepeticao(fraseRaw) {
    if (!fraseRaw) return null;

    const f = norm(fraseRaw);

    const palavrasChaveRepeticao = ['repetir', 'repetição', 'repeat', 'repeticion', 'répétition', 'ripetizione'];

    const temPalavraChaveRepeticao = palavrasChaveRepeticao.some(palavra => f.includes(norm(palavra)));

    if (!temPalavraChaveRepeticao) {
      return null;
    }

    for (const cmd of COMMANDS.desativarRepetir) {
      const cmdNorm = norm(cmd);
      if ((f.includes('desativar') || f.includes('desligar') || f.includes('parar') || f.includes('não')) &&
        f.includes(cmdNorm)) {
        return 'desativar';
      }
    }

    for (const cmd of COMMANDS.ativarRepetir) {
      const cmdNorm = norm(cmd);
      if ((f.includes('ativar') || f.includes('ligar') || f.includes('modo')) &&
        f.includes(cmdNorm)) {
        return 'ativar';
      }
    }

    if (temPalavraChaveRepeticao) {
      if (f.includes('desativar') || f.includes('desligar') || f.includes('parar') ||
        f.includes('não repetir') || f.includes('sair do modo')) {
        return 'desativar';
      }

      if (f.includes('ativar') || f.includes('ligar') || f.includes('modo repetição') ||
        f.includes('repetir sempre') || f.includes('repetir continuamente')) {
        return 'ativar';
      }
    }

    return null;
  }
  function detectarComandoLeitorTela(fraseRaw) {
    if (!fraseRaw) return null;

    const f = norm(fraseRaw);
    console.log('🔍 LEITOR ANALISANDO:', f);

    const temLeitor = f.includes('leitor') || f.includes('reader');
    const temDesativar = f.includes('desativar') || f.includes('desligar') || f.includes('parar');
    const temAtivar = f.includes('ativar') || f.includes('ligar') || f.includes('iniciar');

    console.log('🔍 RESULTADO:', { temLeitor, temDesativar, temAtivar });

    if (temLeitor && temDesativar) {
      console.log('✅✅✅ LEITOR: DESATIVAR');
      return 'desativar';
    }

    if (temLeitor && temAtivar) {
      console.log('✅✅✅ LEITOR: ATIVAR');
      return 'ativar';
    }

    if (f === 'desativar' || f === 'desliga') return 'desativar';
    if (f === 'ativar' || f === 'liga') return 'ativar';

    return null;
  }

  function alterarIconeRepetir(estaAtivo) {
    const botaoRepetir = encontrarBotaoRepetir();
    if (!botaoRepetir) return;

    const icone = botaoRepetir.querySelector('i, svg, img, .icone-repetir, [class*="icon"]');

    if (icone) {
      if (icone.tagName === 'IMG') {
        if (estaAtivo) {
          icone.src = '/static/icones/repetir-ativo.svg';
          icone.alt = 'Repetir ativado';
        } else {
          icone.src = '/static/icones/repetir.svg';
          icone.alt = 'Repetir';
        }
      }
      else if (icone.tagName === 'SVG') {
        if (estaAtivo) {
          icone.innerHTML = `
                    <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" fill="currentColor"/>
                `;
          icone.style.fill = '#0077CC';
        } else {
          icone.innerHTML = `
                    <path d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z" fill="currentColor"/>
                `;
          icone.style.fill = '#666';
        }
      }
      else {
        if (estaAtivo) {
          icone.style.backgroundImage = "url('/static/icons/repetir-ativo.svg')";
        } else {
          icone.style.backgroundImage = "url('/static/icons/repetir-normal.svg')";
        }
      }

      icone.classList.toggle('icone-repetir-ativo', estaAtivo);
      icone.classList.toggle('icone-repetir-normal', !estaAtivo);
    } else {
      const imgExistente = botaoRepetir.querySelector('img');
      if (imgExistente) {
        if (estaAtivo) {
          imgExistente.src = '/static/icons/repetir-ativo.svg';
          imgExistente.alt = 'Repetir ativado';
        } else {
          imgExistente.src = '/static/icons/repetir-normal.svg';
          imgExistente.alt = 'Repetir';
        }
      } else {
        const img = document.createElement('img');
        img.src = estaAtivo ? '/static/icons/repetir-ativo.svg' : '/static/icons/repetir-normal.svg';
        img.alt = estaAtivo ? 'Repetir ativado' : 'Repetir';
        img.style.width = '20px';
        img.style.height = '20px';
        img.className = 'icone-repetir';
        botaoRepetir.prepend(img);
      }
    }

    const novoLabel = estaAtivo ? 'Repetir ativado (clique para desativar)' : 'Repetir (clique para ativar)';
    botaoRepetir.setAttribute('aria-label', novoLabel);
  }

  async function ativarLeitorTela() {
    console.log('Ativando leitor de tela do AcessiDoc...');

    let leitorAtivado = false;

    try {
      const leitorDropdown = document.querySelector('.ac-ddwrap.ac-grow .ac-dd');
      if (leitorDropdown) {
        const dropdownText = leitorDropdown.textContent?.toLowerCase() || '';
        if (dropdownText.includes('desativar') || dropdownText.includes('disable')) {
          leitorAtivado = true;
        } else {
          const dropdownWrapper = leitorDropdown.closest('.ac-ddwrap');
          if (dropdownWrapper) {
            const menu = dropdownWrapper.querySelector('.ac-menu');
            if (menu) {
              const opcaoAtivar = Array.from(menu.querySelectorAll('.ac-menu__item')).find(item =>
                item.textContent?.toLowerCase().includes('ativar')
              );

              if (opcaoAtivar) {
                opcaoAtivar.click();
                leitorAtivado = true;
              }
            }
          }
        }
      }

    } catch (error) {
      console.error('❌ Erro ao ativar leitor:', error);
    }

    if (!leitorAtivado) {
      const elementosAtivar = document.querySelectorAll('.ac-menu__item, button, [role="option"]');
      for (const elemento of elementosAtivar) {
        const texto = elemento.textContent?.toLowerCase() || '';
        if (texto.includes('ativar') && (texto.includes('leitor') || texto.includes('reader'))) {
          elemento.click();
          leitorAtivado = true;
          break;
        }
      }
    }

    if (leitorAtivado) {
      notificarComNarracao('Leitor de tela ativado com sucesso', {
        tipo: 'success',
        duracao: 4000
      });
    } else {
      notificarComNarracao('Não foi possível ativar o leitor de tela', {
        tipo: 'error',
        duracao: 6000,
        descricao: 'Tente ativar manualmente no menu de acessibilidade.'
      });
    }

    return leitorAtivado;
  }

  async function desativarLeitorTela() {
    console.log('Desativando leitor de tela do AcessiDoc...');

    let leitorDesativado = false;

    try {
      const leitorDropdown = document.querySelector('.ac-ddwrap.ac-grow .ac-dd');
      if (leitorDropdown) {
        const dropdownText = leitorDropdown.textContent?.toLowerCase() || '';
        if (dropdownText.includes('ativar') || dropdownText.includes('activate')) {
          leitorDesativado = true;
        } else {
          const dropdownWrapper = leitorDropdown.closest('.ac-ddwrap');
          if (dropdownWrapper) {
            const menu = dropdownWrapper.querySelector('.ac-menu');
            if (menu) {
              const opcaoDesativar = Array.from(menu.querySelectorAll('.ac-menu__item')).find(item =>
                item.textContent?.toLowerCase().includes('desativar') ||
                item.textContent?.toLowerCase().includes('disable')
              );

              if (opcaoDesativar) {
                opcaoDesativar.click();
                leitorDesativado = true;
              }
            }
          }
        }
      }

    } catch (error) {
      console.error('❌ Erro ao desativar leitor:', error);
    }

    if (!leitorDesativado) {
      const elementosDesativar = document.querySelectorAll('.ac-menu__item, button, [role="option"]');
      for (const elemento of elementosDesativar) {
        const texto = elemento.textContent?.toLowerCase() || '';
        if ((texto.includes('desativar') || texto.includes('disable')) &&
          (texto.includes('leitor') || texto.includes('reader'))) {
          elemento.click();
          leitorDesativado = true;
          break;
        }
      }
    }

    if (leitorDesativado) {
      notificarComNarracao('Leitor de tela desativado', {
        tipo: 'info',
        duracao: 4000
      });
    } else {
      notificarComNarracao('Não foi possível desativar o leitor de tela', {
        tipo: 'warn',
        duracao: 4000,
        descricao: 'Pode já estar desativado ou tente manualmente.'
      });
    }

    return leitorDesativado;
  }

  function detectarTemaAtual() {
    console.log('🎨 Detectando tema atual...');

    const dataTheme = document.documentElement.getAttribute('data-theme');
    console.log('📍 data-theme:', dataTheme);
    if (dataTheme === 'dark') {
      console.log('🎨 Detectado por data-theme: DARK');
      return 'dark';
    }
    if (dataTheme === 'light') {
      console.log('🎨 Detectado por data-theme: LIGHT');
      return 'light';
    }

    if (typeof window.AcessiDocTheme !== 'undefined' && window.AcessiDocTheme.getCurrentTheme) {
      const tema = window.AcessiDocTheme.getCurrentTheme();
      console.log('🎨 Sistema de tema retornou:', tema);
      if (tema) return tema;
    }

    const body = document.body;
    console.log('📍 Body classes:', body.className);

    if (body.classList.contains('theme-light') ||
      body.classList.contains('light-mode') ||
      body.classList.contains('light') ||
      body.classList.contains('modo-claro') ||
      body.className.includes('light')) {
      console.log('🎨 Detectado pelo CSS: LIGHT');
      return 'light';
    }
    if (body.classList.contains('theme-dark') ||
      body.classList.contains('dark-mode') ||
      body.classList.contains('dark') ||
      body.classList.contains('modo-escuro') ||
      body.className.includes('dark')) {
      console.log('🎨 Detectado pelo CSS: DARK');
      return 'dark';
    }

    try {
      const bodyStyle = window.getComputedStyle(body);
      const backgroundColor = bodyStyle.backgroundColor;
      console.log('📍 Cor de fundo:', backgroundColor);

      const lightColors = [
        'rgb(255, 255, 255)', 'white', '#ffffff', '#fff',
        'rgb(248, 248, 248)', '#f8f8f8',
        'rgb(250, 250, 250)', '#fafafa',
        'rgb(245, 245, 245)', '#f5f5f5'
      ];

      const darkColors = [
        'rgb(0, 0, 0)', 'black', '#000000', '#000',
        'rgb(18, 18, 18)', '#121212',
        'rgb(33, 33, 33)', '#212121',
        'rgb(40, 40, 40)', '#282828',
        'rgb(51, 51, 51)', '#333333'
      ];

      const isLight = lightColors.some(color =>
        backgroundColor.includes(color) ||
        backgroundColor.toLowerCase().includes(color)
      );

      const isDark = darkColors.some(color =>
        backgroundColor.includes(color) ||
        backgroundColor.toLowerCase().includes(color)
      );

      if (isLight) {
        console.log('🎨 Detectado por cor de fundo: LIGHT');
        return 'light';
      }
      if (isDark) {
        console.log('🎨 Detectado por cor de fundo: DARK');
        return 'dark';
      }

      const color = bodyStyle.color;
      console.log('📍 Cor do texto:', color);

      if (color.includes('rgb(255,') || color.includes('white') || color.includes('#fff')) {
        console.log('🎨 Detectado por cor do texto (claro): DARK');
        return 'dark';
      }

      if (color.includes('rgb(0,') || color.includes('black') || color.includes('#000')) {
        console.log('🎨 Detectado por cor do texto (escuro): LIGHT');
        return 'light';
      }

    } catch (e) {
      console.warn('Não foi possível verificar estilos computados:', e);
    }

    try {
      const savedTheme = localStorage.getItem('acessidoc-theme');
      console.log('🎨 Tema no localStorage:', savedTheme);
      if (savedTheme === 'dark') {
        console.log('🎨 Detectado no localStorage: DARK');
        return 'dark';
      }
      if (savedTheme === 'light') {
        console.log('🎨 Detectado no localStorage: LIGHT');
        return 'light';
      }
    } catch (e) {
      console.warn('Não foi possível acessar localStorage:', e);
    }

    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      console.log('🎨 Detectado pelo sistema: DARK');
      return 'dark';
    }

    console.log('🎨 Tema padrão: LIGHT');
    return 'light';
  }

  function ativarTemaClaro() {
    console.log('🎨🔄 Executando ativarTemaClaro()');

    console.log('🎨 Forçando ativação do tema claro...');

    if (typeof window.AcessiDocTheme !== 'undefined') {
      window.AcessiDocTheme.setLight();
      console.log('🎨 Tema claro ativado via sistema');
      notificarComNarracao('Tema claro ativado', {
        tipo: 'success',
        duracao: 3000
      });
      return true;
    } else {
      console.log('🎨 Usando fallback manual para tema claro');

      document.body.classList.remove('theme-dark', 'dark-mode', 'dark', 'modo-escuro', 'theme-light', 'light-mode', 'light', 'modo-claro');

      document.body.classList.add('theme-light', 'light-mode', 'light');

      document.documentElement.setAttribute('data-theme', 'light');

      try {
        localStorage.setItem('acessidoc-theme', 'light');
      } catch (e) {
        console.warn('Não foi possível salvar no localStorage:', e);
      }

      notificarComNarracao('Tema claro ativado', {
        tipo: 'success',
        duracao: 3000
      });

      setTimeout(() => {
        console.log('🎨✅ Estado APÓS ativar tema claro:');
        console.log('  - data-theme:', document.documentElement.getAttribute('data-theme'));
        console.log('  - body classes:', document.body.className);
        console.log('  - detectarTemaAtual():', detectarTemaAtual());
      }, 100);

      return true;
    }
  }

  function ativarTemaEscuro() {
    console.log('🎨🔄 Executando ativarTemaEscuro()');

    console.log('🎨 Forçando ativação do tema escuro...');

    if (typeof window.AcessiDocTheme !== 'undefined') {
      window.AcessiDocTheme.setDark();
      console.log('🎨 Tema escuro ativado via sistema');
      notificarComNarracao('Tema escuro ativado', {
        tipo: 'success',
        duracao: 3000
      });
      return true;
    } else {
      console.log('🎨 Usando fallback manual para tema escuro');

      document.body.classList.remove('theme-light', 'light-mode', 'light', 'modo-claro', 'theme-dark', 'dark-mode', 'dark', 'modo-escuro');

      document.body.classList.add('theme-dark', 'dark-mode', 'dark');

      document.documentElement.setAttribute('data-theme', 'dark');

      try {
        localStorage.setItem('acessidoc-theme', 'dark');
      } catch (e) {
        console.warn('Não foi possível salvar no localStorage:', e);
      }

      notificarComNarracao('Tema escuro ativado', {
        tipo: 'success',
        duracao: 3000
      });

      setTimeout(() => {
        console.log('🎨✅ Estado APÓS ativar tema escuro:');
        console.log('  - data-theme:', document.documentElement.getAttribute('data-theme'));
        console.log('  - body classes:', document.body.className);
        console.log('  - detectarTemaAtual():', detectarTemaAtual());
      }, 100);

      return true;
    }
  }

  function processarComandoTema(frase) {
    if (!frase) return false;

    const f = norm(frase);
    console.log('🎨 ANALISANDO COMANDO DE TEMA:', `"${frase}" -> "${f}"`);

    const triggersClaro = [
      'claro', 'light', 'clara', 'branco', 'white', 'luz',
      'tema claro', 'modo claro', 'light mode', 'light theme'
    ];

    const triggersEscuro = [
      'escuro', 'dark', 'escura', 'preto', 'black', 'sombrio', 'noite',
      'tema escuro', 'modo escuro', 'dark mode', 'dark theme'
    ];

    const isClaro = triggersClaro.some(trigger => f.includes(norm(trigger)));
    const isEscuro = triggersEscuro.some(trigger => f.includes(norm(trigger)));

    console.log('🎨 Comando detectado - Claro:', isClaro, 'Escuro:', isEscuro);

    if (!isClaro && !isEscuro) {
      console.log('❌ Nenhum comando de tema detectado');
      return false;
    }

    if (!canRun('tema', 2000)) return true;

    if (isClaro) {
      console.log('✅ EXECUTANDO: Ativar tema claro');
      return ativarTemaClaro();
    } else if (isEscuro) {
      console.log('✅ EXECUTANDO: Ativar tema escuro');
      return ativarTemaEscuro();
    }

    return false;
  }

  // ✅ FUNÇÃO DE DEBUG MELHORADA
  function debugTemaCompleto() {
    console.group('🎨🔍 DEBUG COMPLETO DO TEMA');

    console.log('📍 document.documentElement.data-theme:', document.documentElement.getAttribute('data-theme'));
    console.log('📍 document.body.className:', document.body.className);

    console.log('📍 Tem theme-dark:', document.body.classList.contains('theme-dark'));
    console.log('📍 Tem theme-light:', document.body.classList.contains('theme-light'));
    console.log('📍 Tem dark-mode:', document.body.classList.contains('dark-mode'));
    console.log('📍 Tem light-mode:', document.body.classList.contains('light-mode'));
    console.log('📍 Tem dark:', document.body.classList.contains('dark'));
    console.log('📍 Tem light:', document.body.classList.contains('light'));

    try {
      const bodyStyle = window.getComputedStyle(document.body);
      console.log('📍 Cor de fundo:', bodyStyle.backgroundColor);
      console.log('📍 Cor do texto:', bodyStyle.color);
    } catch (e) {
      console.log('📍 Estilos não disponíveis');
    }

    try {
      console.log('📍 localStorage theme:', localStorage.getItem('acessidoc-theme'));
    } catch (e) {
      console.log('📍 localStorage inacessível');
    }

    if (typeof window.AcessiDocTheme !== 'undefined') {
      console.log('📍 AcessiDocTheme disponível');
      console.log('📍 getCurrentTheme():', window.AcessiDocTheme.getCurrentTheme?.());
    } else {
      console.log('📍 AcessiDocTheme NÃO disponível');
    }

    if (window.matchMedia) {
      console.log('📍 Prefere dark:', window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    console.log('📍 detectarTemaAtual() retorna:', detectarTemaAtual());
    console.groupEnd();
  }

  function adicionarComandoDebug() {
    const comandosDebug = [
      "debug tema", "depurar tema", "testar tema",
      "debug theme", "depurar theme", "testar theme"
    ];

    const commandsOriginal = COMMANDS;
    COMMANDS.debugTema = comandosDebug;
    const originalProcessarRestantes = processarComandosRestantes;
    processarComandosRestantes = function (frase) {
      if (matchesLoose(frase, COMMANDS.debugTema)) {
        console.log('🔧 COMANDO DEBUG DETECTADO');
        debugTemaCompleto();
        notificarComNarracao('Debug do tema executado. Verifique o console.', {
          tipo: 'info',
          duracao: 4000
        });
        return true;
      }
      return originalProcessarRestantes(frase);
    };
  }

  async function haMicrofoneDisponivel() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.some(d => d.kind === 'audioinput');
    } catch {
      return true;
    }
  }

  function highlightUploadArea(on = true) {
    const label = document.querySelector('label[for="entrada-arquivo"]');
    const caixaUpload = document.querySelector('.caixa-upload');
    const elemento = caixaUpload || label;

    if (!elemento) return;

    if (on) {
      elemento.dataset._oldBoxShadow = elemento.style.boxShadow || '';
      elemento.style.boxShadow = '0 0 0 3px #0077CC';
      elemento.style.transition = 'box-shadow 0.3s ease';
      elemento.style.animation = 'pulse 2s infinite';
    } else {
      elemento.style.boxShadow = elemento.dataset._oldBoxShadow || '';
      elemento.style.backgroundColor = '';
      elemento.style.animation = '';
    }
  }

  function showIOSFilePrompt() {
    let overlay = document.getElementById('ios-file-prompt');
    if (overlay) overlay.remove();

    overlay = document.createElement('div');
    overlay.id = 'ios-file-prompt';
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.6);
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        z-index: 10000;
        padding: 20px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    const content = document.createElement('div');
    content.style.cssText = `
        background: #ffffff;
        border-radius: 20px;
        padding: 35px 30px 30px 30px;
        text-align: center;
        max-width: 380px;
        width: 85%;
        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
        backdrop-filter: blur(20px);
        border: 1px solid rgba(255,255,255,0.2);
    `;

    const icon = document.createElement('div');
    icon.style.cssText = `
        width: 80px;
        height: 80px;
        background: linear-gradient(135deg, #0077CC, #0055AA);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 25px auto;
        font-size: 36px;
        color: white;
        box-shadow: 0 10px 25px rgba(0,119,204,0.3);
    `;
    icon.innerHTML = '📁';

    const title = document.createElement('h3');
    title.textContent = 'Selecionar Arquivo';
    title.style.cssText = `
        margin: 0 0 12px 0;
        color: #1a1a1a;
        font-size: 1.4rem;
        font-weight: 700;
        letter-spacing = '-0.3px';
    `;

    const message = document.createElement('p');
    message.textContent = 'Toque no botão abaixo para abrir o seletor de arquivos do seu iPhone e escolha o documento que deseja converter.';
    message.style.cssText = `
        margin: 0 0 30px 0;
        color: #666;
        line-height = 1.5;
        font-size: 1.05rem;
        font-weight = 400;
    `;

    const buttonContainer = document.createElement('div');
    buttonContainer.style.cssText = `
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: 100%;
    `;

    const button = document.createElement('button');
    button.textContent = 'Abrir Seletor de Arquivos';
    button.style.cssText = `
        background: linear-gradient(135deg, #0077CC, #0055AA);
        color: white;
        border: none;
        padding: 18px 24px;
        border-radius: 16px;
        font-size: 1.1rem;
        font-weight: 600;
        cursor: pointer;
        width: 100%;
        transition: all 0.2s ease;
        box-shadow: 0 8px 20px rgba(0,119,204,0.3);
    `;

    button.onmouseenter = () => {
      button.style.transform = 'translateY(-2px)';
      button.style.boxShadow = '0 12px 25px rgba(0,119,204,0.4)';
    };

    button.onmouseleave = () => {
      button.style.transform = 'translateY(0)';
      button.style.boxShadow = '0 8px 20px rgba(0,119,204,0.3)';
    };

    button.ontouchstart = () => {
      button.style.transform = 'scale(0.98)';
      button.style.background = 'linear-gradient(135deg, #0055AA, #003388)';
    };

    button.ontouchend = () => {
      button.style.transform = 'scale(1)';
      button.style.background = 'linear-gradient(135deg, #0077CC, #0055AA)';
    };

    button.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();

      // Efeito de clique
      button.style.transform = 'scale(0.95)';
      setTimeout(() => {
        button.style.transform = 'scale(1)';
      }, 150);

      try {
        fileInput?.click();
      } catch (error) {
        console.error('iOS file input error:', error);
      }

      setTimeout(() => {
        overlay.remove();
        highlightUploadArea(false);
      }, 100);
    };

    const closeButton = document.createElement('button');
    closeButton.textContent = 'Cancelar';
    closeButton.style.cssText = `
        background: transparent;
        color: #0077CC;
        border: 2px solid #e0e0e0;
        padding: 16px 24px;
        border-radius: 16px;
        cursor: pointer;
        font-size: 1rem;
        font-weight: 600;
        transition: all 0.2s ease;
        width: 100%;
    `;

    closeButton.onmouseenter = () => {
      closeButton.style.background = '#f8f9fa';
      closeButton.style.borderColor = '#0077CC';
    };

    closeButton.onmouseleave = () => {
      closeButton.style.background = 'transparent';
      closeButton.style.borderColor = '#e0e0e0';
    };

    closeButton.onclick = () => {
      content.style.transform = 'scale(0.95)';
      content.style.opacity = '0';

      setTimeout(() => {
        overlay.remove();
        highlightUploadArea(false);
      }, 200);
    };

    content.style.transform = 'scale(0.9)';
    content.style.opacity = '0';
    content.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';

    setTimeout(() => {
      content.style.transform = 'scale(1)';
      content.style.opacity = '1';
    }, 50);

    buttonContainer.appendChild(button);
    buttonContainer.appendChild(closeButton);

    content.appendChild(icon);
    content.appendChild(title);
    content.appendChild(message);
    content.appendChild(buttonContainer);
    overlay.appendChild(content);

    overlay.onclick = (e) => {
      if (e.target === overlay) {
        content.style.transform = 'scale(0.95)';
        content.style.opacity = '0';

        setTimeout(() => {
          overlay.remove();
          highlightUploadArea(false);
        }, 200);
      }
    };
    document.body.appendChild(overlay);
    if (navigator.vibrate) navigator.vibrate(50);
    document.body.style.overflow = 'hidden';
    overlay.dataset.originalOverflow = document.body.style.overflow;
  }

  function cleanupIOSPrompt() {
    const overlay = document.getElementById('ios-file-prompt');
    if (overlay) {
      overlay.remove();
      document.body.style.overflow = overlay.dataset.originalOverflow || '';
    }
  }

  function validarFileInput() {
    if (!fileInput) {
      console.error('❌ Elemento fileInput não encontrado');
      notificarComNarracao('Erro: elemento de seleção de arquivo não encontrado.', {
        tipo: 'error',
        duracao: 4000
      });
      return false;
    }
    return true;
  }

  function abrirSeletor() {
    if (abrindoSeletor) return;

    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

    try {
      abrindoSeletor = true;
      clearTimeout(seletorTimeout);
      seletorTimeout = setTimeout(() => abrindoSeletor = false, 5000);

      highlightUploadArea(true);

      if (isIOS) {
        showIOSFilePrompt();
        return;
      }

      fileInput?.click();
      setTimeout(() => highlightUploadArea(false), 1500);

    } catch (error) {
      console.error('Erro ao abrir seletor:', error);
      abrindoSeletor = false;
      highlightUploadArea(false);

      if (isIOS) {
        notificarComNarracao('Toque manualmente na área de upload para selecionar arquivo', {
          tipo: 'error',
          duracao: 4000
        });
      }
    }
  }
  function abrirMenuA11y() {
    if (!acPanel || !acFab) {
      notificarComNarracao('Menu de acessibilidade indisponível.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }

    const isCollapsed = acPanel.classList.contains('is-collapsed');
    if (isCollapsed) {
      acFab.click();
      notificarComNarracao('Menu de acessibilidade aberto.', {
        tipo: 'success',
        duracao: 2000
      });
      console.log('✅ Menu de acessibilidade aberto com sucesso');
      return true;
    } else {
      notificarComNarracao('O menu de acessibilidade já está aberto.', {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }
  }

  function fecharMenuA11y() {
    if (!acPanel || !acFab) {
      notificarComNarracao('Menu de acessibilidade indisponível.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }

    const isCollapsed = acPanel.classList.contains('is-collapsed');
    if (!isCollapsed) {
      acFab.click();
      notificarComNarracao('Menu de acessibilidade fechado.', {
        tipo: 'success',
        duracao: 2000
      });
      console.log('✅ Menu de acessibilidade fechado com sucesso');
      return true;
    } else {
      notificarComNarracao('O menu de acessibilidade já está fechado.', {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }
  }

  function limparPlayerSomente(silencioso = false) {
    try { audioEl.pause(); } catch { }
    try { audioEl.currentTime = 0; } catch { }
    try { if (audioSrc?.src?.startsWith('blob:')) URL.revokeObjectURL(audioSrc.src); } catch { }
    if (audioSrc) audioSrc.src = '';
    audioEl.removeAttribute('src');
    try { audioEl.load(); } catch { }
    if (secaoPlayer) secaoPlayer.style.display = 'none';
    bloquearDownload();
    if (!silencioso) {
      notificarComNarracao('Player limpo.', {
        tipo: 'info',
        duracao: 2000
      });
    }
  }

  function limparAnexo(silencioso = false) {
    try { if (fileInput) fileInput.value = ''; } catch { }
    try { audioEl.pause(); } catch { }
    try { audioEl.currentTime = 0; } catch { }
    try { if (audioSrc?.src?.startsWith('blob:')) URL.revokeObjectURL(audioSrc.src); } catch { }
    if (audioSrc) audioSrc.src = '';
    audioEl.removeAttribute('src');
    try { audioEl.load(); } catch { }
    if (secaoPlayer) secaoPlayer.style.display = 'none';
    const infoAnexo = document.getElementById('info-anexo');
    if (infoAnexo) infoAnexo.innerHTML = '<h4>Nenhum Arquivo Selecionado</h4>';
    ultimoAudioUrl = ''; ultimoNomeArquivo = '';
    bloquearDownload();
    if (!silencioso) {
      notificarComNarracao('Anexo removido.', {
        tipo: 'info',
        duracao: 2500
      });
    }
    return true;
  }

  async function converterPorVoz(file, genero = null) {
    if (!file) {
      notificarComNarracao('Selecione um arquivo para converter.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }

    const validacaoTamanho = validarTamanhoArquivo(file);
    if (!validacaoTamanho.valido) {
      narrarErroTamanhoArquivo(file.name, validacaoTamanho.tamanhoMB);
      return false;
    }

    const formData = new FormData();
    formData.append('file', file);

    if (genero) {
      formData.append('preferred_gender', genero);
      setPreferredGender(genero);
    } else {
      const vozSelecionada = document.querySelector('input[name="preferred_gender"]:checked')?.value;
      if (vozSelecionada) {
        formData.append('preferred_gender', vozSelecionada);
      }
    }

    try {
      limparPlayerSomente(true);

      const controller = await iniciarConversaoComProgresso(formData, {
        onStart: (jobId) => {
          if (genero === 'Female') {
            notificarComNarracao('Convertendo na voz feminina.', {
              tipo: 'info',
              duracao: 2000
            });
          } else if (genero === 'Male') {
            notificarComNarracao('Convertendo na voz masculina.', {
              tipo: 'info',
              duracao: 2000
            });
          } else {
            notificarComNarracao('Iniciando conversão.', {
              tipo: 'info',
              duracao: 2000
            });
          }
        },
        onDone: (result) => {
          const audioUrlFromAPI = result?.audio_stream_url || result?.audio_url || result?.audioPath || result?.path;
          const downloadUrl = result?.audio_download_url || audioUrlFromAPI;
          const voiceShort = result?.voice || '';
          const detected = result?.detected_language || result?.lang || '';

          if (audioUrlFromAPI) {
            configurarPlayerAposConversao(audioUrlFromAPI, downloadUrl, file.name, voiceShort, detected);
            /*             notificarComNarracao('Conversão concluída com sucesso!', {
                          tipo: 'success',
                          duracao: 4000
                        }); */
          } else {
            notificarComNarracao('Falha na conversão.', {
              tipo: 'error',
              duracao: 4000
            });
          }
        },
        onCancelled: () => {
          notificarComNarracao('Conversão cancelada.', {
            tipo: 'warn',
            duracao: 3000
          });
        },
        onError: (err) => {
          console.error('Erro na conversão por voz:', err);
          notificarComNarracao('Erro na conversão: ' + err.message, {
            tipo: 'error',
            duracao: 5000
          });
        }
      });

      return true;

    } catch (error) {
      console.error('Erro ao iniciar conversão por voz:', error);
      notificarComNarracao('Erro ao iniciar conversão.', {
        tipo: 'error',
        duracao: 4000
      });
      return false;
    }
  }

  function configurarPlayerAposConversao(audioUrl, downloadUrl, fileName, voiceShort, detectedLang) {
    if (!audioUrl) return;

    ultimoAudioUrl = audioUrl;
    ultimoNomeArquivo = (fileName.replace(/\.[^.]+$/, '') || 'audio') + '.mp3';

    const audioEl = document.getElementById('elemento-audio');
    const audioSrc = document.getElementById('fonte-audio');

    try {
      if (audioSrc) {
        audioSrc.src = audioUrl;
        audioEl.load();
      } else {
        audioEl.src = audioUrl;
        audioEl.load();
      }
    } catch (e) {
      console.warn('Erro ao carregar áudio:', e);
    }

    const secaoPlayer = document.getElementById('secao-player');
    if (secaoPlayer) {
      secaoPlayer.style.display = 'block';
    }

    const nomeAudio = document.getElementById('nome-audio');
    const metaAudio = document.getElementById('meta-audio');

    if (nomeAudio) {
      nomeAudio.textContent = fileName || 'Áudio convertido';
    }

    if (metaAudio) {
      const voiceLabel = formatVoiceLabel(voiceShort);
      const langLabel = formatLanguageLabel(voiceShort, detectedLang);
      metaAudio.innerHTML = `
            <span>Voz: ${voiceLabel || '—'}</span>
            <span class="separador"></span>
            <span>Idioma: ${langLabel || '—'}</span>
        `;
    }

    habilitarDownload(downloadUrl || audioUrl, ultimoNomeArquivo);
  }

  function converterComGenero(file, genero) {
    if (!file) {
      notificarComNarracao('Selecione um arquivo para converter.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }
    if (!canRun('converter', 2500)) return true;

    setPreferredGender(genero);
    return converterPorVoz(file, genero);
  }

  const getCurrentAudioUrl = () => (audioEl?.currentSrc || audioEl?.src || audioSrc?.src || '').trim();
  const getSuggestedDownloadName = () => {
    if (ultimoNomeArquivo) return ultimoNomeArquivo;
    const label = (nomeAudio?.textContent || '').trim(); const base = label ? label.replace(/\.[^.]+$/, '') : 'audio';
    return `${base}.mp3`;
  };

  function withCacheBuster(url) {
    const v = Date.now();
    return url.includes('?') ? `${url}&v=${v}` : `${url}?v=${v}`;
  }

  function carregarAudio(el, src) {
    return new Promise((resolve, reject) => {
      let resolved = false;
      function cleanup() {
        el.removeEventListener('canplaythrough', onReady);
        el.removeEventListener('error', onErr);
      }
      function onReady() {
        if (resolved) return;
        resolved = true;
        cleanup();
        resolve();
      }
      function onErr(e) {
        cleanup();
        reject(new Error('Erro ao carregar áudio: ' + (e?.message || 'desconhecido')));
      }

      try { el.pause(); } catch { }
      if (audioSrc) {
        audioSrc.src = src;
        el.removeAttribute('src');
      } else {
        el.src = src;
      }
      try { el.load(); } catch { }

      el.addEventListener('canplaythrough', onReady, { once: true });
      el.addEventListener('error', onErr, { once: true });

      setTimeout(() => {
        try {
          if (!resolved && el.duration && isFinite(el.duration) && el.duration > 0) {
            resolved = true; cleanup(); resolve();
          }
        } catch { }
      }, 8000);
    });
  }

  let lastDownloadToastAt = 0;

  // ✅ CORREÇÃO: Modificar para retornar true quando executar o download
  function acionarDownloadPorVoz() {
    const hrefBtn = (linkDownload?.getAttribute?.('href') || linkDownload?.dataset?.url || '').trim();
    const url = hrefBtn || (ultimoAudioUrl || '').trim();
    const filename = (linkDownload?.getAttribute?.('download') || linkDownload?.dataset?.filename || ultimoNomeArquivo || 'audio.mp3').trim();

    if (!url) {
      notificarComNarracao('Ainda não há áudio para baixar.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }
    if (!canRun('baixar', 2000)) return true;

    try {
      dispararDownload(url, filename);
      const now = Date.now();
      if (now - lastDownloadToastAt > 1200) {
        notificarComNarracao('Download iniciado.', {
          tipo: 'info',
          duracao: 2500
        });
        lastDownloadToastAt = now;
      }
      return true;
    } catch (e) {
      console.error(e);
      notificarComNarracao('Falha ao iniciar o download.', {
        tipo: 'error',
        duracao: 3000
      });
      return false;
    }
  }

  // ===== FUNÇÕES DE CONTROLE DE REPETIÇÃO =====

  // Função para encontrar o botão de repetir na interface
  function encontrarBotaoRepetir() {
    // Tentar vários seletores possíveis para o botão de repetir
    const seletores = [
      '#botao-repetir',
      '.botao-repetir',
      '[data-action="repeat"]',
      '[aria-label*="repetir"]',
      '[aria-label*="repeat"]',
      '.controle-audio [class*="repetir"]',
      '.player-controls button:last-child'
    ];

    for (const seletor of seletores) {
      const botao = document.querySelector(seletor);
      if (botao) {
        return botao;
      }
    }

    console.warn('Botão de repetir não encontrado na interface');
    return null;
  }

  // ✅ CORREÇÃO: Função para sincronizar o estado visual do botão repetir
  function sincronizarEstadoBotaoRepetir() {
    const botaoRepetir = encontrarBotaoRepetir();
    if (!botaoRepetir) return;

    const estaAtivo = audioEl.loop;
    modoRepetirAtivo = estaAtivo;

    // Atualizar classes CSS
    if (estaAtivo) {
      botaoRepetir.classList.add('ativo', 'active', 'is-active');
      botaoRepetir.classList.remove('inativo', 'desativado');
      botaoRepetir.setAttribute('aria-pressed', 'true');
      botaoRepetir.setAttribute('data-estado', 'ativo');
      botaoRepetir.setAttribute('data-active', 'true');

      // ✅ ALTERAR O ÍCONE PARA ATIVO
      alterarIconeRepetir(true);

      // Aplicar cor branca no texto
      const texto = botaoRepetir.querySelector('span, .texto-repetir');
      if (texto) {
        texto.style.color = '#ffffff';
      }
    } else {
      botaoRepetir.classList.remove('ativo', 'active', 'is-active');
      botaoRepetir.classList.add('inativo', 'desativado');
      botaoRepetir.setAttribute('aria-pressed', 'false');
      botaoRepetir.setAttribute('data-estado', 'inativo');
      botaoRepetir.setAttribute('data-active', 'false');

      // ✅ ALTERAR O ÍCONE PARA NORMAL
      alterarIconeRepetir(false);

      // Remover cor branca do texto
      const texto = botaoRepetir.querySelector('span, .texto-repetir');
      if (texto) {
        texto.style.color = '';
      }
    }
  }

  // ✅ CORREÇÃO: Função para ativar o modo repetir (COM narração)
  function ativarModoRepetir() {
    if (!temAudioNoPlayer()) {
      notificarComNarracao('Nenhum áudio carregado para repetir.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }

    // Ativar no elemento de áudio
    audioEl.loop = true;
    modoRepetirAtivo = true;

    // ✅ SINCRONIZAR ESTADO VISUAL E ALTERAR ÍCONE
    sincronizarEstadoBotaoRepetir();

    // ✅ NOTIFICAÇÃO COM NARRAÇÃO
    notificarComNarracao('Modo repetir ativado', {
      tipo: 'success',
      duracao: 3000
    });

    return true;
  }

  // ✅ CORREÇÃO: Função para desativar o modo repetir (COM narração)
  function desativarModoRepetir() {
    // Desativar no elemento de áudio
    audioEl.loop = false;
    modoRepetirAtivo = false;

    // ✅ SINCRONIZAR ESTADO VISUAL E ALTERAR ÍCONE
    sincronizarEstadoBotaoRepetir();

    // ✅ NOTIFICAÇÃO COM NARRAÇÃO
    notificarComNarracao('Modo repetir desativado', {
      tipo: 'info',
      duracao: 3000
    });

    return true;
  }

  // ✅ CORREÇÃO: Função para alternar o modo repetir (manual)
  function alternarModoRepetir() {
    if (!temAudioNoPlayer()) {
      notificarComNarracao('Nenhum áudio carregado para repetir.', {
        tipo: 'warn',
        duracao: 3000
      });
      return;
    }

    if (audioEl.loop) {
      desativarModoRepetir();
    } else {
      ativarModoRepetir();
    }
  }

  // ✅ CORREÇÃO: Adicionar event listener para clique manual no botão repetir
  function inicializarBotaoRepetir() {
    const botaoRepetir = encontrarBotaoRepetir();
    if (botaoRepetir) {
      // Remover event listeners antigos para evitar duplicação
      botaoRepetir.removeEventListener('click', alternarModoRepetir);

      // Adicionar novo event listener
      botaoRepetir.addEventListener('click', alternarModoRepetir);
    }
  }

  // ✅ CORREÇÃO: Modificar funções do player para retornar true
  const playerPlay = async () => {
    if (!temAudioNoPlayer()) {
      notificarComNarracao('Nenhum áudio carregado.', {
        tipo: 'warn',
        duracao: 3000
      });
      return false;
    }
    try {
      await audioEl.play();
      return true;
    } catch (e) {
      notificarComNarracao('Clique no botão OUVIR para iniciar a reprodução.', {
        tipo: 'info',
        duracao: 3000
      });
      return false;
    }
  };

  const playerPause = () => {
    if (temAudioNoPlayer()) {
      audioEl.pause();
      return true;
    }
    return false;
  };

  const playerSeek = (d) => {
    if (!temAudioNoPlayer()) return false;
    audioEl.currentTime = Math.max(0, Math.min(audioEl.duration || 0, (audioEl.currentTime || 0) + d));
    return true;
  };

  // ✅ FUNÇÕES CORRIGIDAS PARA CONTROLE DE VOLUME
  const getCurrentVolume = () => {
    return audioEl.volume ?? 1;
  };

  const setVolume = (novoVolume) => {
    novoVolume = Math.max(0, Math.min(1, novoVolume));
    audioEl.volume = novoVolume;
    console.log(`🔊 Volume definido para: ${(novoVolume * 100).toFixed(0)}%`);
    return novoVolume;
  };

  const aumentarVolume = () => {
    const volumeAtual = getCurrentVolume();
    const novoVolume = Math.min(1, volumeAtual + 0.2); // Aumenta 20%
    return setVolume(novoVolume);
  };

  const diminuirVolume = () => {
    const volumeAtual = getCurrentVolume();
    const novoVolume = Math.max(0, volumeAtual - 0.2); // Diminui 20%
    return setVolume(novoVolume);
  };

  // ✅ CORREÇÃO: Manter a função original playerVolume para compatibilidade
  const playerVolume = (d) => {
    if (d > 0) {
      return aumentarVolume();
    } else {
      return diminuirVolume();
    }
  };

  const playerMute = () => {
    volumeAntesMute = audioEl.volume ?? 1;
    audioEl.volume = 0;
    return true;
  };

  const playerUnmute = () => {
    audioEl.volume = volumeAntesMute || 1;
    return true;
  };

  // ✅ CORREÇÃO DEFINITIVA: Função para processar comandos de gênero que iniciam conversão direta
  function processarComandoGeneroComConversao(fraseRaw) {
    if (!fraseRaw) return false;

    const frase = fraseRaw.trim();
    const f = norm(frase);

    console.log('🎯 ANALISANDO COMANDO GÊNERO COM CONVERSÃO:', `"${frase}" -> "${f}"`);

    // 🔥 CORREÇÃO CRÍTICA: Verificar primeiro comandos MASCULINOS para evitar conflitos
    const comandosMasculinosConversao = [
      "converter na voz masculina", "converter com voz masculina", "converter voz masculina",
      "converter na voz de homem", "converter com voz de homem", "converter masculina",
      "converter homem", "voz masculina converter", "masculina converter", "masculino converter",
      "convert to male voice", "convert with male voice", "convert male voice", "male convert",
      "convertir a voz masculina", "convertir con voz masculina", "convertir voz masculina", "masculino convertir",
      // 🔥 ADICIONAR: Comandos mais curtos e específicos
      "converter masculino", "converter para masculino", "converter no masculino"
    ];

    // Comandos femininos de conversão
    const comandosFemininosConversao = [
      "converter na voz feminina", "converter com voz feminina", "converter voz feminina",
      "converter na voz de mulher", "converter com voz de mulher", "converter feminina",
      "converter mulher", "voz feminina converter", "feminina converter",
      "convert to female voice", "convert with female voice", "convert female voice", "female convert",
      "convertir a voz femenina", "convertir con voz femenina", "convertir voz femenina", "femenina convertir"
    ];

    let generoDetectado = null;

    // 🔥 CORREÇÃO: VERIFICAR PRIMEIRO COMANDOS MASCULINOS (para evitar falsos positivos femininos)
    for (const cmd of comandosMasculinosConversao) {
      const cmdNorm = norm(cmd);

      // Verificação mais específica para masculino
      const palavrasMasculinas = ['masculina', 'masculino', 'homem', 'male', 'masculin'];
      const temPalavraMasculina = palavrasMasculinas.some(palavra => f.includes(palavra));
      const temConverter = f.includes('converter') || f.includes('convert');

      if ((f.includes(cmdNorm) && temPalavraMasculina && temConverter) ||
        (temPalavraMasculina && temConverter && sim(f, cmdNorm) >= 0.5)) {
        console.log('✅ COMANDO MASCULINO DE CONVERSÃO DETECTADO:', cmd, '- Similaridade:', sim(f, cmdNorm));
        generoDetectado = 'Male';
        break;
      }
    }

    // 🔥 CORREÇÃO: Só verificar feminino se NÃO detectou masculino
    if (!generoDetectado) {
      for (const cmd of comandosFemininosConversao) {
        const cmdNorm = norm(cmd);

        // Verificação mais específica para feminino
        const palavrasFemininas = ['feminina', 'feminino', 'mulher', 'female', 'femin'];
        const temPalavraFeminina = palavrasFemininas.some(palavra => f.includes(palavra));
        const temConverter = f.includes('converter') || f.includes('convert');

        if ((f.includes(cmdNorm) && temPalavraFeminina && temConverter) ||
          (temPalavraFeminina && temConverter && sim(f, cmdNorm) >= 0.5)) {
          console.log('✅ COMANDO FEMININO DE CONVERSÃO DETECTADO:', cmd, '- Similaridade:', sim(f, cmdNorm));
          generoDetectado = 'Female';
          break;
        }
      }
    }

    // 🔥 CORREÇÃO: Detecção por palavras-chave específicas (fallback)
    if (!generoDetectado) {
      // Padrões específicos para masculino
      if ((f.includes('converter') && (f.includes('masculina') || f.includes('masculino') || f.includes('homem'))) ||
        (f.includes('convert') && f.includes('male')) ||
        (f.includes('converter') && f.includes('homem'))) {
        console.log('🎯 DETECÇÃO POR PALAVRAS-CHAVE: Masculino');
        generoDetectado = 'Male';
      }
      // Padrões específicos para feminino
      else if ((f.includes('converter') && (f.includes('feminina') || f.includes('feminino') || f.includes('mulher'))) ||
        (f.includes('convert') && f.includes('female')) ||
        (f.includes('converter') && f.includes('mulher'))) {
        console.log('🎯 DETECÇÃO POR PALAVRAS-CHAVE: Feminino');
        generoDetectado = 'Female';
      }
    }

    if (generoDetectado) {
      console.log(`🎯 COMANDO DETECTADO: Converter na voz ${generoDetectado === 'Female' ? 'feminina' : 'masculina'}`);

      if (!fileInput?.files?.length) {
        notificarComNarracao(`Selecione um arquivo para converter na voz ${generoDetectado === 'Female' ? 'feminina' : 'masculina'}.`, {
          tipo: 'warn',
          duracao: 4000
        });
        return true;
      }

      const comandoKey = generoDetectado === 'Female' ? 'converterFeminino' : 'converterMasculino';
      if (!canRun(comandoKey, 2500)) return true;

      // Iniciar conversão diretamente com o gênero detectado
      setPreferredGender(generoDetectado);
      return converterPorVoz(fileInput.files[0], generoDetectado);
    }

    return false;
  }

  // ✅ CORREÇÃO: Função para processar comandos de gênero simples (apenas seleção) - CORRIGIDA
  function processarComandoGeneroSimples(fraseRaw) {
    if (!fraseRaw) return false;

    const frase = fraseRaw.trim();
    const f = norm(frase);

    // 🔥 CORREÇÃO: SÓ PROCESSAR comandos MUITO específicos de gênero SEM conversão
    const comandosFemininosSimples = [
      "voz feminina", "mulher", "feminina", "voz de mulher",
      "usar voz feminina", "selecionar voz feminina", "mudar para feminino",
      "female voice", "use female", "voice female", "female",
      "voz femenina", "mujer", "femenina", "usar voz femenina"
    ];

    const comandosMasculinosSimples = [
      "voz masculina", "homem", "masculina", "voz de homem",
      "usar voz masculina", "selecionar voz masculina", "mudar para masculino",
      "male voice", "use male", "voice male", "male",
      "voz masculina", "hombre", "masculino", "usar voz masculina"
    ];

    // 🔥 CORREÇÃO: Verificação MAIS RESTRITIVA - só comandos claros de seleção
    let comandoGeneroDetectado = null;

    // Verificar comandos femininos simples - APENAS os muito específicos
    for (const cmd of comandosFemininosSimples) {
      if (f === norm(cmd)) { // 🔥 APENAS correspondência exata
        comandoGeneroDetectado = 'Female';
        break;
      }
    }

    // Verificar comandos masculinos simples - APENAS os muito específicos  
    if (!comandoGeneroDetectado) {
      for (const cmd of comandosMasculinosSimples) {
        if (f === norm(cmd)) { // 🔥 APENAS correspondência exata
          comandoGeneroDetectado = 'Male';
          break;
        }
      }
    }

    if (comandoGeneroDetectado) {
      console.log('✅ COMANDO GÊNERO SIMPLES DETECTADO:', comandoGeneroDetectado);

      if (!canRun('generoSimples', 2000)) return true;

      setPreferredGender(comandoGeneroDetectado);
      notificarComNarracao(`Voz ${comandoGeneroDetectado === 'Female' ? 'feminina' : 'masculina'} selecionada. Diga "converter" para iniciar.`, {
        tipo: 'success',
        duracao: 4000
      });
      return true;
    }

    return false;
  }

  // ✅ CORREÇÃO: Função para processar comandos de gênero DIRETOS (mais permissiva) - CORRIGIDA
  function processarComandoGeneroDireto(fraseRaw) {
    if (!fraseRaw) return false;

    const f = norm(fraseRaw);

    // ❌ EVITAR processar se contém "converter" - isso será feito pela função específica
    if (f.includes('converter') || f.includes('convert') || f.includes('convertir')) {
      return false;
    }

    // 🔥 CORREÇÃO: Verificar PRIMEIRO comandos MASCULINOS
    const comandosMasculinos = [
      "voz masculina", "homem", "masculina", "masculino", "voz de homem",
      "male voice", "male", "man voice", "masculin",
      "voz masculina", "hombre", "masculino"
    ];

    // Verificar comandos masculinos PRIMEIRO
    for (const cmd of comandosMasculinos) {
      const cmdNorm = norm(cmd);
      if ((f.includes(cmdNorm) && cmdNorm.length >= 3) ||
        (f === 'masculina') || (f === 'masculino') || (f === 'homem')) {
        console.log('✅ COMANDO MASCULINO (direto):', cmd);

        if (!canRun('generoDiretoMasculino', 2000)) return true;

        setPreferredGender('Male');
        notificarComNarracao('Voz masculina selecionada. Agora diga "converter" para iniciar a conversão.', {
          tipo: 'success',
          duracao: 4000
        });
        return true;
      }
    }

    // 🔥 CORREÇÃO: Só verificar feminino se NÃO detectou masculino
    const comandosFemininos = [
      "voz feminina", "mulher", "feminina", "feminino", "voz de mulher",
      "female voice", "female", "woman voice",
      "voz femenina", "mujer", "femenina"
    ];

    for (const cmd of comandosFemininos) {
      const cmdNorm = norm(cmd);
      if ((f.includes(cmdNorm) && cmdNorm.length >= 3) ||
        (f === 'feminina') || (f === 'feminino') || (f === 'mulher')) {
        console.log('✅ COMANDO FEMININO (direto):', cmd);

        if (!canRun('generoDiretoFeminino', 2000)) return true;

        setPreferredGender('Female');
        notificarComNarracao('Voz feminina selecionada. Agora diga "converter" para iniciar a conversão.', {
          tipo: 'success',
          duracao: 4000
        });
        return true;
      }
    }

    return false;
  }

  // ✅ CORREÇÃO: Função específica para remoção
  function processarComandoRemocao(frase) {
    if (matchesLoose(frase, COMMANDS.remover)) {
      console.log('✅ COMANDO REMOVER ANEXO');

      if (!canRun('removerAnexo', 2000)) return true;

      return limparAnexo();
    }
    return false;
  }

  // ✅ CORREÇÃO: Função específica para repetição
  function processarComandoRepeticao(frase) {
    const comando = detectarComandoRepeticao(frase);
    if (!comando) return false;

    console.log(`✅ COMANDO REPETIÇÃO: ${comando}`);

    if (comando === 'ativar') {
      if (!canRun('ativarRepetir', 2000)) return true;
      return ativarModoRepetir();
    } else {
      if (!canRun('desativarRepetir', 2000)) return true;
      return desativarModoRepetir();
    }
  }

  // ✅ CORREÇÃO: Função específica para leitor de tela
  // ✅ CORREÇÃO: Função específica para leitor de tela
  function processarComandoLeitorTela(frase) {
    console.log('🎯 PROCESSANDO COMANDO LEITOR:', frase);

    const comando = detectarComandoLeitorTela(frase);

    console.log('🔍 RESULTADO DETECÇÃO:', comando);

    if (!comando) return false;

    if (comando === 'ativar') {
      console.log('✅ EXECUTANDO: ATIVAR leitor de tela');
      if (!canRun('ativarLeitor', 3000)) return true;
      return ativarLeitorTela();
    }

    if (comando === 'desativar') {
      console.log('✅ EXECUTANDO: DESATIVAR leitor de tela');
      if (!canRun('desativarLeitor', 3000)) return true;
      return desativarLeitorTela();
    }

    return false;
  }

  // ✅ ADICIONADO: Função para processar comando de validação de tamanho
  function processarComandoValidarTamanho(frase) {
    if (matchesLoose(frase, COMMANDS.validarTamanho)) {
      console.log('✅ COMANDO VALIDAR TAMANHO DETECTADO');

      if (!canRun('validarTamanho', 2000)) return true;

      return validarArquivoAtual();
    }
    return false;
  }

  // ✅ NOVA FUNÇÃO: Processamento específico para comandos do menu de acessibilidade
  function processarComandoMenuAcessibilidade(frase) {
    const f = norm(frase);

    // Comandos para ABRIR menu de acessibilidade
    const comandosAbrirMenu = [
      "abrir menu de acessibilidade", "abrir acessibilidade", "abrir menu",
      "open accessibility menu", "open accessibility", "open menu", "open panel",
      "abrir menú de accesibilidad", "abrir accesibilidad", "abrir menú", "abrir panel",
      // Comandos mais curtos e específicos
      "menu acessibilidade", "menu acesso", "acessibilidade", "acesso"
    ];

    // Comandos para FECHAR menu de acessibilidade  
    const comandosFecharMenu = [
      "fechar menu de acessibilidade", "fechar acessibilidade", "fechar menu",
      "close accessibility menu", "close accessibility", "close menu", "close panel",
      "cerrar menú de accesibilidad", "cerrar accesibilidad", "cerrar menú", "cerrar panel",
      // Comandos mais curtos e específicos
      "fechar acessibilidade", "fechar acesso", "ocultar menu", "esconder menu"
    ];

    // 🔥 DETECÇÃO MAIS ESPECÍFICA PARA EVITAR CONFLITOS

    // Verificar primeiro comandos de FECHAR (mais específicos)
    for (const cmd of comandosFecharMenu) {
      const cmdNorm = norm(cmd);
      // Verificação mais rigorosa para evitar falsos positivos
      if ((f.includes('fechar') || f.includes('cerrar') || f.includes('close')) &&
        (f.includes('menu') || f.includes('acessibilidade') || f.includes('accessibility'))) {
        console.log('✅ COMANDO FECHAR MENU DETECTADO:', cmd);
        if (!canRun('fecharMenu', 2000)) return true;
        return fecharMenuA11y();
      }
    }

    // Verificar comandos de ABRIR
    for (const cmd of comandosAbrirMenu) {
      const cmdNorm = norm(cmd);
      // Verificação mais rigorosa
      if ((f.includes('abrir') || f.includes('open')) &&
        (f.includes('menu') || f.includes('acessibilidade') || f.includes('accessibility'))) {
        console.log('✅ COMANDO ABRIR MENU DETECTADO:', cmd);
        if (!canRun('abrirMenu', 2000)) return true;
        return abrirMenuA11y();
      }
    }

    // 🔥 DETECÇÃO POR PALAVRAS-CHAVE ESPECÍFICAS
    if (f.includes('acessibilidade') || f.includes('accessibility')) {
      if (f.includes('abrir') || f.includes('open') || f.includes('menu')) {
        console.log('✅ COMANDO ABRIR MENU POR PALAVRA-CHAVE');
        if (!canRun('abrirMenu', 2000)) return true;
        return abrirMenuA11y();
      }
      if (f.includes('fechar') || f.includes('close') || f.includes('cerrar')) {
        console.log('✅ COMANDO FECHAR MENU POR PALAVRA-CHAVE');
        if (!canRun('fecharMenu', 2000)) return true;
        return fecharMenuA11y();
      }
    }

    return false;
  }

  // ✅ CORREÇÃO: Adicionar função para processar comando de seleção
  function processarComandoSelecao(fraseRaw) {
    if (!fraseRaw) return false;

    const f = norm(fraseRaw);

    // Comandos para selecionar arquivo
    const comandosSelecao = [
      "selecionar arquivo", "escolher arquivo", "abrir arquivo", "anexar arquivo",
      "selecionar", "selecione", "abrir documento", "arquivo",
      "select", "select file", "choose file", "open file", "attach file",
      "seleccionar archivo", "elegir archivo", "abrir archivo"
    ];

    // Verificar se é um comando de seleção
    for (const cmd of comandosSelecao) {
      if (f.includes(norm(cmd)) && norm(cmd).length >= 3) {
        console.log('✅ COMANDO SELEÇÃO DETECTADO:', cmd);

        if (!canRun('selecionarArquivo', 2000)) return true;

        // Executar a seleção de arquivo
        abrirSeletor();
        return true;
      }
    }

    return false;
  }

  // ✅ CORREÇÃO: Adicionar função para processar conversão genérica - MAIS PERMISSIVA
  function processarComandoConversaoGenerica(fraseRaw) {
    if (!fraseRaw) return false;

    const f = norm(fraseRaw);

    // Comandos de conversão genérica (sem especificar gênero) - MAIS PERMISSIVO
    const comandosConversao = [
      "converter", "iniciar conversao", "fazer conversao", "comecar conversao", "começar conversao",
      "convert", "start conversion", "begin conversion", "run conversion",
      "convertir", "iniciar conversion", "empezar la conversion", "realizar conversion"
    ];

    // 🔥 CORREÇÃO: Verificação mais permissiva
    for (const cmd of comandosConversao) {
      const cmdNorm = norm(cmd);

      // Verificação mais flexível - permite comandos parciais
      if (f.includes(cmdNorm) || sim(f, cmdNorm) >= 0.7) {
        console.log('✅ COMANDO CONVERSÃO GENÉRICA DETECTADO:', cmd, '- Frase:', fraseRaw);

        // 🔥 CORREÇÃO CRÍTICA: Verificar se há arquivo selecionado
        if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
          notificarComNarracao('Selecione um arquivo primeiro para converter.', {
            tipo: 'warn',
            duracao: 4000
          });
          return true; // Retorna true para indicar que o comando foi reconhecido
        }

        if (!canRun('converterGenerico', 2500)) return true;

        console.log('🎯 Iniciando conversão do arquivo:', fileInput.files[0].name);

        // Iniciar conversão sem especificar gênero
        return converterPorVoz(fileInput.files[0], null);
      }
    }

    return false;
  }

  // ✅ MODIFICADO: Função para validar arquivo (agora inclui tamanho)
  function validarArquivo(arquivo) {
    if (!arquivo) return false;

    // Tipos MIME permitidos
    const tiposPermitidos = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];

    // Extensões permitidas
    const extensoesPermitidas = [
      '.pdf', '.doc', '.docx', '.txt', '.ppt', '.pptx', '.xls', '.xlsx'
    ];

    // Verificar tipo MIME
    const tipoValido = tiposPermitidos.includes(arquivo.type);

    // Verificar extensão
    const nomeArquivo = arquivo.name.toLowerCase();
    const extensaoValida = extensoesPermitidas.some(ext => nomeArquivo.endsWith(ext));

    // ✅ ADICIONADO: Verificar tamanho
    const tamanhoValido = arquivo.size <= LIMITE_TAMANHO_ARQUIVO;

    const isValid = (tipoValido || extensaoValida) && tamanhoValido;

    console.log('🔍 Validação do arquivo:', {
      nome: arquivo.name,
      tipoMIME: arquivo.type,
      tipoValido: tipoValido,
      extensaoValida: extensaoValida,
      tamanhoValido: tamanhoValido,
      tamanhoMB: (arquivo.size / (1024 * 1024)).toFixed(1),
      resultado: isValid
    });

    return isValid;
  }

  // ✅ MODIFICADO: Inicializar validação de arquivo com verificação de tamanho
  function inicializarValidacaoArquivoComNarracao() {
    if (!fileInput) return;

    fileInput.addEventListener('change', function (e) {
      const arquivo = e.target.files[0];
      if (!arquivo) return;

      console.log('📁 Arquivo selecionado:', arquivo.name, 'Tipo:', arquivo.type, 'Tamanho:', arquivo.size);

      // Validar arquivo (agora inclui tamanho)
      const isValid = validarArquivo(arquivo);

      if (isValid) {
        // ✅ ADICIONADO: Verificar tamanho mesmo para arquivos válidos
        const validacaoTamanho = validarTamanhoArquivo(arquivo);

        notificarComNarracao(`Arquivo validado com sucesso! ${validacaoTamanho.mensagem}`, {
          tipo: 'success',
          duracao: 4000,
          narracao: true
        });
      } else {
        // ✅ ADICIONADO: Verificar se o erro é por tamanho
        const validacaoTamanho = validarTamanhoArquivo(arquivo);

        if (!validacaoTamanho.valido) {
          // Erro específico de tamanho
          narrarErroTamanhoArquivo(arquivo.name, validacaoTamanho.tamanhoMB);
        } else {
          // Erro de formato
          notificarComNarracao(`Arquivo "${arquivo.name}" não suportado.`, {
            tipo: 'error',
            duracao: 5000,
            narracao: true
          });
        }
      }
    });
  }

  // ✅ CORREÇÃO: Função unificada para comandos restantes (REMOVER comandos de menu)
  function processarComandosRestantes(frase) {
    // 🔥 REMOVIDO: Comandos de menu (agora têm função própria)

    if (processarComandoRemocao(frase)) return true;

    if (matchesLoose(frase, COMMANDS.baixar)) {
      acionarDownloadPorVoz();
      return true;
    }
    if (matchesLoose(frase, COMMANDS.ouvir)) {
      playerPlay();
      return true;
    }
    if (matchesLoose(frase, COMMANDS.pausar)) {
      playerPause();
      return true;
    }
    if (matchesLoose(frase, COMMANDS.avancar)) {
      playerSeek(+10);
      return true;
    }
    if (matchesLoose(frase, COMMANDS.voltar)) {
      playerSeek(-10);
      return true;
    }
    if (matchesLoose(frase, COMMANDS.volMais)) {
      playerVolume(+0.1);
      return true;
    }
    if (matchesLoose(frase, COMMANDS.volMenos)) {
      playerVolume(-0.1);
      return true;
    }
    if (matchesLoose(frase, COMMANDS.mutar)) {
      playerMute();
      return true;
    }
    if (matchesLoose(frase, COMMANDS.desmutar)) {
      playerUnmute();
      return true;
    }

    return false;
  }
  // ✅ FUNÇÃO COMPLETA: Processar TODOS os comandos via COMMANDS
  async function processarComandoViaCOMMANDS(frase) {
    console.log('🔄 Processando via COMMANDS:', frase);

    // ✅ COMANDOS DE CONTROLE DE ÁUDIO - CORRIGIDOS
    if (matchesLoose(frase, COMMANDS.mutar)) {
      console.log('✅ COMANDO SILENCIAR/MUTAR detectado via COMMANDS');
      if (!canRun('mutar', 2000)) return true;
      playerMute();
      notificarComNarracao('Áudio silenciado', {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }

    if (matchesLoose(frase, COMMANDS.desmutar)) {
      console.log('✅ COMANDO DESMUTAR detectado via COMMANDS');
      if (!canRun('desmutar', 2000)) return true;
      playerUnmute();
      notificarComNarracao('Som ativado', {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }

    // ✅ COMANDOS DE VOLUME - DETECÇÃO CORRIGIDA
    const fraseLower = frase.toLowerCase();
    if ((matchesLoose(frase, COMMANDS.volMais) || fraseLower.includes('aumentar')) && !fraseLower.includes('diminuir')) {
      console.log('✅ COMANDO AUMENTAR VOLUME detectado via COMMANDS');
      if (!canRun('volMais', 1500)) return true;

      const volumeAntes = Math.round(getCurrentVolume() * 100);
      const novoVolume = aumentarVolume();
      const volumeDepois = Math.round(novoVolume * 100);

      notificarComNarracao(`Volume aumentado de ${volumeAntes}% para ${volumeDepois}%`, {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }

    if ((matchesLoose(frase, COMMANDS.volMenos) || fraseLower.includes('diminuir')) && !fraseLower.includes('aumentar')) {
      console.log('✅ COMANDO DIMINUIR VOLUME detectado via COMMANDS');
      if (!canRun('volMenos', 1500)) return true;

      const volumeAntes = Math.round(getCurrentVolume() * 100);
      const novoVolume = diminuirVolume();
      const volumeDepois = Math.round(novoVolume * 100);

      notificarComNarracao(`Volume diminuído de ${volumeAntes}% para ${volumeDepois}%`, {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }

    // ✅ COMANDOS DE REPRODUÇÃO
    if (matchesLoose(frase, COMMANDS.ouvir)) {
      console.log('✅ COMANDO OUVIR detectado via COMMANDS');
      if (!canRun('ouvir', 2000)) return true;
      const resultado = await playerPlay();
      if (resultado) {
        notificarComNarracao('Reproduzindo áudio', {
          tipo: 'info',
          duracao: 2000
        });
      }
      return resultado;
    }

    if (matchesLoose(frase, COMMANDS.pausar)) {
      console.log('✅ COMANDO PAUSAR detectado via COMMANDS');
      if (!canRun('pausar', 2000)) return true;
      const resultado = playerPause();
      if (resultado) {
        notificarComNarracao('Áudio pausado', {
          tipo: 'info',
          duracao: 2000
        });
      }
      return resultado;
    }

    if (matchesLoose(frase, COMMANDS.avancar)) {
      console.log('✅ COMANDO AVANÇAR detectado via COMMANDS');
      if (!canRun('avancar', 1500)) return true;
      playerSeek(+10);
      notificarComNarracao('Avançado 10 segundos', {
        tipo: 'info',
        duracao: 1500
      });
      return true;
    }

    if (matchesLoose(frase, COMMANDS.voltar)) {
      console.log('✅ COMANDO VOLTAR detectado via COMMANDS');
      if (!canRun('voltar', 1500)) return true;
      playerSeek(-10);
      notificarComNarracao('Retrocedido 10 segundos', {
        tipo: 'info',
        duracao: 1500
      });
      return true;
    }

    // ✅ COMANDOS PRINCIPAIS
    if (matchesLoose(frase, COMMANDS.selecionar)) {
      console.log('✅ COMANDO SELECIONAR detectado via COMMANDS');
      if (!canRun('selecionarArquivo', 2000)) return true;
      abrirSeletor();
      notificarComNarracao('Selecione um arquivo para conversão.', {
        tipo: 'info',
        duracao: 2000
      });
      return true;
    }

    if (matchesLoose(frase, COMMANDS.converter)) {
      console.log('✅ COMANDO CONVERTER detectado via COMMANDS');
      if (!canRun('converter', 2500)) return true;

      if (!fileInput?.files?.length) {
        notificarComNarracao('Selecione um arquivo primeiro para converter.', {
          tipo: 'warn',
          duracao: 4000
        });
        return true;
      }

      /*       notificarComNarracao('Iniciando conversão...', {
              tipo: 'info',
              duracao: 2000
            }); */
      return converterPorVoz(fileInput.files[0], null);
    }

    if (matchesLoose(frase, COMMANDS.baixar)) {
      console.log('✅ COMANDO BAIXAR detectado via COMMANDS');

      // ✅ COOLDOWN MAIS CURTO para download
      if (!canRun('baixar', 800)) return true;

      // Verificar se há áudio para baixar
      const url = (linkDownload?.getAttribute?.('href') || linkDownload?.dataset?.url || ultimoAudioUrl || '').trim();
      if (!url) {
        notificarComNarracao('Ainda não há áudio convertido para baixar.', {
          tipo: 'warn',
          duracao: 4000
        });
        return true;
      }

      const filename = (linkDownload?.getAttribute?.('download') || linkDownload?.dataset?.filename || ultimoNomeArquivo || 'audio-convertido.mp3');

      console.log('📥 Iniciando download:', { url, filename });

      try {
        dispararDownload(url, filename);
        notificarComNarracao('Download do áudio iniciado.', {
          tipo: 'success',
          duracao: 3000
        });
        return true;
      } catch (error) {
        console.error('Erro no download:', error);
        notificarComNarracao('Erro ao iniciar o download.', {
          tipo: 'error',
          duracao: 4000
        });
        return true;
      }
    }

    if (matchesLoose(frase, COMMANDS.remover)) {
      console.log('✅ COMANDO REMOVER detectado via COMMANDS');
      if (!canRun('removerAnexo', 2000)) return true;

      // Verificar se há algo para remover
      if (!fileInput?.files?.length && !temAudioNoPlayer()) {
        notificarComNarracao('Nenhum arquivo ou áudio para remover.', {
          tipo: 'info',
          duracao: 3000
        });
        return true;
      }

      const resultado = limparAnexo();
      notificarComNarracao('Arquivo removido com sucesso.', {
        tipo: 'success',
        duracao: 3000
      });
      return resultado;
    }

    // ✅ COMANDOS DE GÊNERO SIMPLES
    if (matchesLoose(frase, COMMANDS.convFem)) {
      console.log('✅ COMANDO VOZ FEMININA detectado via COMMANDS');
      if (!canRun('generoFeminino', 2000)) return true;
      setPreferredGender('Female');
      notificarComNarracao('Voz feminina selecionada. Diga "converter" para iniciar.', {
        tipo: 'success',
        duracao: 4000
      });
      return true;
    }

    if (matchesLoose(frase, COMMANDS.convMasc)) {
      console.log('✅ COMANDO VOZ MASCULINA detectado via COMMANDS');
      if (!canRun('generoMasculino', 2000)) return true;
      setPreferredGender('Male');
      notificarComNarracao('Voz masculina selecionada. Diga "converter" para iniciar.', {
        tipo: 'success',
        duracao: 4000
      });
      return true;
    }

    // ✅ COMANDOS DE CONVERSÃO COM GÊNERO ESPECÍFICO
    if (matchesLoose(frase, ["converter na voz masculina", "converter com voz masculina", "converter voz masculina"])) {
      console.log('✅ COMANDO CONVERTER MASCULINO detectado via COMMANDS');
      if (!canRun('converterMasculino', 2500)) return true;

      if (!fileInput?.files?.length) {
        notificarComNarracao('Selecione um arquivo para converter na voz masculina.', {
          tipo: 'warn',
          duracao: 4000
        });
        return true;
      }

      setPreferredGender('Male');
      notificarComNarracao('Convertendo na voz masculina...', {
        tipo: 'info',
        duracao: 2000
      });
      return converterPorVoz(fileInput.files[0], 'Male');
    }

    if (matchesLoose(frase, ["converter na voz feminina", "converter com voz feminina", "converter voz feminina"])) {
      console.log('✅ COMANDO CONVERTER FEMININO detectado via COMMANDS');
      if (!canRun('converterFeminino', 2500)) return true;

      if (!fileInput?.files?.length) {
        notificarComNarracao('Selecione um arquivo para converter na voz feminina.', {
          tipo: 'warn',
          duracao: 4000
        });
        return true;
      }

      setPreferredGender('Female');
      notificarComNarracao('Convertendo na voz feminina...', {
        tipo: 'info',
        duracao: 2000
      });
      return converterPorVoz(fileInput.files[0], 'Female');
    }

    // ✅ COMANDOS DE REPETIÇÃO - DETECÇÃO CORRIGIDA
    const comandosDesativar = ['desativar', 'desligar', 'parar', 'sair'];
    const comandosAtivar = ['ativar', 'ligar', 'iniciar'];

    const ehDesativar = comandosDesativar.some(cmd => fraseLower.includes(cmd));
    const ehAtivar = comandosAtivar.some(cmd => fraseLower.includes(cmd));
    const ehRepeticao = fraseLower.includes('repet') || fraseLower.includes('repeat');

    if (ehRepeticao) {
      if (ehDesativar && !ehAtivar) {
        console.log('✅ COMANDO DESATIVAR REPETIÇÃO detectado (lógica específica)');
        if (!canRun('desativarRepetir', 2000)) return true;
        return desativarModoRepetir();
      }

      if (ehAtivar && !ehDesativar) {
        console.log('✅ COMANDO ATIVAR REPETIÇÃO detectado (lógica específica)');
        if (!canRun('ativarRepetir', 2000)) return true;
        return ativarModoRepetir();
      }
    }

    // Fallback para matchesLoose
    if (matchesLoose(frase, COMMANDS.desativarRepetir) && !fraseLower.includes('ativar')) {
      console.log('✅ COMANDO DESATIVAR REPETIÇÃO detectado via COMMANDS (fallback)');
      if (!canRun('desativarRepetir', 2000)) return true;
      return desativarModoRepetir();
    }

    if (matchesLoose(frase, COMMANDS.ativarRepetir) && !fraseLower.includes('desativar')) {
      console.log('✅ COMANDO ATIVAR REPETIÇÃO detectado via COMMANDS (fallback)');
      if (!canRun('ativarRepetir', 2000)) return true;
      return ativarModoRepetir();
    }

    // ✅ COMANDOS DE MENU
    if (matchesLoose(frase, COMMANDS.abrirMenu)) {
      console.log('✅ COMANDO ABRIR MENU detectado via COMMANDS');
      if (!canRun('abrirMenu', 2000)) return true;
      return abrirMenuA11y();
    }

    if (matchesLoose(frase, COMMANDS.fecharMenu)) {
      console.log('✅ COMANDO FECHAR MENU detectado via COMMANDS');
      if (!canRun('fecharMenu', 2000)) return true;
      return fecharMenuA11y();
    }

    // ✅ COMANDOS DE TEMA
    if (matchesLoose(frase, COMMANDS.temaEscuro)) {
      console.log('✅ COMANDO TEMA ESCURO detectado via COMMANDS');
      if (!canRun('temaEscuro', 2000)) return true;
      return ativarTemaEscuro();
    }

    if (matchesLoose(frase, COMMANDS.temaClaro)) {
      console.log('✅ COMANDO TEMA CLARO detectado via COMMANDS');
      if (!canRun('temaClaro', 2000)) return true;
      return ativarTemaClaro();
    }

    // ✅ COMANDOS DE VALIDAÇÃO
    if (matchesLoose(frase, COMMANDS.validarTamanho)) {
      console.log('✅ COMANDO VALIDAR TAMANHO detectado via COMMANDS');
      if (!canRun('validarTamanho', 2000)) return true;
      return validarArquivoAtual();
    }

    // ✅ COMANDOS DE LEITOR DE TELA
    if (matchesLoose(frase, COMMANDS.ativarLeitor)) {
      console.log('✅ COMANDO ATIVAR LEITOR detectado via COMMANDS');
      if (!canRun('ativarLeitor', 3000)) return true;
      return ativarLeitorTela();
    }

    if (matchesLoose(frase, COMMANDS.desativarLeitor)) {
      console.log('✅ COMANDO DESATIVAR LEITOR detectado via COMMANDS');
      if (!canRun('desativarLeitor', 3000)) return true;
      return desativarLeitorTela();
    }

    console.log('❌ Nenhum comando do COMMANDS encontrado');
    return false;
  }

  // ✅ CORREÇÃO: Função unificada de processamento com correção de comandos cortados E ORDEM CORRIGIDA
  async function processarComandoUnificado(fraseRaw) {
    if (!fraseRaw?.trim()) return;

    let fclean = fraseRaw.trim();
    console.log('🎯 COMANDO ORIGINAL:', fclean);

    // 🔥 ADICIONAR DEBUG AQUI
    debugCommands(fclean);

    // 🔥 CORREÇÃO: Aplicar correção de comandos cortados
    const comandoCorrigido = corrigirComandoCortado(fclean);
    if (comandoCorrigido !== fclean) {
      console.log(`🔧 Comando corrigido: "${fclean}" -> "${comandoCorrigido}"`);
      fclean = comandoCorrigido;
    }

    // 🔥 VALIDAÇÃO: Verificar comprimento mínimo
    if (!validarComprimentoComando(fclean)) {
      // Tentar detecção por contexto para comandos curtos
      const comandoContextual = detectarComandoPorContexto(fclean);
      if (comandoContextual) {
        console.log(`🎯 Comando contextual detectado: "${fclean}" -> "${comandoContextual}"`);
        fclean = comandoContextual;
      } else {
        console.log(`❌ Comando muito curto ignorado: "${fclean}"`);

        // Não mostrar erro para comandos muito curtos (provavelmente cortados)
        if (fclean.length >= 2) {
          notificarComNarracao('Comando incompleto detectado. Tente novamente.', {
            tipo: 'warn',
            duracao: 3000
          });
        }
        return;
      }
    }

    // 🔥 PREVENÇÃO DE DUPLICAÇÃO - Verificar se já processou este comando
    if (comandoJaProcessado(fclean)) {
      return;
    }

    const now = Date.now();
    if (fclean === lastTranscript && (now - lastTranscriptTs) < 2000) {
      console.log('⏭️ Comando duplicado recente, ignorando');
      return;
    }

    lastTranscript = fclean;
    lastTranscriptTs = now;

    console.log('🎯 PROCESSANDO COMANDO:', `"${fraseRaw}" -> "${fclean}"`);

    // ✅ CORREÇÃO CRÍTICA: ORDEM REORGANIZADA - COMANDOS ESPECÍFICOS PRIMEIRO
    const processado =
      await processarComandoLeitorTela(fclean) ||            // 🔥 MOVER PARA BAIXO
      await processarComandoGeneroComConversao(fclean) ||
      await processarComandoViaCOMMANDS(fclean) ||           // ✅ NOVA FUNÇÃO - PRIMEIRO!
      await processarComandoConversaoGenerica(fclean) ||
      await processarComandoRepeticao(fclean) ||
      await processarComandoGeneroDireto(fclean) ||
      await processarComandoTema(fclean) ||
      await processarComandoSelecao(fclean) ||
      await processarComandoValidarTamanho(fclean) ||
      await processarComandoGeneroSimples(fclean) ||
      await processarComandoMenuAcessibilidade(fclean);

    // ✅ CORREÇÃO CRÍTICA: Verificar se algum comando foi realmente processado
    if (processado === true) {
      console.log('✅ Comando executado com sucesso:', fclean);
      return;
    }

    if (!processado) {
      // 🔥 CORREÇÃO FINAL: Tentar detecção mais agressiva para comandos curtos
      if (fclean.length <= 5) {
        const comandoFallback = tentarDeteccaoFallback(fclean);
        if (comandoFallback) {
          console.log(`🔄 Fallback: "${fclean}" -> "${comandoFallback}"`);
          await processarComandoUnificado(comandoFallback);
          return;
        }
      }

      if (fclean.length >= 3) {
        console.log('❌ Comando não reconhecido após todas as verificações');
        notificarComNarracao(`Comando não reconhecido: "${fraseRaw}"`, {
          tipo: 'warn',
          duracao: 3000
        });
      }
    }
  }

  // ✅ CORREÇÃO: Substituir a função processarComando original
  function processarComando(fraseRaw) {
    return processarComandoUnificado(fraseRaw);
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;

  // ✅ MELHORIA: Atualizar a função de reconhecimento para lidar melhor com comandos cortados
  function inicializarReconhecimento() {
    if (!SR) {
      console.warn('Web Speech API não suportada');
      return null;
    }

    try {
      recognition = new SR();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'pt-BR';
      recognition.maxAlternatives = 3;

      let ultimoInterim = '';
      let timeoutFinal = null;

      recognition.onstart = function () {
        falarBtn?.setAttribute('aria-pressed', 'true');
        notificarComNarracao('Ouvindo... Diga um comando.', {
          tipo: 'info',
          duracao: 4000
        });
      };

      recognition.onresult = function (event) {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        // ✅ CORREÇÃO: Função de detecção de ruído menos agressiva
        const ehRuido = (t) => {
          if (!t) return true;

          const texto = t.toLowerCase().trim();

          // Sons muito curtos e sem significado
          if (texto.length < 2) return true;

          // Padrões de ruído comum
          const padroesRuido = [
            /^[ahm]{1,3}$/i,           // "ah", "hm", "mmm"
            /^[aeiou]{1,4}$/i,         // só vogais
            /^\d+$/                    // só números
          ];

          // Verificar se é um padrão de ruído
          for (const padrao of padroesRuido) {
            if (padrao.test(texto)) {
              console.log('🔇 Ruído detectado:', texto);
              return true;
            }
          }

          // Comandos de uma palavra NÃO são ruído se forem comandos conhecidos
          const comandosUmaPalavra = [
            'converter', 'convert', 'baixar', 'download', 'ouvir', 'play',
            'pausar', 'pause', 'parar', 'stop', 'selecionar', 'select',
            'abrir', 'open', 'fechar', 'close', 'menu', 'feminina', 'feminino',
            'masculina', 'masculino', 'mulher', 'homem', 'repetir', 'repeat'
          ];

          if (texto.split(' ').length === 1) {
            const ehComandoValido = comandosUmaPalavra.some(cmd =>
              norm(texto).includes(norm(cmd)) || sim(texto, cmd) >= 0.7
            );

            if (ehComandoValido) {
              console.log('✅ Palavra única válida (comando):', texto);
              return false; // NÃO é ruído
            }
          }

          return false;
        };

        // 🔥 CORREÇÃO CRÍTICA: Processar os resultados
        const limpar = (txt) =>
          txt.toLowerCase().trim()
            .replace(/[^a-zà-ú0-9\s]/gi, '')
            .replace(/\s+/g, ' ');

        const finalLimpo = limpar(finalTranscript);
        const interimLimpo = limpar(interimTranscript);

        // 🚫 NADA falado → ignorar
        if (ehRuido(finalLimpo) && ehRuido(interimLimpo)) {
          console.log('🔇 Ruído ou silêncio ignorado:', finalLimpo || interimLimpo);
          return;
        }

        if (finalLimpo) {
          console.log('🎤 Final:', finalLimpo);
          processarComandoUnificado(finalLimpo);
        } else if (interimLimpo.length >= 3) {
          // só processa intermediário se tiver conteúdo real
          console.log('⏳ Intermediário relevante:', interimLimpo);
        }
      }; // 🔥 FECHAR a função onresult

      recognition.onerror = function (event) {
        if (timeoutFinal) clearTimeout(timeoutFinal);

        falarBtn?.setAttribute('aria-pressed', 'false');
        falarBtn.disabled = false;

        const error = event.error;
        if (error === 'not-allowed') {
          notificarComNarracao('Permissão de microfone negada.', {
            tipo: 'error',
            duracao: 5000
          });
        } else if (error === 'no-speech') {
          notificarComNarracao('Nenhuma fala detectada.', {
            tipo: 'info',
            duracao: 3000
          });
        } else {
          notificarComNarracao(`Erro: ${error}`, {
            tipo: 'error',
            duracao: 3000
          });
        }
      };

      recognition.onend = function () {
        if (timeoutFinal) clearTimeout(timeoutFinal);

        falarBtn?.setAttribute('aria-pressed', 'false');
        falarBtn.disabled = false;
      };

      return recognition;
    } catch (error) {
      console.error('Erro ao inicializar reconhecimento:', error);
      return null;
    }
  } // 🔥 FECHAR a função inicializarReconhecimento

  falarBtn?.addEventListener('click', async function () {
    if (!SR) {
      notificarComNarracao('Seu navegador não suporta reconhecimento de voz.', {
        tipo: 'error',
        duracao: 5000
      });
      return;
    }

    if (!recognition) {
      recognition = inicializarReconhecimento();
      if (!recognition) return;
    }

    falarBtn.disabled = true;

    try {
      recognition.start();

      setTimeout(() => {
        if (falarBtn.disabled) {
          falarBtn.disabled = false;
          falarBtn?.setAttribute('aria-pressed', 'false');
        }
      }, 10000);

    } catch (error) {
      console.error('Erro ao iniciar reconhecimento:', error);
      falarBtn.disabled = false;
      falarBtn?.setAttribute('aria-pressed', 'false');
      notificarComNarracao('Erro ao acessar o microfone.', {
        tipo: 'error',
        duracao: 3000
      });
    }
  });

  // ✅ INICIALIZAÇÃO: Garantir que o sistema de tema existe
  document.addEventListener('DOMContentLoaded', function () {
    recognition = inicializarReconhecimento();

    // ✅ CORREÇÃO: Inicializar o botão repetir quando o DOM estiver pronto
    setTimeout(() => {
      inicializarBotaoRepetir();
    }, 1000);

    // ✅ MODIFICADO: Inicializar validação de arquivo com verificação de tamanho
    inicializarValidacaoArquivoComNarracao();

    // Se o sistema de tema não existir, criar um básico
    if (typeof window.AcessiDocTheme === 'undefined') {
      console.log('🎨 Inicializando sistema de tema básico...');

      window.AcessiDocTheme = {
        getCurrentTheme: function () {
          const savedTheme = localStorage.getItem('acessidoc-theme');
          if (savedTheme) return savedTheme;

          if (document.body.classList.contains('theme-dark')) return 'dark';
          if (document.body.classList.contains('theme-light')) return 'light';

          if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
          }

          return 'light';
        },

        setLight: function () {
          document.body.classList.remove('theme-dark');
          document.body.classList.add('theme-light');
          document.documentElement.setAttribute('data-theme', 'light');
          localStorage.setItem('acessidoc-theme', 'light');
          console.log('🎨 Tema claro ativado');
        },

        setDark: function () {
          document.body.classList.remove('theme-light');
          document.body.classList.add('theme-dark');
          document.documentElement.setAttribute('data-theme', 'dark');
          localStorage.setItem('acessidoc-theme', 'dark');
          console.log('🎨 Tema escuro ativado');
        }
      };
    }

    // ✅ ADICIONAR: Comando de debug
    adicionarComandoDebug();

    // ✅ ADICIONAR: Debug temporário do tema
    setTimeout(() => {
      console.log('🔍 INICIANDO DEBUG DO TEMA...');
      debugTemaCompleto();
    }, 2000);
  });

  if (linkDownload && (linkDownload.tagName || '').toLowerCase() !== 'a') {
    linkDownload.addEventListener('click', (e) => {
      e.preventDefault();
      const url = (linkDownload.dataset.url || '').trim() || (ultimoAudioUrl || '').trim();
      const filename = (linkDownload.dataset.filename || '').trim() || (ultimoNomeArquivo || 'audio.mp3');
      if (!url) {
        notificarComNarracao('Ainda não há áudio para baixar.', {
          tipo: 'warn',
          duracao: 3000
        });
        return;
      }
      dispararDownload(url, filename);
    });
  }

  if (linkDownload && 'MutationObserver' in window) {
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'attributes' && m.attributeName === 'href') {
          const href = linkDownload.getAttribute('href') || '';
          if (href) {
            ultimoAudioUrl = href;
            const label = (nomeAudio?.textContent || '').trim();
            if (label) ultimoNomeArquivo = (label.replace(/\.[^.]+$/, '') || 'audio') + '.mp3';
          }
        }
      }
    });
    obs.observe(linkDownload, { attributes: true, attributeFilter: ['href'] });
  }

  audioEl?.addEventListener('loadedmetadata', () => {
    if (audioSrc?.src) {
      ultimoAudioUrl = audioSrc.src;
    }
  });

  // Event listener para o término do áudio - versão melhorada
  audioEl?.addEventListener('ended', () => {
    if (audioEl.loop && modoRepetirAtivo) {
      setTimeout(() => {
        audioEl.currentTime = 0;
        audioEl.play().catch(e => {
          console.warn('Erro ao reiniciar áudio no modo repetir:', e);
        });
      }, 300);
    }
  });

  // ✅ CORREÇÃO: Sincronizar estado do botão repetir quando o áudio for carregado
  audioEl?.addEventListener('loadeddata', () => {
    sincronizarEstadoBotaoRepetir();
  });

  window.voiceControl_convert = (file) => converterPorVoz(file);

})();