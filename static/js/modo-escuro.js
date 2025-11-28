(function () {
  const trocarTema = document.getElementById('trocarTema');
  const slider = document.querySelector('.cabecalho-tema-slider');
  const html = document.documentElement;


  const THEME_STORAGE_KEY = 'acessidoc_theme_mode';

  /**
   * Aplica o tema no documento
   * @param {string} theme - 'light' ou 'dark'
   */
  function applyTheme(theme) {
    if (theme === 'dark') {
      html.setAttribute('data-theme', 'dark');
      html.style.colorScheme = 'dark';

      if (trocarTema) {
        trocarTema.classList.add('active');
      }
      if (slider) {
        slider.textContent = '🌙';
      }
    } else {
      html.removeAttribute('data-theme');
      html.style.colorScheme = 'light';

      if (trocarTema) {
        trocarTema.classList.remove('active');
      }
      if (slider) {
        slider.textContent = '☀️';
      }
    }
  }

  function loadSavedTheme() {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);

      if (savedTheme === 'dark') {
        applyTheme('dark');
      } else {
        applyTheme('light');
      }
    } catch (e) {
      console.warn('Não foi possível carregar o tema salvo:', e);
      applyTheme('light');
    }
  }

  /**
   * Salva o tema no localStorage
   * @param {string} theme - 'light' ou 'dark'
   */
  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (e) {
      console.warn('Não foi possível salvar o tema:', e);
    }
  }

  function toggleTheme() {
    const currentTheme = html.getAttribute('data-theme');

    if (currentTheme === 'dark') {
      applyTheme('light');
      saveTheme('light');
    } else {
      applyTheme('dark');
      saveTheme('dark');
    }
  }

  loadSavedTheme();
  if (trocarTema) {
    trocarTema.addEventListener('click', toggleTheme);

    trocarTema.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleTheme();
      }
    });
  }

  window.AcessiDocTheme = {
    toggle: toggleTheme,
    setLight: function () {
      applyTheme('light');
      saveTheme('light');
    },
    setDark: function () {
      applyTheme('dark');
      saveTheme('dark');
    },
    getCurrent: function () {
      return html.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }
  };
})();