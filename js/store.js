/* ============================================================
   TESTIFY — STORE (Central State Management)
   Full persistence: questions, sessions, quiz state, settings
   ============================================================ */

window.Store = (function() {
  const STORAGE_KEY     = 'testify_state';
  const QUIZ_STATE_KEY  = 'testify_quiz_live';

  const defaultState = {
    questions:  [],
    fileName:   '',
    config: {
      numSections:      1,
      shuffleQuestions: true,
      shuffleAnswers:   true,
      timerEnabled:     false,
      timerMinutes:     30,
    },
    sections:   [],
    sessions:   {},
    settings: {
      theme:            'dark-purple',
      lang:             'en',
      animations:       true,
      autoSave:         true,
      sound:            true,
    },
    quiz:       null,   // live quiz state — persisted separately
    lastPage:   'home', // restore page on refresh
  };

  let state = loadState();

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const merged = {
          ...defaultState,
          ...parsed,
          settings: { ...defaultState.settings, ...(parsed.settings || {}) },
          config:   { ...defaultState.config,   ...(parsed.config   || {}) },
          quiz:     null,
        };
        // Restore live quiz state from separate key
        try {
          const liveQuiz = localStorage.getItem(QUIZ_STATE_KEY);
          if (liveQuiz) merged.quiz = JSON.parse(liveQuiz);
        } catch(e) { /* ignore */ }
        return merged;
      }
    } catch(e) { /* ignore */ }
    return JSON.parse(JSON.stringify(defaultState));
  }

  function persist() {
    try {
      const toSave = { ...state, quiz: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch(e) { console.warn('Store: persist failed', e); }
  }

  function persistQuiz(quizState) {
    try {
      if (quizState) {
        localStorage.setItem(QUIZ_STATE_KEY, JSON.stringify(quizState));
      } else {
        localStorage.removeItem(QUIZ_STATE_KEY);
      }
    } catch(e) { /* ignore */ }
  }

  function get(key) {
    if (key) return state[key];
    return state;
  }

  function set(key, value) {
    state[key] = value;
    if (key === 'quiz') {
      persistQuiz(value);
    } else {
      persist();
    }
    notifySubscribers(key);
  }

  function update(key, partial) {
    state[key] = { ...state[key], ...partial };
    persist();
    notifySubscribers(key);
  }

  function reset() {
    state = JSON.parse(JSON.stringify(defaultState));
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(QUIZ_STATE_KEY);
    notifySubscribers('*');
  }

  const subscribers = {};

  function subscribe(key, fn) {
    if (!subscribers[key]) subscribers[key] = [];
    subscribers[key].push(fn);
    return () => { subscribers[key] = subscribers[key].filter(f => f !== fn); };
  }

  function notifySubscribers(key) {
    (subscribers[key] || []).forEach(fn => fn(state[key]));
    (subscribers['*'] || []).forEach(fn => fn(state));
  }

  return { get, set, update, reset, subscribe, persist, persistQuiz };
})();
