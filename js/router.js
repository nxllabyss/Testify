/* ============================================================
   TESTIFY — ROUTER
   SPA page navigation with history support
   ============================================================ */

window.Router = (function() {
  'use strict';

  const pages = [
    'home', 'upload', 'validation', 'config',
    'sections', 'quiz', 'results', 'review',
    'settings', 'about'
  ];

  // Pages that require questions to be loaded
  const protectedPages = ['config', 'sections', 'quiz', 'results', 'review'];

  let currentPage = 'home';
  let previousPage = null;

  // Pages that should show the header
  const headerPages = ['home', 'upload', 'validation', 'config', 'sections', 'results', 'review', 'settings', 'about'];

  const pageHooks = {};

  function init() {
    // Handle browser back/forward
    window.addEventListener('popstate', e => {
      if (e.state && e.state.page) {
        showPage(e.state.page, false);
      }
    });

    // Default to home
    const hash = window.location.hash.replace('#', '');
    const startPage = pages.includes(hash) ? hash : 'home';
    showPage(startPage, false);
    history.replaceState({ page: startPage }, '', `#${startPage}`);
  }

  function go(page) {
    if (!pages.includes(page)) {
      console.warn('Router: unknown page', page);
      return;
    }

    // Guard protected pages
    if (protectedPages.includes(page)) {
      const questions = Store.get('questions');
      if (!questions || questions.length === 0) {
        Toast.show('Please upload a test file first.', 'warning');
        showPage('upload', true);
        return;
      }
    }

    showPage(page, true);
    history.pushState({ page }, '', `#${page}`);
  }

  function showPage(page, animate = true) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(p => {
      p.classList.remove('active');
    });

    const target = document.getElementById(`page-${page}`);
    if (!target) return;

    target.classList.add('active');
    if (animate) {
      target.style.animation = 'none';
      target.offsetHeight; // force reflow
      target.style.animation = '';
    }

    // Header visibility
    const header = document.getElementById('app-header');
    if (header) {
      if (page === 'quiz') {
        header.classList.add('hidden');
      } else {
        const questions = Store.get('questions');
        if (questions && questions.length > 0) {
          header.classList.remove('hidden');
        } else if (page === 'home' || page === 'about' || page === 'settings') {
          // Show header on these pages even without questions
          header.classList.remove('hidden');
        }
      }
    }

    // Active nav button
    document.querySelectorAll('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.nav === page);
    });

    previousPage = currentPage;
    currentPage = page;

    // Persist last page for refresh restore (skip transient pages)
    if (['home','upload','validation','config','sections','results','review','settings','about','quiz'].includes(page)) {
      try { Store.set('lastPage', page); } catch(e) {}
    }

    // Fire page hook
    if (pageHooks[page]) {
      pageHooks[page]();
    }

    // Scroll to top
    window.scrollTo(0, 0);
  }

  function current() {
    return currentPage;
  }

  function previous() {
    return previousPage;
  }

  function back() {
    if (previousPage) {
      go(previousPage);
    } else {
      go('home');
    }
  }

  function onShow(page, fn) {
    pageHooks[page] = fn;
  }

  function refresh() {
    // Re-fire current page hook (for lang changes etc)
    if (pageHooks[currentPage]) {
      pageHooks[currentPage]();
    }
  }

  return { init, go, back, current, previous, onShow, refresh };
})();
