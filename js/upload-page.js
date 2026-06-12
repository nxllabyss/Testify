/* ============================================================
   TESTIFY — UPLOAD PAGE
   File drag/drop, parsing pipeline, stage progress
   ============================================================ */

window.UploadPage = (function() {
  'use strict';

  let isParsing = false;

  function init() {
    const zone     = document.getElementById('upload-zone');
    const input    = document.getElementById('file-input');

    if (!zone || !input) return;

    // Click to open file dialog
    zone.addEventListener('click', e => {
      if (e.target === input) return;
      input.click();
    });

    input.addEventListener('change', e => {
      const file = e.target.files[0];
      if (file) handleFile(file);
      input.value = '';
    });

    // Drag & Drop
    zone.addEventListener('dragover', e => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', e => {
      if (!zone.contains(e.relatedTarget)) {
        zone.classList.remove('drag-over');
      }
    });

    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    // Register router hook
    Router.onShow('upload', onShow);
  }

  function onShow() {
    resetUI();
  }

  function resetUI() {
    const zone    = document.getElementById('upload-zone');
    const progWrap = document.getElementById('upload-progress-wrap');

    if (zone)     zone.classList.remove('hidden');
    if (progWrap) progWrap.classList.add('hidden');

    resetStages();
    isParsing = false;
  }

  function resetStages() {
    ['read', 'parse', 'validate', 'clean'].forEach(id => {
      setStage(id, 'pending');
    });
  }

  function setStage(id, status) {
    const el = document.getElementById(`stage-${id}`);
    if (!el) return;
    el.className = `parse-stage ${status === 'pending' ? '' : status}`;
    const statusEl = el.querySelector('.stage-status');
    if (!statusEl) return;
    const icons = { pending: '⏳', active: '<span class="spin">⚙️</span>', done: '✅', error: '❌' };
    statusEl.innerHTML = icons[status] || '⏳';
  }

  async function handleFile(file) {
    if (isParsing) return;

    // Validate extension
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['docx', 'pdf', 'txt'].includes(ext)) {
      Toast.show(`Unsupported format: .${ext}. Use DOCX, PDF, or TXT.`, 'error');
      return;
    }

    isParsing = true;

    // Show progress UI
    const zone     = document.getElementById('upload-zone');
    const progWrap = document.getElementById('upload-progress-wrap');
    zone.classList.add('hidden');
    progWrap.classList.remove('hidden');
    if (window.App && window.App.showLoadingScreen) window.App.showLoadingScreen();

    try {
      const questions = await Parser.parseFile(file, (stageId, status) => {
        setStage(stageId, status);
      });

      if (!questions || questions.length === 0) {
        throw new Error('No questions could be extracted from this file. Check the format.');
      }

      // Store results
      Store.set('questions', questions);
      Store.set('fileName', file.name);
      Store.set('sections', []);
      Store.set('sessions', {});

      // Show header now that we have questions
      document.getElementById('app-header').classList.remove('hidden');

      if (window.App && window.App.hideLoadingScreen) window.App.hideLoadingScreen();
      Toast.show(window.t('toast.fileLoaded'), 'success');

      // Small delay so user sees all stages complete
      await delay(600);

      // Run validation and navigate
      const result = Validator.validate(questions);
      Store.set('validationResult', result);

      Router.go('validation');

    } catch(err) {
      if (window.App && window.App.hideLoadingScreen) window.App.hideLoadingScreen();
      setStage('read', 'error');
      Toast.show(err.message || window.t('toast.parseError'), 'error');
      console.error('Parse error:', err);
      await delay(1500);
      resetUI();
    }

    isParsing = false;
  }

  function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  return { init };
})();
