/* ============================================================
   TESTIFY — ABOUT PAGE
   Static page, just register router hook for translations
   ============================================================ */

window.AboutPage = (function () {
  'use strict';

  function init() {
    Router.onShow('about', onShow);
  }

  function onShow() {
    // Re-apply translations in case lang changed
    applyTranslations();
  }

  return { init };
})();
