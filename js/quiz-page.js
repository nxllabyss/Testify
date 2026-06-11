/* ============================================================
   TESTIFY — QUIZ PAGE
   Full quiz engine: render, answer, navigate, bookmark,
   timer, autosave, restore, keyboard shortcuts
   ============================================================ */

window.QuizPage = (function () {
  'use strict';

  // ── State ─────────────────────────────────────────────────
  let state = {
    sectionIndex: 0,
    questions: [],        // shuffled question objects for this section
    originalIndices: [],  // maps shuffled position → store question index
    answers: {},          // questionPos → chosen option index
    bookmarks: new Set(),
    currentIdx: 0,
    score: 0,
    startTime: null,
    timerInterval: null,
    timerSecondsLeft: 0,
    paused: false,
    finished: false,
  };

  // ── Init ─────────────────────────────────────────────────
  function init() {
    bindStaticControls();
    Router.onShow('quiz', onShow);
  }

  function onShow() {
    // If we arrived here without loadSection being called (e.g. browser back)
    // try to restore from store
    if (state.questions.length === 0) {
      const saved = Store.get('quiz');
      if (saved) {
        restoreFromSave(saved);
      }
    }
    renderQuestion();
    updateHeader();
  }

  // ── Load a section ────────────────────────────────────────
  function loadSection(sectionIndex) {
    const allQuestions = Store.get('questions') || [];
    const sections     = Store.get('sections')  || [];
    const cfg          = Store.get('config')    || {};
    const sessions     = Store.get('sessions')  || {};

    const questionIndices = sections[sectionIndex] || [];
    if (questionIndices.length === 0) {
      Toast.show('Section has no questions.', 'error');
      return;
    }

    // Build shuffled question list for this section
    const rawQuestions = questionIndices.map(qi => ({
      ...allQuestions[qi],
      options: allQuestions[qi].options.map((o, oi) => ({ ...o, origIndex: oi })),
    }));

    // Shuffle answers if enabled
    const shuffleAnswers = cfg.shuffleAnswers !== false;
    const questions = rawQuestions.map(q => {
      let opts = [...q.options];
      if (shuffleAnswers) opts = shuffle(opts);
      // Find new correct index after shuffle
      const correctIdx = opts.findIndex(o => o.origIndex === q.correctIndex);
      return { ...q, options: opts, correctIndex: correctIdx };
    });

    // Check for saved session to restore
    const savedSession = sessions[sectionIndex];
    const hasCompleted = savedSession && savedSession.completed;

    state = {
      sectionIndex,
      questions,
      originalIndices: questionIndices,
      answers: savedSession && !hasCompleted ? { ...savedSession.answers } : {},
      bookmarks: new Set(savedSession ? savedSession.bookmarks || [] : []),
      currentIdx: savedSession && !hasCompleted ? (savedSession.currentIdx || 0) : 0,
      score: savedSession && !hasCompleted ? (savedSession.score || 0) : 0,
      startTime: Date.now() - (savedSession && !hasCompleted ? (savedSession.elapsed || 0) : 0),
      timerInterval: null,
      timerSecondsLeft: (cfg.timerMinutes || 30) * 60,
      paused: false,
      finished: false,
    };

    // Mark session as started
    saveSession({ started: true, completed: false });

    // Start timer if enabled
    if (cfg.timerEnabled) {
      startTimer(state.timerSecondsLeft);
    }
  }

  // ── Restore from store (after page refresh) ───────────────
  function restoreFromSave(saved) {
    if (!saved) return;
    state = {
      ...state,
      ...saved,
      bookmarks: new Set(saved.bookmarks || []),
      startTime: Date.now() - (saved.elapsed || 0),
    };
  }

  // ── Save session to store ─────────────────────────────────
  function saveSession(extra = {}) {
    const sessions = Store.get('sessions') || {};
    const elapsed = Date.now() - state.startTime;
    sessions[state.sectionIndex] = {
      answers: state.answers,
      bookmarks: [...state.bookmarks],
      currentIdx: state.currentIdx,
      score: state.score,
      total: state.questions.length,
      elapsed,
      started: true,
      ...extra,
    };
    Store.set('sessions', sessions);

    // Also keep live quiz state for restore
    Store.set('quiz', {
      sectionIndex: state.sectionIndex,
      questions: state.questions,
      originalIndices: state.originalIndices,
      answers: state.answers,
      bookmarks: [...state.bookmarks],
      currentIdx: state.currentIdx,
      score: state.score,
      elapsed,
    });
  }

  // ── Bind static controls ──────────────────────────────────
  function bindStaticControls() {
    // Next / Prev buttons
    const nextBtn = document.getElementById('btn-next-q');
    const prevBtn = document.getElementById('btn-prev-q');
    if (nextBtn) nextBtn.addEventListener('click', goNext);
    if (prevBtn) prevBtn.addEventListener('click', goPrev);

    // Pause
    const pauseBtn = document.getElementById('quiz-pause-btn');
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        pause();
        document.getElementById('pause-modal').classList.remove('hidden');
      });
    }

    // Navigator toggle
    const navToggle = document.getElementById('quiz-nav-toggle');
    const navPanel  = document.getElementById('question-nav-panel');
    const closeNav  = document.getElementById('close-nav-panel');
    if (navToggle && navPanel) {
      navToggle.addEventListener('click', () => navPanel.classList.toggle('hidden'));
    }
    if (closeNav && navPanel) {
      closeNav.addEventListener('click', () => navPanel.classList.add('hidden'));
    }

    // Bookmark
    const bookmarkBtn = document.getElementById('bookmark-btn');
    if (bookmarkBtn) {
      bookmarkBtn.addEventListener('click', toggleBookmark);
    }

    // Search
    const searchInput = document.getElementById('question-search');
    const searchOverlay = document.getElementById('search-overlay');
    if (searchInput) {
      searchInput.addEventListener('input', e => handleSearch(e.target.value));
      searchInput.addEventListener('blur', () => {
        setTimeout(() => {
          if (searchOverlay) searchOverlay.classList.add('hidden');
        }, 200);
      });
      searchInput.addEventListener('keydown', e => {
        if (e.key === 'Escape' && searchOverlay) searchOverlay.classList.add('hidden');
      });
    }
  }

  // ── Render current question ───────────────────────────────
  function renderQuestion() {
    if (!state.questions || state.questions.length === 0) return;

    const q = state.questions[state.currentIdx];
    if (!q) return;

    // Question number
    const qNum = document.getElementById('q-number');
    if (qNum) qNum.textContent = `Q${state.currentIdx + 1}`;

    // Question text
    const qText = document.getElementById('question-text');
    if (qText) qText.textContent = q.question;

    // Answers grid
    renderAnswers(q);

    // Feedback (hide initially if not answered yet)
    const feedback = document.getElementById('answer-feedback');
    const answered  = state.answers[state.currentIdx] !== undefined;
    if (feedback) feedback.classList.add('hidden');

    // If already answered, show feedback
    if (answered) {
      showAnsweredState(q, state.answers[state.currentIdx]);
    }

    // Progress bar
    updateProgress();

    // Counter
    const counter = document.getElementById('q-counter');
    if (counter) counter.textContent = `${state.currentIdx + 1} of ${state.questions.length}`;

    // Score
    const scoreEl = document.getElementById('quiz-score');
    if (scoreEl) scoreEl.textContent = state.score;

    // Bookmark button
    updateBookmarkBtn();

    // Navigator panel
    updateNavPanel();

    // Next button label
    const nextBtn = document.getElementById('btn-next-q');
    if (nextBtn) {
      const isLast = state.currentIdx === state.questions.length - 1;
      nextBtn.textContent = isLast ? window.t('quiz.finish') : window.t('quiz.next');
    }

    // Prev button disabled state
    const prevBtn = document.getElementById('btn-prev-q');
    if (prevBtn) prevBtn.disabled = state.currentIdx === 0;
  }

  function renderAnswers(q) {
    const grid = document.getElementById('answers-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const answered   = state.answers[state.currentIdx] !== undefined;
    const chosenIdx  = state.answers[state.currentIdx];

    q.options.forEach((opt, i) => {
      const div = document.createElement('div');
      div.className = 'answer-option';
      div.dataset.idx = i;

      const letters = ['A', 'B', 'C', 'D'];

      let extraClass = '';
      if (answered) {
        div.classList.add('disabled');
        if (i === chosenIdx) {
          // Mark as correct or wrong based on whether this was the right answer
          const isCorrect = q.correctIndex === i;
          extraClass = isCorrect ? 'correct' : 'wrong';
        }
        // Never reveal correct answer visually if user got it wrong
      } else {
        div.addEventListener('click', () => selectAnswer(i));
      }

      if (extraClass) div.classList.add(extraClass);

      div.innerHTML = `
        <span class="answer-letter">${letters[i]}</span>
        <span class="answer-text">${escHtml(opt.text)}</span>
      `;

      grid.appendChild(div);
    });
  }

  function selectAnswer(optionIdx) {
    if (state.finished) return;
    if (state.answers[state.currentIdx] !== undefined) return; // already answered

    const q = state.questions[state.currentIdx];
    const isCorrect = q.correctIndex === optionIdx;

    // Record answer
    state.answers[state.currentIdx] = optionIdx;
    if (isCorrect) state.score++;

    // Play sound
    const soundEnabled = Store.get('settings').sound !== false;
    if (soundEnabled) {
      if (isCorrect) Audio.playCorrect();
      else           Audio.playWrong();
    }

    // Show answered state
    showAnsweredState(q, optionIdx);

    // Autosave
    saveSession();

    // Update score display
    const scoreEl = document.getElementById('quiz-score');
    if (scoreEl) scoreEl.textContent = state.score;

    // Update nav panel
    updateNavPanel();
    updateProgress();
  }

  function showAnsweredState(q, chosenIdx) {
    const isCorrect = q.correctIndex === chosenIdx;

    // Update answer option classes
    const grid = document.getElementById('answers-grid');
    if (grid) {
      grid.querySelectorAll('.answer-option').forEach((div, i) => {
        div.classList.add('disabled');
        div.style.cursor = 'not-allowed';
        div.onclick = null;
        if (i === chosenIdx) {
          div.classList.add(isCorrect ? 'correct' : 'wrong');
        }
      });
    }

    // Feedback bar
    const feedback = document.getElementById('answer-feedback');
    const feedIcon = document.getElementById('feedback-icon');
    const feedText = document.getElementById('feedback-text');

    if (feedback && feedIcon && feedText) {
      feedback.classList.remove('hidden', 'correct-fb', 'wrong-fb');
      if (isCorrect) {
        feedback.classList.add('correct-fb');
        feedIcon.textContent = '✔';
        feedText.textContent = 'Correct!';
      } else {
        feedback.classList.add('wrong-fb');
        feedIcon.textContent = '✖';
        feedText.textContent = 'Incorrect!';
      }
    }
  }

  // ── Navigation ────────────────────────────────────────────
  function goNext() {
    if (state.paused) return;

    const answered = state.answers[state.currentIdx] !== undefined;
    const isLast   = state.currentIdx === state.questions.length - 1;

    if (!answered) {
      Toast.show(window.t('quiz.noAnswer'), 'warning');
      shakeCard();
      return;
    }

    if (isLast) {
      finishSection();
      return;
    }

    state.currentIdx++;
    renderQuestion();
    scrollCardTop();
  }

  function goPrev() {
    if (state.paused || state.currentIdx === 0) return;
    state.currentIdx--;
    renderQuestion();
    scrollCardTop();
  }

  function jumpTo(idx) {
    if (idx < 0 || idx >= state.questions.length) return;
    // Only allow jumping to answered questions or current
    state.currentIdx = idx;
    renderQuestion();
    scrollCardTop();
    // Close nav panel on mobile
    document.getElementById('question-nav-panel')?.classList.add('hidden');
  }

  function scrollCardTop() {
    const card = document.getElementById('question-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function shakeCard() {
    const card = document.getElementById('question-card');
    if (!card) return;
    card.style.animation = 'none';
    card.offsetHeight;
    card.style.animation = 'shake 0.4s ease';
    setTimeout(() => card.style.animation = '', 500);
  }

  // ── Finish section ────────────────────────────────────────
  function finishSection() {
    state.finished = true;
    stopTimer();

    const elapsed = Date.now() - state.startTime;
    const total   = state.questions.length;
    const correct = state.score;
    const wrong   = total - correct;

    // Save completed session
    saveSession({
      completed: true,
      elapsed,
      score: correct,
      total,
      answersSnapshot: state.questions.map((q, i) => ({
        question: q.question,
        options: q.options.map(o => o.text),
        chosenIdx: state.answers[i],
        correctIdx: q.correctIndex,
        isCorrect: state.answers[i] === q.correctIndex,
        bookmarked: state.bookmarks.has(i),
      })),
    });

    // Clear live quiz state
    Store.set('quiz', null);

    // Navigate to results
    ResultsPage.show(state.sectionIndex);
    Router.go('results');
  }

  // ── Progress bar & header ─────────────────────────────────
  function updateProgress() {
    const total    = state.questions.length;
    const answered = Object.keys(state.answers).length;
    const pct      = total > 0 ? (answered / total) * 100 : 0;

    const fill  = document.getElementById('quiz-progress-fill');
    const label = document.getElementById('quiz-progress-label');
    if (fill)  fill.style.width = `${pct}%`;
    if (label) label.textContent = `${answered} / ${total}`;
  }

  function updateHeader() {
    const sections = Store.get('sections') || [];
    const nameEl   = document.getElementById('quiz-section-name');
    if (nameEl) nameEl.textContent = `Section ${state.sectionIndex + 1} of ${sections.length}`;

    updateProgress();
  }

  // ── Bookmark ──────────────────────────────────────────────
  function toggleBookmark() {
    const idx = state.currentIdx;
    if (state.bookmarks.has(idx)) {
      state.bookmarks.delete(idx);
    } else {
      state.bookmarks.add(idx);
    }
    updateBookmarkBtn();
    updateNavPanel();
    saveSession();
  }

  function updateBookmarkBtn() {
    const btn = document.getElementById('bookmark-btn');
    if (!btn) return;
    btn.classList.toggle('active', state.bookmarks.has(state.currentIdx));
  }

  // ── Navigator panel ───────────────────────────────────────
  function updateNavPanel() {
    const grid = document.getElementById('nav-panel-grid');
    if (!grid) return;

    grid.innerHTML = '';
    state.questions.forEach((_, i) => {
      const btn = document.createElement('button');
      btn.className = 'nav-q-btn';
      btn.textContent = i + 1;

      if (i === state.currentIdx)              btn.classList.add('current');
      else if (state.answers[i] !== undefined) {
        const isCorrect = state.questions[i].correctIndex === state.answers[i];
        btn.classList.add(isCorrect ? 'answered' : 'wrong');
      }
      if (state.bookmarks.has(i))             btn.classList.add('bookmarked');

      btn.addEventListener('click', () => jumpTo(i));
      grid.appendChild(btn);
    });
  }

  // ── Timer ─────────────────────────────────────────────────
  function startTimer(seconds) {
    state.timerSecondsLeft = seconds;
    const timerEl   = document.getElementById('quiz-timer');
    const displayEl = document.getElementById('timer-display');
    if (!timerEl || !displayEl) return;

    timerEl.classList.remove('hidden');

    state.timerInterval = setInterval(() => {
      if (state.paused) return;
      state.timerSecondsLeft--;

      const m = Math.floor(state.timerSecondsLeft / 60);
      const s = state.timerSecondsLeft % 60;
      displayEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

      if (state.timerSecondsLeft <= 60) timerEl.classList.add('urgent');
      if (state.timerSecondsLeft <= 0) {
        stopTimer();
        Toast.show('Time is up! Submitting section.', 'warning');
        // Auto-fill unanswered questions
        state.questions.forEach((_, i) => {
          if (state.answers[i] === undefined) state.answers[i] = -1;
        });
        finishSection();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    const timerEl = document.getElementById('quiz-timer');
    if (timerEl) timerEl.classList.add('hidden');
  }

  // ── Pause / Resume ────────────────────────────────────────
  function pause() {
    state.paused = true;
    saveSession();
  }

  function resume() {
    state.paused = false;
  }

  // ── Search ────────────────────────────────────────────────
  function handleSearch(query) {
    const overlay = document.getElementById('search-overlay');
    const results = document.getElementById('search-results');
    if (!overlay || !results) return;

    if (!query || query.trim().length < 2) {
      overlay.classList.add('hidden');
      return;
    }

    const q = query.toLowerCase();
    const matches = state.questions
      .map((question, i) => ({ question, i }))
      .filter(({ question }) => question.question.toLowerCase().includes(q))
      .slice(0, 20);

    if (matches.length === 0) {
      overlay.classList.add('hidden');
      return;
    }

    results.innerHTML = '';
    matches.forEach(({ question, i }) => {
      const item = document.createElement('div');
      item.className = 'search-result-item';
      item.innerHTML = `
        <div class="sri-num">Q${i + 1}</div>
        <div class="sri-text">${escHtml(question.question.substring(0, 100))}${question.question.length > 100 ? '…' : ''}</div>
      `;
      item.addEventListener('click', () => {
        jumpTo(i);
        overlay.classList.add('hidden');
        const searchInput = document.getElementById('question-search');
        if (searchInput) searchInput.value = '';
      });
      results.appendChild(item);
    });

    overlay.classList.remove('hidden');
  }

  // ── Keyboard shortcuts ────────────────────────────────────
  function handleKey(e) {
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

    switch (e.key) {
      case 'ArrowRight':
      case 'n':
      case 'N':
        goNext();
        break;
      case 'ArrowLeft':
      case 'p':
      case 'P':
        goPrev();
        break;
      case '1': selectAnswerByKey(0); break;
      case '2': selectAnswerByKey(1); break;
      case '3': selectAnswerByKey(2); break;
      case '4': selectAnswerByKey(3); break;
      case 'b':
      case 'B':
        toggleBookmark();
        break;
      case 'f':
      case 'F':
        // Fullscreen handled by app.js
        break;
      case 'Escape': {
        const navPanel = document.getElementById('question-nav-panel');
        if (navPanel && !navPanel.classList.contains('hidden')) {
          navPanel.classList.add('hidden');
        }
        break;
      }
    }
  }

  function selectAnswerByKey(idx) {
    if (state.answers[state.currentIdx] !== undefined) return;
    if (idx < state.questions[state.currentIdx]?.options.length) {
      selectAnswer(idx);
    }
  }

  // ── Utility ───────────────────────────────────────────────
  function escHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Expose ────────────────────────────────────────────────
  return { init, loadSection, handleKey, pause, resume, getState: () => state };

})();
