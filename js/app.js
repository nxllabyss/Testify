/* ============================================================
   TESTIFY — APP.JS
   Main orchestrator: init, navigation, theme, lang, shortcuts
   ============================================================ */

(function() {
  'use strict';

  // ── Init ──────────────────────────────────────────────────
  function init() {
    applyStoredSettings();
    Router.init();
    UploadPage.init();
    ValidationPage.init();
    SettingsPage.init();
    SectionPage.init();
    QuizPage.init();
    ResultsPage.init();
    AboutPage.init();
    initHeader();
    initGlobalNav();
    initFullscreen();
    initKeyboardShortcuts();
    initModals();
    applyTranslations();
    checkSavedProgress();
  }

  // ── Apply stored settings on boot ─────────────────────────
  function applyStoredSettings() {
    const s = Store.get('settings');
    document.documentElement.setAttribute('data-theme', s.theme || 'dark-purple');
    document.documentElement.setAttribute('data-lang', s.lang || 'en');

    // Sync header pickers
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === s.lang);
    });
    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.theme === s.theme);
    });
  }

  // ── Header ────────────────────────────────────────────────
  function initHeader() {
    // Lang picker
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => setLang(btn.dataset.lang));
    });

    // Theme picker
    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme));
    });
  }

  function setLang(lang) {
    document.documentElement.setAttribute('data-lang', lang);
    Store.update('settings', { lang });
    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
    applyTranslations();
    // Sync settings page select
    const sel = document.getElementById('settings-lang');
    if (sel) sel.value = lang;
    // Refresh current page if it has dynamic content
    Router.refresh();
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    Store.update('settings', { theme });
    document.querySelectorAll('.theme-btn').forEach(b => b.classList.toggle('active', b.dataset.theme === theme));
    // Sync settings page select
    const sel = document.getElementById('settings-theme');
    if (sel) sel.value = theme;
  }

  // ── Global nav (data-nav buttons) ─────────────────────────
  function initGlobalNav() {
    document.addEventListener('click', e => {
      const target = e.target.closest('[data-nav]');
      if (!target) return;
      const page = target.dataset.nav;
      if (page) Router.go(page);
    });
  }

  // ── Fullscreen ─────────────────────────────────────────────
  function initFullscreen() {
    const btn = document.getElementById('fullscreen-btn');
    if (!btn) return;
    btn.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', updateFullscreenBtn);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function updateFullscreenBtn() {
    const btn = document.getElementById('fullscreen-btn');
    if (btn) btn.textContent = document.fullscreenElement ? '⛶' : '⛶';
  }

  // ── Keyboard Shortcuts ─────────────────────────────────────
  function initKeyboardShortcuts() {
    document.addEventListener('keydown', e => {
      const active = Router.current();

      // Don't fire shortcuts when typing in inputs
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (active === 'quiz') {
        QuizPage.handleKey(e);
        return;
      }

      if (e.key === 'F' || e.key === 'f') {
        toggleFullscreen();
      }

      if (e.key === 'Escape') {
        // Close any open panel/modal
        const modal = document.getElementById('pause-modal');
        const nav = document.getElementById('question-nav-panel');
        if (modal && !modal.classList.contains('hidden')) {
          modal.classList.add('hidden');
        } else if (nav && !nav.classList.contains('hidden')) {
          nav.classList.add('hidden');
        }
      }
    });
  }

  // ── Modals ─────────────────────────────────────────────────
  function initModals() {
    // Pause modal
    const resumeBtn = document.getElementById('btn-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        document.getElementById('pause-modal').classList.add('hidden');
        QuizPage.resume();
      });
    }

    // Quit from pause modal
    const quitBtn = document.getElementById('btn-quit');
    if (quitBtn) {
      quitBtn.addEventListener('click', () => {
        document.getElementById('pause-modal').classList.add('hidden');
        Router.go('sections');
      });
    }
  }

  // ── Check saved progress ───────────────────────────────────
  function checkSavedProgress() {
    const questions = Store.get('questions');
    if (questions && questions.length > 0) {
      // File already loaded, show header and allow navigation
      document.getElementById('app-header').classList.remove('hidden');
    }
  }

  // ── Toast ──────────────────────────────────────────────────
  window.Toast = {
    show(msg, type = 'info', duration = 3000) {
      const container = document.getElementById('toast-container');
      if (!container) return;
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
      toast.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`;
      container.appendChild(toast);
      setTimeout(() => toast.remove(), duration + 300);
    }
  };

  // ── Confirm Modal ──────────────────────────────────────────
  window.Confirm = {
    show({ icon = '⚠️', title, body, yesLabel, noLabel, onYes, onNo } = {}) {
      const modal = document.getElementById('confirm-modal');
      document.getElementById('confirm-icon').textContent = icon;
      document.getElementById('confirm-title').textContent = title || '';
      document.getElementById('confirm-body').textContent = body || '';

      const yesBtn = document.getElementById('confirm-yes');
      const noBtn  = document.getElementById('confirm-no');
      yesBtn.textContent = yesLabel || window.t('confirm.yes');
      noBtn.textContent  = noLabel  || window.t('confirm.no');

      modal.classList.remove('hidden');

      const close = () => modal.classList.add('hidden');

      const yesCb = () => { close(); if (onYes) onYes(); yesBtn.removeEventListener('click', yesCb); noBtn.removeEventListener('click', noCb); };
      const noCb  = () => { close(); if (onNo)  onNo();  yesBtn.removeEventListener('click', yesCb); noBtn.removeEventListener('click', noCb); };

      yesBtn.addEventListener('click', yesCb);
      noBtn.addEventListener('click', noCb);
    }
  };

  // ── Fisher-Yates shuffle (shared utility) ─────────────────
  window.shuffle = function(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // ── Expose setLang/setTheme globally ──────────────────────
  window.App = { setLang, setTheme, init };

  // ── Boot ──────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
