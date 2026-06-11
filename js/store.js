/* ============================================================
   TESTIFY — STORE (Central State Management)
   ============================================================ */

window.Store = (function() {
  const STORAGE_KEY = 'testify_state';

  const defaultState = {
    // Parsed questions (raw, from file)
    questions: [],
    fileName: '',

    // Test config
    config: {
      numSections: 1,
      shuffleQuestions: true,
      shuffleAnswers: true,
      timerEnabled: false,
      timerMinutes: 30,
    },

    // Sections (arrays of question indices)
    sections: [],

    // Per-section session data
    sessions: {}, // key: sectionIndex → { answers, bookmarks, startTime, endTime, score }

    // Settings
    settings: {
      theme: 'dark-purple',
      lang: 'en',
      animations: true,
      autoSave: true,
      sound: true,
    },

    // Active quiz state (not persisted across reloads)
    quiz: null,
  };

  let state = loadState();

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // Merge with defaults to handle new keys
        return {
          ...defaultState,
          ...parsed,
          settings: { ...defaultState.settings, ...(parsed.settings || {}) },
          config:   { ...defaultState.config,   ...(parsed.config || {}) },
          quiz: null, // never restore live quiz state
        };
      }
    } catch(e) { /* ignore */ }
    return JSON.parse(JSON.stringify(defaultState));
  }

  function persist() {
    if (!state.settings.autoSave) return;
    try {
      const toSave = { ...state, quiz: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch(e) { console.warn('Store: failed to persist', e); }
  }

  function get(key) {
    if (key) return state[key];
    return state;
  }

  function set(key, value) {
    state[key] = value;
    persist();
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
    notifySubscribers('*');
  }

  // Subscribers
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

  return { get, set, update, reset, subscribe, persist };
})();
