/* ============================================================
   TESTIFY — APP.JS
   Orchestrator: init, navigation, theme, lang, shortcuts,
   loading screen, full page-refresh persistence
   ============================================================ */

(function() {
  'use strict';

  // ── Loading Screen ────────────────────────────────────────
  function showLoadingScreen() {
    const ls = document.getElementById('loading-screen');
    const bar = document.getElementById('loading-bar');
    if (!ls) return;
    ls.style.display = 'flex';
    ls.style.opacity = '1';
    if (bar) bar.style.animation = 'loadingBarFill 1.2s ease forwards';
  }

  function hideLoadingScreen() {
    const ls = document.getElementById('loading-screen');
    if (!ls) return;
    const bar = document.getElementById('loading-bar');
    if (bar) bar.style.width = '100%';
    setTimeout(() => {
      ls.style.opacity = '0';
      setTimeout(() => { ls.style.display = 'none'; }, 400);
    }, 300);
  }

  // ── Init ──────────────────────────────────────────────────
  function init() {
    showLoadingScreen();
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
    restoreStateAfterRefresh();
    hideLoadingScreen();
  }

  // ── Apply stored settings on boot ─────────────────────────
  function applyStoredSettings() {
    const s = Store.get('settings');
    document.documentElement.setAttribute('data-theme', s.theme || 'dark-purple');
    document.documentElement.setAttribute('data-lang',  s.lang  || 'en');

    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === s.lang);
    });
    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.theme === s.theme);
    });
  }

  // ── Restore complete state after page refresh ─────────────
  function restoreStateAfterRefresh() {
    const questions = Store.get('questions');
    const lastPage  = Store.get('lastPage') || 'home';

    if (questions && questions.length > 0) {
      document.getElementById('app-header').classList.remove('hidden');

      // Restore live quiz if it was active
      const liveQuiz = Store.get('quiz');
      if (liveQuiz && liveQuiz.sectionIndex !== undefined && lastPage === 'quiz') {
        QuizPage.restoreFromSave(liveQuiz);
        Router.go('quiz');
        return;
      }

      // Restore to last known page (guard protected pages)
      const safePage = ['home','upload','validation','config','sections','results','review','settings','about'].includes(lastPage)
        ? lastPage : 'home';
      if (safePage !== 'home') {
        Router.go(safePage);
        return;
      }
    }

    // Default: show home
    Router.go('home');
  }

  // ── Header ────────────────────────────────────────────────
  function initHeader() {
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => setLang(btn.dataset.lang));
    });
    document.querySelectorAll('.theme-btn').forEach(btn => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme));
    });
  }

  function setLang(lang) {
    document.documentElement.setAttribute('data-lang', lang);
    Store.update('settings', { lang });
    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
    applyTranslations();
    const sel = document.getElementById('settings-lang');
    if (sel) sel.value = lang;
    Router.refresh();
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    Store.update('settings', { theme });
    document.querySelectorAll('.theme-btn').forEach(b => b.classList.toggle('active', b.dataset.theme === theme));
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

  // ── Fullscreen ────────────────────────────────────────────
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

  // ── Keyboard Shortcuts ────────────────────────────────────
  function initKeyboardShortcuts() {
    document.addEventListener('keydown', e => {
      const active = Router.current();

      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (active === 'quiz') {
        QuizPage.handleKey(e);
        return;
      }

      if (e.key === 'F' || e.key === 'f') toggleFullscreen();

      if (e.key === 'Escape') {
        const modal = document.getElementById('pause-modal');
        const nav   = document.getElementById('question-nav-panel');
        if (modal && !modal.classList.contains('hidden')) {
          modal.classList.add('hidden');
        } else if (nav && !nav.classList.contains('hidden')) {
          nav.classList.add('hidden');
        }
      }
    });
  }

  // ── Modals ────────────────────────────────────────────────
  function initModals() {
    const resumeBtn = document.getElementById('btn-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        document.getElementById('pause-modal').classList.add('hidden');
        QuizPage.resume();
      });
    }
    const quitBtn = document.getElementById('btn-quit');
    if (quitBtn) {
      quitBtn.addEventListener('click', () => {
        document.getElementById('pause-modal').classList.add('hidden');
        Router.go('sections');
      });
    }
  }

  // ── Toast ─────────────────────────────────────────────────
  window.Toast = {
    show(msg, type = 'info', duration = 3000) {
      const container = document.getElementById('toast-container');
      if (!container) return;
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
      toast.innerHTML = `<span>${icons[type] || ''}</span><span>${msg}</span>`;
      container.appendChild(toast);
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, duration + 300);
    }
  };

  // ── Confirm Modal ─────────────────────────────────────────
  window.Confirm = {
    show({ icon = '⚠️', title, body, yesLabel, noLabel, onYes, onNo } = {}) {
      const modal  = document.getElementById('confirm-modal');
      document.getElementById('confirm-icon').textContent  = icon;
      document.getElementById('confirm-title').textContent = title || '';
      document.getElementById('confirm-body').textContent  = body  || '';

      const yesBtn = document.getElementById('confirm-yes');
      const noBtn  = document.getElementById('confirm-no');
      yesBtn.textContent = yesLabel || window.t('confirm.yes');
      noBtn.textContent  = noLabel  || window.t('confirm.no');

      modal.classList.remove('hidden');
      const close = () => modal.classList.add('hidden');

      const yesCb = () => { close(); if (onYes) onYes(); cleanup(); };
      const noCb  = () => { close(); if (onNo)  onNo();  cleanup(); };
      const cleanup = () => {
        yesBtn.removeEventListener('click', yesCb);
        noBtn.removeEventListener('click',  noCb);
      };
      yesBtn.addEventListener('click', yesCb);
      noBtn.addEventListener('click',  noCb);
    }
  };

  // ── Fisher-Yates shuffle ──────────────────────────────────
  window.shuffle = function(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // ── Expose globals ────────────────────────────────────────
  window.App = { setLang, setTheme, init, showLoadingScreen, hideLoadingScreen };

  // ── Boot ─────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
