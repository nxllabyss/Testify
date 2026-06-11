/* ============================================================
   TESTIFY — SECTION PAGE
   Handles config page (split / shuffle / timer)
   and section selection grid
   ============================================================ */

window.SectionPage = (function() {
  'use strict';

  // ── Config Page ─────────────────────────────────────────
  function init() {
    initConfigPage();
    initSectionsGrid();
    Router.onShow('config', onShowConfig);
    Router.onShow('sections', onShowSections);
  }

  function initConfigPage() {
    const decBtn   = document.getElementById('sections-dec');
    const incBtn   = document.getElementById('sections-inc');
    const valEl    = document.getElementById('sections-value');
    const startBtn = document.getElementById('btn-start-test');
    const shuffleQ = document.getElementById('toggle-shuffle-q');
    const shuffleA = document.getElementById('toggle-shuffle-a');
    const timerTog = document.getElementById('toggle-timer');
    const timerRow = document.getElementById('timer-input-row');
    const timerMin = document.getElementById('timer-minutes');

    if (!decBtn || !incBtn || !valEl) return;

    function getSections() {
      return parseInt(valEl.textContent) || 1;
    }

    function setSections(n) {
      n = Math.max(1, Math.min(10, n));
      valEl.textContent = n;
      Store.update('config', { numSections: n });
      updatePreview(n);
    }

    decBtn.addEventListener('click', () => setSections(getSections() - 1));
    incBtn.addEventListener('click', () => setSections(getSections() + 1));

    if (shuffleQ) {
      shuffleQ.addEventListener('change', () => {
        Store.update('config', { shuffleQuestions: shuffleQ.checked });
      });
    }

    if (shuffleA) {
      shuffleA.addEventListener('change', () => {
        Store.update('config', { shuffleAnswers: shuffleA.checked });
      });
    }

    if (timerTog && timerRow) {
      timerTog.addEventListener('change', () => {
        timerRow.classList.toggle('hidden', !timerTog.checked);
        Store.update('config', { timerEnabled: timerTog.checked });
      });
    }

    if (timerMin) {
      timerMin.addEventListener('change', () => {
        Store.update('config', { timerMinutes: parseInt(timerMin.value) || 30 });
      });
    }

    if (startBtn) {
      startBtn.addEventListener('click', buildAndGoSections);
    }
  }

  function onShowConfig() {
    const cfg = Store.get('config');
    const valEl = document.getElementById('sections-value');
    const shuffleQ = document.getElementById('toggle-shuffle-q');
    const shuffleA = document.getElementById('toggle-shuffle-a');
    const timerTog = document.getElementById('toggle-timer');
    const timerRow = document.getElementById('timer-input-row');
    const timerMin = document.getElementById('timer-minutes');

    if (valEl) valEl.textContent = cfg.numSections || 1;
    if (shuffleQ) shuffleQ.checked = cfg.shuffleQuestions !== false;
    if (shuffleA) shuffleA.checked = cfg.shuffleAnswers !== false;
    if (timerTog) timerTog.checked = cfg.timerEnabled || false;
    if (timerRow) timerRow.classList.toggle('hidden', !cfg.timerEnabled);
    if (timerMin) timerMin.value = cfg.timerMinutes || 30;

    updatePreview(cfg.numSections || 1);
  }

  function updatePreview(n) {
    const preview = document.getElementById('sections-preview');
    if (!preview) return;

    const questions = Store.get('questions') || [];
    const total = questions.length;
    if (total === 0) { preview.innerHTML = ''; return; }

    const sizes = distributeSections(total, n);
    preview.innerHTML = sizes.map((size, i) =>
      `<span class="sp-chip">S${i + 1}: ${size}q</span>`
    ).join('');
  }

  // ── Section Distribution (equal split, remainder to last) ─
  function distributeSections(total, n) {
    const base = Math.floor(total / n);
    const remainder = total % n;
    const sizes = [];
    for (let i = 0; i < n; i++) {
      sizes.push(base + (i < remainder ? 1 : 0));
    }
    return sizes;
  }

  // ── Build sections array and navigate ─────────────────────
  function buildAndGoSections() {
    const questions = Store.get('questions') || [];
    const cfg = Store.get('config');
    const n = cfg.numSections || 1;

    if (questions.length === 0) {
      Toast.show('No questions available.', 'error');
      return;
    }

    // Create index array
    let indices = questions.map((_, i) => i);

    // Shuffle questions if enabled
    if (cfg.shuffleQuestions !== false) {
      indices = shuffle(indices);
    }

    // Split into sections
    const sizes = distributeSections(indices.length, n);
    const sections = [];
    let offset = 0;
    for (const size of sizes) {
      sections.push(indices.slice(offset, offset + size));
      offset += size;
    }

    Store.set('sections', sections);
    // Clear previous sessions when rebuilding
    Store.set('sessions', {});

    Router.go('sections');
  }

  // ── Sections Grid ─────────────────────────────────────────
  function initSectionsGrid() {
    // Grid is rendered dynamically on show
  }

  function onShowSections() {
    renderGrid();
  }

  function renderGrid() {
    const grid = document.getElementById('sections-grid');
    if (!grid) return;

    const sections = Store.get('sections') || [];
    const sessions = Store.get('sessions') || {};

    if (sections.length === 0) {
      grid.innerHTML = '<p style="color:var(--text-muted);padding:2rem;">No sections configured. Go back and configure the test.</p>';
      return;
    }

    grid.innerHTML = '';

    sections.forEach((questionIndices, i) => {
      const session = sessions[i];
      let statusIcon = '';
      let statusClass = '';
      let scorePercent = 0;

      if (session && session.completed) {
        const pct = Math.round((session.score / session.total) * 100);
        scorePercent = pct;
        statusIcon = '✅';
        statusClass = 'completed';
      } else if (session && session.started) {
        statusIcon = '▶️';
        statusClass = 'in-progress';
      }

      const card = document.createElement('div');
      card.className = `section-card ${statusClass}`;
      card.innerHTML = `
        <div class="sc-num">Section ${i + 1}</div>
        <div class="sc-title">Part ${i + 1}</div>
        <div class="sc-meta">${questionIndices.length} questions</div>
        ${session && session.completed ? `<div class="sc-meta text-success">${scorePercent}% correct</div>` : ''}
        <div class="sc-score-bar">
          <div class="sc-score-fill" style="width:${scorePercent}%"></div>
        </div>
        <span class="sc-status">${statusIcon}</span>
      `;

      card.addEventListener('click', () => startSection(i));
      grid.appendChild(card);
    });
  }

  function startSection(sectionIndex) {
    QuizPage.loadSection(sectionIndex);
    Router.go('quiz');
  }

  return { init, distributeSections };
})();
