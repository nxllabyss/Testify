/* ============================================================
   TESTIFY — SETTINGS PAGE
   Theme, language, toggles, data management
   ============================================================ */

window.SettingsPage = (function() {
  'use strict';

  function init() {
    Router.onShow('settings', onShow);
    bindControls();
  }

  function onShow() {
    syncUI();
  }

  function syncUI() {
    const s = Store.get('settings');

    const themeSelect = document.getElementById('settings-theme');
    const langSelect  = document.getElementById('settings-lang');
    const animToggle  = document.getElementById('settings-animations');
    const shuffleQ    = document.getElementById('settings-shuffle-q');
    const shuffleA    = document.getElementById('settings-shuffle-a');
    const autoSave    = document.getElementById('settings-autosave');
    const sound       = document.getElementById('settings-sound');

    if (themeSelect) themeSelect.value = s.theme || 'dark-purple';
    if (langSelect)  langSelect.value  = s.lang  || 'en';
    if (animToggle)  animToggle.checked = s.animations !== false;
    if (shuffleQ)    shuffleQ.checked   = s.shuffleQuestions !== false;
    if (shuffleA)    shuffleA.checked   = s.shuffleAnswers !== false;
    if (autoSave)    autoSave.checked   = s.autoSave !== false;
    if (sound)       sound.checked      = s.sound !== false;

    // Sync config too
    const cfg = Store.get('config');
    if (shuffleQ) shuffleQ.checked = cfg.shuffleQuestions !== false;
    if (shuffleA) shuffleA.checked = cfg.shuffleAnswers !== false;
  }

  function bindControls() {
    const themeSelect = document.getElementById('settings-theme');
    const langSelect  = document.getElementById('settings-lang');
    const animToggle  = document.getElementById('settings-animations');
    const shuffleQ    = document.getElementById('settings-shuffle-q');
    const shuffleA    = document.getElementById('settings-shuffle-a');
    const autoSave    = document.getElementById('settings-autosave');
    const sound       = document.getElementById('settings-sound');
    const clearBtn    = document.getElementById('btn-clear-data');

    if (themeSelect) {
      themeSelect.addEventListener('change', () => {
        App.setTheme(themeSelect.value);
      });
    }

    if (langSelect) {
      langSelect.addEventListener('change', () => {
        App.setLang(langSelect.value);
      });
    }

    if (animToggle) {
      animToggle.addEventListener('change', () => {
        Store.update('settings', { animations: animToggle.checked });
        document.documentElement.style.setProperty(
          '--anim-scale', animToggle.checked ? '1' : '0'
        );
      });
    }

    if (shuffleQ) {
      shuffleQ.addEventListener('change', () => {
        Store.update('settings', { shuffleQuestions: shuffleQ.checked });
        Store.update('config', { shuffleQuestions: shuffleQ.checked });
        // Sync config page toggle
        const cToggle = document.getElementById('toggle-shuffle-q');
        if (cToggle) cToggle.checked = shuffleQ.checked;
      });
    }

    if (shuffleA) {
      shuffleA.addEventListener('change', () => {
        Store.update('settings', { shuffleAnswers: shuffleA.checked });
        Store.update('config', { shuffleAnswers: shuffleA.checked });
        const cToggle = document.getElementById('toggle-shuffle-a');
        if (cToggle) cToggle.checked = shuffleA.checked;
      });
    }

    if (autoSave) {
      autoSave.addEventListener('change', () => {
        Store.update('settings', { autoSave: autoSave.checked });
      });
    }

    if (sound) {
      sound.addEventListener('change', () => {
        Store.update('settings', { sound: sound.checked });
        Audio.setEnabled(sound.checked);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        Confirm.show({
          icon: '🗑️',
          title: window.t('confirm.clearTitle'),
          body: window.t('confirm.clearBody'),
          yesLabel: window.t('confirm.yes'),
          noLabel: window.t('confirm.no'),
          onYes: () => {
            Store.reset();
            document.getElementById('app-header').classList.add('hidden');
            Toast.show(window.t('toast.cleared'), 'success');
            Router.go('home');
          }
        });
      });
    }
  }

  return { init };
})();
