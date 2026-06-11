/* ============================================================
   TESTIFY — VALIDATION PAGE
   Renders validation report, allows proceed or re-upload
   ============================================================ */

window.ValidationPage = (function() {
  'use strict';

  function init() {
    const proceedBtn = document.getElementById('btn-proceed-config');
    if (proceedBtn) {
      proceedBtn.addEventListener('click', () => Router.go('config'));
    }

    Router.onShow('validation', onShow);
  }

  function onShow() {
    render();
  }

  function render() {
    const content = document.getElementById('validation-content');
    const actions = document.getElementById('validation-actions');
    if (!content) return;

    const questions = Store.get('questions');
    if (!questions || questions.length === 0) {
      content.innerHTML = '<div class="validation-status-banner error">❌ No questions loaded. Please upload a file first.</div>';
      if (actions) actions.classList.add('hidden');
      return;
    }

    // Run fresh validation
    const result = Validator.validate(questions);
    Store.set('validationResult', result);

    // Render report
    Validator.renderReport(result, content);

    // Show actions
    if (actions) {
      actions.classList.remove('hidden');
      const btn = document.getElementById('btn-proceed-config');
      if (btn) {
        // Allow proceed even with warnings (only block on 0 valid questions)
        btn.disabled = result.valid === 0;
        if (result.valid === 0) {
          btn.title = 'Fix errors before proceeding';
        } else {
          btn.title = '';
        }
      }
    }
  }

  return { init };
})();
