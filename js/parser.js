/* ============================================================
   TESTIFY — PARSER
   Handles: DOCX (mammoth), PDF (pdf.js), TXT
   Detects questions with A) B) C) D) pattern
   Extracts ✅ correct answer markers
   ============================================================ */

window.Parser = (function() {

  // ── Main entry ─────────────────────────────────────────────
  async function parseFile(file, onStage) {
    const stage = (id, status) => onStage && onStage(id, status);

    stage('read', 'active');
    let rawText = '';

    try {
      const ext = file.name.split('.').pop().toLowerCase();

      if (ext === 'txt') {
        rawText = await readTxt(file);
      } else if (ext === 'docx') {
        rawText = await readDocx(file);
      } else if (ext === 'pdf') {
        rawText = await readPdf(file);
      } else {
        throw new Error('Unsupported file format: ' + ext);
      }
      stage('read', 'done');
    } catch(e) {
      stage('read', 'error');
      throw e;
    }

    stage('parse', 'active');
    let questions;
    try {
      questions = extractQuestions(rawText);
      stage('parse', 'done');
    } catch(e) {
      stage('parse', 'error');
      throw e;
    }

    stage('validate', 'active');
    stage('clean', 'active');
    try {
      questions = cleanQuestions(questions);
      stage('validate', 'done');
      stage('clean', 'done');
    } catch(e) {
      stage('validate', 'error');
      stage('clean', 'error');
      throw e;
    }

    return questions;
  }

  // ── Readers ─────────────────────────────────────────────────
  function readTxt(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = () => reject(new Error('Failed to read TXT file'));
      reader.readAsText(file, 'UTF-8');
    });
  }

  async function readDocx(file) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  async function readPdf(file) {
    // Configure pdf.js worker
    if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js not loaded');
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join(' ');
      fullText += pageText + '\n';
    }
    return fullText;
  }

  // ── Question Extraction ──────────────────────────────────────
  /*
   * Strategy: locate question blocks using multiple heuristics
   * Each block must have a question line + exactly 4 options (A-D)
   *
   * Supported formats:
   *   1. "1. Question text\nA) ...\nB) ...\nC) ...\nD) ..."
   *   2. "1) Question text\nA) ...\nB) ...\nC) ...\nD) ..."
   *   3. "Вопрос 1: ...\nA) ...\nB) ...\nC) ...\nD) ..."
   *   4. Plain numbered list with A) B) C) D) options
   *
   * Correct answer: option line ending with ✅ (or ✓)
   */
  function extractQuestions(text) {
    // Normalize line endings
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Normalize correct answer markers
    text = text.replace(/✓/g, '✅');

    // Pre-clean: remove zero-width spaces, BOM, extra spaces
    text = text.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');
    text = text.replace(/[ \t]+/g, ' ');

    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    const questions = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Try to detect question start
      if (isQuestionStart(line, i, lines)) {
        const block = collectBlock(lines, i);
        const parsed = parseBlock(block);
        if (parsed) {
          questions.push(parsed);
          i += block.length;
          continue;
        }
      }
      i++;
    }

    // If no questions found with numbered detection, try aggressive mode
    if (questions.length === 0) {
      return extractQuestionsAggressive(lines);
    }

    return questions;
  }

  function isQuestionStart(line, idx, lines) {
    // Pattern: starts with number followed by . or ) or :
    if (/^\d{1,4}[\.\)]\s+\S/.test(line)) return true;
    // Pattern: "Вопрос N:" or "Question N:" or "Savol N:"
    if (/^(вопрос|question|savol|топик)\s*\d*/i.test(line)) return true;
    // Pattern: line has content and next 4 lines have A) B) C) D)
    if (idx + 4 < lines.length) {
      const nextFour = lines.slice(idx + 1, idx + 5);
      const hasABCD = nextFour.every((l, i) => {
        const letters = ['A', 'B', 'C', 'D'];
        return new RegExp('^' + letters[i] + '[\\)\\.]\\s', 'i').test(l);
      });
      if (hasABCD && line.length > 3) return true;
    }
    return false;
  }

  function collectBlock(lines, startIdx) {
    const block = [lines[startIdx]];
    let i = startIdx + 1;
    let optionsFound = 0;

    while (i < lines.length && optionsFound < 4) {
      const line = lines[i];
      if (isOptionLine(line)) {
        optionsFound++;
        block.push(line);
        i++;
      } else if (optionsFound === 0 && !isQuestionStart(line, i, lines)) {
        // Continuation of question text
        block.push(line);
        i++;
      } else if (optionsFound > 0 && optionsFound < 4) {
        // Could be continuation of option or next option
        if (isQuestionStart(line, i, lines)) break;
        block.push(line);
        i++;
      } else {
        break;
      }
    }
    return block;
  }

  function isOptionLine(line) {
    return /^[A-Da-dАБВГ][)\.][\s\S]/.test(line) ||
           /^[1-4][)\.][\s\S]/.test(line) ||
           /^[A-Da-dАБВГ]\)/.test(line);
  }

  function parseBlock(blockLines) {
    if (blockLines.length < 5) return null; // need question + 4 options minimum

    // First line(s) = question text
    let questionText = '';
    const optionLines = [];
    const optionPattern = /^([A-Da-dАБВГ1-4])[)\.][\s]*([\s\S]+)/;

    let inQuestion = true;
    for (const line of blockLines) {
      const m = line.match(optionPattern);
      if (m && inQuestion) {
        inQuestion = false;
        optionLines.push(line);
      } else if (!inQuestion && m) {
        optionLines.push(line);
      } else if (inQuestion) {
        questionText += (questionText ? ' ' : '') + line;
      } else if (!inQuestion) {
        // Continuation of previous option
        if (optionLines.length > 0) {
          optionLines[optionLines.length - 1] += ' ' + line;
        }
      }
    }

    // Clean question number from start
    questionText = questionText.replace(/^\d{1,4}[\.\)]\s*/, '').trim();
    questionText = questionText.replace(/^(вопрос|question|savol)\s*\d*[\.\:\)]\s*/i, '').trim();

    if (!questionText || optionLines.length < 4) return null;

    // Parse options
    const options = [];
    let correctIndex = -1;

    const letterMap = { a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3,
                        'а': 0, 'б': 1, 'в': 2, 'г': 3 };

    for (let idx = 0; idx < Math.min(optionLines.length, 4); idx++) {
      const line = optionLines[idx];
      const m = line.match(/^([A-Da-dАБВГ1-4])[)\.][\s]*([\s\S]+)/);
      if (!m) continue;

      const letter = m[1].toLowerCase();
      let text = m[2].trim();
      let isCorrect = false;

      // Detect ✅ marker
      if (text.includes('✅')) {
        isCorrect = true;
        text = text.replace(/✅/g, '').trim();
      }

      const optIdx = letterMap[letter] !== undefined ? letterMap[letter] : idx;
      options[optIdx] = { text, isCorrect };

      if (isCorrect) correctIndex = optIdx;
    }

    // Fill missing options
    while (options.length < 4) options.push({ text: '', isCorrect: false });

    // Validate
    if (options.some(o => !o || !o.text)) return null;
    if (correctIndex === -1) {
      // If no ✅ found, still keep question (validator will flag it)
    }

    return {
      question: questionText,
      options: options.slice(0, 4),
      correctIndex,
    };
  }

  // ── Aggressive mode: for files with irregular formatting ────
  function extractQuestionsAggressive(lines) {
    const questions = [];
    let i = 0;

    while (i < lines.length) {
      // Find any A) pattern
      if (/^A[)\.][\s]/i.test(lines[i])) {
        // Look back for question
        let qStart = Math.max(0, i - 3);
        let questionText = '';
        for (let j = qStart; j < i; j++) {
          if (lines[j] && !isOptionLine(lines[j])) {
            questionText = (questionText + ' ' + lines[j]).trim();
          }
        }
        questionText = questionText.replace(/^\d{1,4}[\.\)]\s*/, '').trim();

        // Collect A B C D
        const opts = [];
        let correctIndex = -1;
        const letterMap = { a: 0, b: 1, c: 2, d: 3 };
        let j = i;

        while (j < lines.length && opts.length < 4) {
          const m = lines[j].match(/^([A-Da-d])[)\.][\s]*([\s\S]+)/);
          if (m) {
            const letter = m[1].toLowerCase();
            let text = m[2].trim();
            let isCorrect = false;
            if (text.includes('✅')) {
              isCorrect = true;
              text = text.replace(/✅/g, '').trim();
            }
            const idx = letterMap[letter] !== undefined ? letterMap[letter] : opts.length;
            opts[idx] = { text, isCorrect };
            if (isCorrect) correctIndex = idx;
            j++;
          } else {
            break;
          }
        }

        if (questionText && opts.length === 4 && opts.every(o => o && o.text)) {
          questions.push({ question: questionText, options: opts, correctIndex });
          i = j;
          continue;
        }
      }
      i++;
    }

    return questions;
  }

  // ── Clean & Deduplicate ─────────────────────────────────────
  function cleanQuestions(questions) {
    const seen = new Set();
    return questions
      .filter(q => q && q.question && q.options && q.options.length === 4)
      .filter(q => {
        const key = q.question.toLowerCase().replace(/\s+/g, '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(q => ({
        ...q,
        question: q.question.trim(),
        options: q.options.map(o => ({ ...o, text: o.text.trim() })),
      }));
  }

  return { parseFile };
})();
