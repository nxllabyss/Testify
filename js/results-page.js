/* ============================================================
   TESTIFY — RESULTS PAGE
   Score ring animation, stats grid, bar chart,
   review wrong/all, retry, export
   ============================================================ */

window.ResultsPage = (function () {
  'use strict';

  let currentSectionIndex = 0;

  function init() {
    Router.onShow('results', onShow);
    bindControls();
  }

  function onShow() {
    render(currentSectionIndex);
  }

  function show(sectionIndex) {
    currentSectionIndex = sectionIndex;
  }

  function bindControls() {
    document.getElementById('btn-review-wrong')?.addEventListener('click', () => {
      ReviewPage.open(currentSectionIndex, 'wrong');
      Router.go('review');
    });

    document.getElementById('btn-review-all')?.addEventListener('click', () => {
      ReviewPage.open(currentSectionIndex, 'all');
      Router.go('review');
    });

    document.getElementById('btn-retry-section')?.addEventListener('click', () => {
      retrySectionPrompt();
    });

    document.getElementById('btn-export-pdf')?.addEventListener('click', () => {
      ExportModule.exportPdf(currentSectionIndex);
    });

    document.getElementById('btn-export-txt')?.addEventListener('click', () => {
      ExportModule.exportTxt(currentSectionIndex);
    });
  }

  function retrySectionPrompt() {
    Confirm.show({
      icon: '🔁',
      title: 'Retry Section?',
      body: 'This will clear your answers for this section and start fresh.',
      yesLabel: window.t('confirm.yes'),
      noLabel: window.t('confirm.no'),
      onYes: () => {
        // Clear session for this section
        const sessions = Store.get('sessions') || {};
        delete sessions[currentSectionIndex];
        Store.set('sessions', sessions);
        Store.set('quiz', null);
        // Reload section with fresh shuffle
        QuizPage.loadSection(currentSectionIndex);
        Router.go('quiz');
      }
    });
  }

  function render(sectionIndex) {
    const sessions = Store.get('sessions') || {};
    const session  = sessions[sectionIndex];

    if (!session || !session.completed) {
      // Nothing to show yet
      return;
    }

    const { score, total, elapsed, answersSnapshot } = session;
    const wrong   = total - score;
    const pct     = total > 0 ? Math.round((score / total) * 100) : 0;

    // Section name
    const nameEl = document.getElementById('results-section-name');
    if (nameEl) nameEl.textContent = `Section ${sectionIndex + 1}`;

    // Ring animation
    animateRing(pct);

    // Percentage text
    const pctEl = document.getElementById('results-pct');
    animateCount(pctEl, pct, '%');

    // Rating
    setRating(pct);

    // Stats
    animateCount(document.getElementById('rs-total'),   total);
    animateCount(document.getElementById('rs-correct'), score);
    animateCount(document.getElementById('rs-wrong'),   wrong);

    // Time
    const timeEl = document.getElementById('rs-time');
    if (timeEl) timeEl.textContent = formatElapsed(elapsed || 0);

    // Chart
    drawChart(answersSnapshot || []);
  }

  function animateRing(pct) {
    const ring = document.getElementById('ring-fill');
    if (!ring) return;
    const circumference = 2 * Math.PI * 54; // r=54
    const offset = circumference - (pct / 100) * circumference;
    ring.style.strokeDasharray  = circumference;
    ring.style.strokeDashoffset = circumference;
    requestAnimationFrame(() => {
      ring.style.transition = 'stroke-dashoffset 1.5s ease';
      ring.style.strokeDashoffset = offset;
    });
  }

  function animateCount(el, target, suffix = '') {
    if (!el) return;
    const duration = 1000;
    const start    = performance.now();
    const from     = 0;

    function step(now) {
      const progress = Math.min((now - start) / duration, 1);
      const ease     = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(from + ease * (target - from)) + suffix;
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function setRating(pct) {
    const el = document.getElementById('results-rating');
    if (!el) return;
    let label, color;
    if (pct >= 90)      { label = window.t('results.excellent'); color = 'var(--success)'; }
    else if (pct >= 75) { label = window.t('results.good');      color = 'var(--info)'; }
    else if (pct >= 50) { label = window.t('results.average');   color = 'var(--warning)'; }
    else                { label = window.t('results.needsWork'); color = 'var(--danger)'; }
    el.textContent = label;
    el.style.color        = color;
    el.style.borderColor  = color;
  }

  function drawChart(snapshot) {
    const canvas = document.getElementById('results-chart');
    if (!canvas || !snapshot.length) return;

    const ctx    = canvas.getContext('2d');
    const W      = canvas.width;
    const H      = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const blockSize = 8;
    const gap       = 2;
    const cols      = Math.floor(W / (blockSize + gap));
    const rows      = Math.ceil(snapshot.length / cols);

    canvas.height = rows * (blockSize + gap) + gap;
    ctx.clearRect(0, 0, W, canvas.height);

    const style = getComputedStyle(document.documentElement);
    const colorCorrect = style.getPropertyValue('--success').trim()     || '#10B981';
    const colorWrong   = style.getPropertyValue('--danger').trim()      || '#EF4444';
    const colorSkipped = style.getPropertyValue('--text-muted').trim()  || '#6B5F8A';

    snapshot.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x   = col * (blockSize + gap) + gap;
      const y   = row * (blockSize + gap) + gap;

      if (item.chosenIdx === -1 || item.chosenIdx === undefined) {
        ctx.fillStyle = colorSkipped;
      } else if (item.isCorrect) {
        ctx.fillStyle = colorCorrect;
      } else {
        ctx.fillStyle = colorWrong;
      }

      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, blockSize, blockSize, 2);
      } else {
        ctx.rect(x, y, blockSize, blockSize);
      }
      ctx.fill();
    });
  }

  function formatElapsed(ms) {
    const s   = Math.floor(ms / 1000);
    const min = Math.floor(s / 60);
    const sec = s % 60;
    return `${min}:${String(sec).padStart(2, '0')}`;
  }

  // ── Review Page (embedded) ────────────────────────────────
  window.ReviewPage = {
    currentFilter: 'all',
    currentSection: 0,

    open(sectionIndex, filter = 'all') {
      this.currentSection = sectionIndex;
      this.currentFilter  = filter;

      // Update back button
      const backBtn = document.getElementById('review-back-btn');
      if (backBtn) backBtn.onclick = () => Router.go('results');

      this.render();
    },

    render() {
      const sessions = Store.get('sessions') || {};
      const session  = sessions[this.currentSection];
      if (!session || !session.answersSnapshot) return;

      const snapshot = session.answersSnapshot;

      // Update filter buttons
      document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === this.currentFilter);
      });

      // Filter
      let items = snapshot.map((item, i) => ({ ...item, idx: i }));
      if (this.currentFilter === 'correct')    items = items.filter(i => i.isCorrect);
      if (this.currentFilter === 'wrong')      items = items.filter(i => !i.isCorrect && i.chosenIdx !== -1);
      if (this.currentFilter === 'bookmarked') items = items.filter(i => i.bookmarked);

      const list = document.getElementById('review-list');
      if (!list) return;
      list.innerHTML = '';

      if (items.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted);padding:1rem;">No items to show.</p>';
        return;
      }

      items.forEach(item => {
        const div = document.createElement('div');
        const cls = item.isCorrect ? 'correct' : 'wrong';
        div.className = `review-item ${cls} ${item.bookmarked ? 'bookmarked' : ''}`;

        const statusLabel = item.isCorrect
          ? (window.t ? window.t('review.correct') : 'Correct')
          : (window.t ? window.t('review.wrong')   : 'Wrong');

        const letters = ['A', 'B', 'C', 'D'];

        const answersHtml = item.options.map((opt, i) => {
          let cls2 = '';
          if (i === item.correctIdx)                       cls2 = 'correct-ans';
          else if (i === item.chosenIdx && !item.isCorrect) cls2 = 'selected-wrong';
          if (!cls2) return '';
          return `<div class="review-answer ${cls2}">
            <span class="rev-letter">${letters[i]}</span>
            <span>${escHtml(opt)}</span>
          </div>`;
        }).filter(Boolean).join('');

        div.innerHTML = `
          <div class="review-item-header">
            <span class="review-q-num">Q${item.idx + 1}</span>
            <span class="review-status">${statusLabel}</span>
            ${item.bookmarked ? '<span>🔖</span>' : ''}
          </div>
          <div class="review-q-text">${escHtml(item.question)}</div>
          <div class="review-answers">${answersHtml}</div>
        `;
        list.appendChild(div);
      });
    }
  };

  // Bind filter buttons
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        ReviewPage.currentFilter = btn.dataset.filter;
        ReviewPage.render();
      });
    });
  });

  function escHtml(str) {
    if (!str) return '';
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return { init, show, render };
})();
