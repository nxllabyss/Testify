# ⚡ Testify — Intelligent Testing Platform

A complete, production-ready, offline-capable SPA that transforms DOCX, PDF, and TXT test files into interactive quizzes.

---

## 📁 Project Structure

```
testify/
├── index.html                  # App shell — all pages, modals, markup
├── css/
│   ├── theme.css               # CSS custom properties — Dark Purple & Dark Yellow
│   ├── main.css                # Layout, pages, components
│   ├── components.css          # Buttons, glassmorphism cards
│   └── animations.css          # Keyframes, transitions
└── js/
    ├── i18n.js                 # Translations: EN / RU / UZ + t() helper
    ├── store.js                # Central state, localStorage persistence
    ├── audio.js                # Web Audio API — correct/wrong sounds
    ├── parser.js               # DOCX / PDF / TXT parser — question extraction
    ├── validator.js            # Question validation — generates detailed report
    ├── export.js               # PDF (print) and TXT download export
    ├── router.js               # SPA hash router with page guards
    ├── upload-page.js          # File drag-drop, parse pipeline, stage UI
    ├── validation-page.js      # Validation report render
    ├── settings-page.js        # Theme, lang, toggles, clear data
    ├── section-page.js         # Config (sections/shuffle/timer) + section grid
    ├── quiz-page.js            # Full quiz engine — render, answer, navigate
    ├── results-page.js         # Score ring, chart, review, export
    ├── about-page.js           # About page hook
    └── app.js                  # Orchestrator — init, nav, shortcuts, toast, modal
```

---

## 🚀 How to Run

1. Extract the ZIP.
2. Open `index.html` in any modern browser (Chrome, Firefox, Edge, Safari).
3. **No server required.** Works fully offline.

> ⚠️ PDF parsing requires the browser to load PDF.js from CDN on first use. DOCX and TXT work 100% offline after the CDN scripts are cached.

---

## 📄 Supported File Formats

| Format | Library | Notes |
|--------|---------|-------|
| `.txt` | Native FileReader | UTF-8, any encoding |
| `.docx` | Mammoth.js 1.6 | Full text extraction |
| `.pdf`  | PDF.js 3.11 | Multi-page, text-based PDFs |

---

## ✅ Question File Format

Each question must follow this pattern:

```
1. Question text here
A) First option
B) Second option ✅
C) Third option
D) Fourth option
```

- **Correct answer**: marked with `✅` after the option text.
- The `✅` marker is **never shown** to the user during the test.
- Supports Uzbek, Russian, and English text (UTF-8).
- Parser handles inconsistent spacing, mixed line endings, and broken formatting.

---

## 🧩 Feature Summary

### File Processing
- Drag-and-drop or click-to-upload
- 4-stage parsing pipeline with visual progress (Read → Detect → Validate → Clean)
- Automatic formatting repair
- UTF-8 support (Uzbek, Russian, English)
- Deduplication — never merges or duplicates questions

### Validation
- Checks every question for: text, 4 options, exactly 1 correct answer
- Detailed error and warning report with question numbers
- Can proceed with warnings; blocked on zero valid questions

### Test Configuration
- 1–10 sections with automatic equal distribution
- Section preview shows question count per section
- Fisher-Yates shuffling for questions and answers independently
- Optional countdown timer per section (1–180 minutes)

### Quiz Engine
- Correct answer mapping preserved after shuffle
- Immediate feedback (✔ Correct / ✖ Incorrect) — correct answer never revealed
- Previous/Next navigation — Next blocked until answer selected
- Question navigator panel (jump to any question)
- Bookmark questions with 🔖
- In-quiz search across all questions
- Auto-save after every answer
- Progress restored after page refresh

### Keyboard Shortcuts
| Key | Action |
|-----|--------|
| `1` `2` `3` `4` | Select answer A/B/C/D |
| `→` or `N` | Next question |
| `←` or `P` | Previous question |
| `B` | Bookmark |
| `F` | Fullscreen |
| `Esc` | Close panels |

### Results
- Animated score ring (SVG)
- Performance rating: Excellent / Good / Average / Needs Practice
- Correct / Wrong / Total / Time stats
- Visual answer grid chart (green = correct, red = wrong)
- Review wrong answers, all answers, or bookmarked only
- Export results to **PDF** (print dialog) or **TXT** (download)
- Retry section (resets with new shuffle)

### UI / UX
- **Dark Purple** and **Dark Yellow** themes — switch instantly
- **English, Russian, Uzbek** interface — questions always shown as-is
- Glassmorphism cards, smooth animations, glow effects
- Fully responsive (mobile, tablet, desktop)
- Touch-friendly
- Accessibility: keyboard navigation throughout

### Settings
- Theme, Language, Animations toggle
- Shuffle Questions / Answers toggle
- Auto-save Progress toggle
- Sound Effects toggle
- Clear All Data (with confirmation)

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Markup | HTML5 |
| Styling | CSS3 (custom properties, grid, flexbox, animations) |
| Logic | Vanilla JavaScript (ES6+, no framework) |
| PDF parsing | PDF.js 3.11.174 (CDN) |
| DOCX parsing | Mammoth.js 1.6.0 (CDN) |
| Persistence | localStorage |
| Audio | Web Audio API (no files) |
| Fonts | Inter + JetBrains Mono (Google Fonts) |

---

## ⚙️ Performance

- Tested with 1,000+ questions — no lag
- Lazy rendering: only the current question card is painted
- Canvas-based results chart (no chart library dependency)
- No build step, no bundler, no dependencies to install

---

## 📦 Version

**v2.0.0** — June 2026
