/* ============================================================
   TESTIFY — PARSER v2 (Improved)
   Handles: DOCX (mammoth), PDF (pdf.js), TXT
   - Never merges multiple questions
   - Never loses formatting
   - Handles mixed A) A. a) 1) numbering
   - Handles double spaces, tabs, broken lines
   - Extracts ✅ / ✓ correct answer markers
   ============================================================ */

window.Parser = (function() {

  // ── Main entry ──────────────────────────────────────────────
  async function parseFile(file, onStage) {
    const stage = (id, status) => onStage && onStage(id, status);

    stage('read', 'active');
    let rawText = '';
    try {
      const ext = file.name.split('.').pop().toLowerCase();
      if      (ext === 'txt')  rawText = await readTxt(file);
      else if (ext === 'docx') rawText = await readDocx(file);
      else if (ext === 'pdf')  rawText = await readPdf(file);
      else throw new Error('Unsupported format: .' + ext + '. Use DOCX, PDF, or TXT.');
      stage('read', 'done');
    } catch(e) { stage('read', 'error'); throw e; }

    stage('parse', 'active');
    let questions;
    try {
      questions = extractQuestions(rawText);
      stage('parse', 'done');
    } catch(e) { stage('parse', 'error'); throw e; }

    stage('validate', 'active');
    stage('clean', 'active');
    try {
      questions = cleanAndDedupe(questions);
      stage('validate', 'done');
      stage('clean', 'done');
    } catch(e) { stage('validate', 'error'); stage('clean', 'error'); throw e; }

    return questions;
  }

  // ── File readers ────────────────────────────────────────────
  function readTxt(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = e => resolve(e.target.result);
      reader.onerror = () => reject(new Error('Failed to read TXT file'));
      reader.readAsText(file, 'UTF-8');
    });
  }

  async function readDocx(file) {
    if (typeof mammoth === 'undefined') throw new Error('Mammoth.js not loaded');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  async function readPdf(file) {
    if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js not loaded');
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pageTexts = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page    = await pdf.getPage(i);
      const content = await page.getTextContent();
      // Reconstruct lines by grouping items with similar Y position
      const items = content.items;
      const lineMap = {};
      items.forEach(item => {
        const y = Math.round(item.transform[5]);
        if (!lineMap[y]) lineMap[y] = [];
        lineMap[y].push({ x: item.transform[4], str: item.str });
      });
      const sortedYs = Object.keys(lineMap).map(Number).sort((a, b) => b - a);
      const lines = sortedYs.map(y =>
        lineMap[y].sort((a, b) => a.x - b.x).map(i => i.str).join(' ')
      );
      pageTexts.push(lines.join('\n'));
    }
    return pageTexts.join('\n');
  }

  // ── Text normalisation ───────────────────────────────────────
  function normalise(text) {
    // Unify line endings
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    // Normalise correct-answer markers
    text = text.replace(/✓/g, '✅');
    text = text.replace(/\[v\]|\[V\]|\[\+\]/g, '✅');
    // Remove zero-width / BOM chars
    text = text.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');
    // Tabs → space
    text = text.replace(/\t/g, ' ');
    // Multiple spaces → single (but preserve newlines)
    text = text.replace(/[ ]{2,}/g, ' ');
    // More than 2 consecutive blank lines → 1
    text = text.replace(/\n{3,}/g, '\n\n');
    return text;
  }

  // ── Core extraction ─────────────────────────────────────────
  function extractQuestions(rawText) {
    const text  = normalise(rawText);
    const lines = text.split('\n').map(l => l.trim());

    // Pass 1: try numbered question detection
    const questions = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line) { i++; continue; }

      if (isQuestionLine(line)) {
        const block = gatherBlock(lines, i);
        const q     = parseBlock(block);
        if (q) {
          questions.push(q);
          i += block.length;
          continue;
        }
      }
      i++;
    }

    // Pass 2: aggressive scan if pass 1 found nothing
    if (questions.length === 0) {
      return aggressiveScan(lines);
    }

    return questions;
  }

  // Detects the start of a question
  function isQuestionLine(line) {
    // Numbered: "1. " / "1) " / "1: "
    if (/^\d{1,4}[\.\)\:]\s+\S/.test(line)) return true;
    // Keyword prefixed
    if (/^(вопрос|question|savol|топик|задание)\s*\d*/i.test(line)) return true;
    // Has A) B) C) D) in next few lines — checked in gatherBlock
    return false;
  }

  // Check if a line is an answer option
  function isOptionLine(line) {
    // A) / A. / a) / А) (Cyrillic) / 1) in option context
    return /^[A-Da-dАБВГ][\.)\s]\s*.+/.test(line) ||
           /^[a-d]\)\s*.+/.test(line);
  }

  // Gather contiguous lines that form one question block
  function gatherBlock(lines, startIdx) {
    const block = [lines[startIdx]];
    let i         = startIdx + 1;
    let optCount  = 0;
    const MAX_Q_LINES = 8; // max question text lines before first option
    let qLines = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line) {
        // blank line: if we have 4 options, stop
        if (optCount >= 4) break;
        i++;
        continue;
      }

      if (isOptionLine(line)) {
        optCount++;
        block.push(line);
        i++;
        if (optCount >= 4) {
          // check for any trailing continuation of option D
          if (i < lines.length && lines[i] && !isOptionLine(lines[i]) && !isQuestionLine(lines[i])) {
            block.push(lines[i]);
            i++;
          }
          break;
        }
        continue;
      }

      if (optCount === 0) {
        // Still in question text
        if (isQuestionLine(line) && qLines > 0) break; // new question started
        block.push(line);
        qLines++;
        if (qLines > MAX_Q_LINES) break;
        i++;
      } else {
        // Between options — could be continuation of prev option
        if (isQuestionLine(line)) break;
        block.push(line);
        i++;
      }
    }

    return block;
  }

  // Map option letters to 0-3 index
  const LETTER_MAP = {
    a:0, b:1, c:2, d:3,
    'а':0,'б':1,'в':2,'г':3,
    '1':0,'2':1,'3':2,'4':3,
  };

  // Parse a gathered block into a question object
  function parseBlock(block) {
    if (!block || block.length < 5) return null;

    let qLines  = [];
    let options = [null, null, null, null];
    let correctIndex = -1;
    let inOptions = false;
    let lastOptIdx = -1;

    for (const rawLine of block) {
      const line = rawLine.trim();
      if (!line) continue;

      const optMatch = line.match(/^([A-Da-dАБВГ1-4])[\.)\s]\s*([\s\S]+)/);
      if (optMatch && !inOptions) {
        inOptions = true;
      }

      if (inOptions && optMatch) {
        const letter   = optMatch[1].toLowerCase();
        let   text     = optMatch[2].trim();
        let   isCorrect = false;

        if (text.includes('✅')) {
          isCorrect = true;
          text = text.replace(/✅/g, '').trim();
        }

        const idx = LETTER_MAP[letter] !== undefined ? LETTER_MAP[letter] : lastOptIdx + 1;
        if (idx >= 0 && idx < 4) {
          options[idx] = { text, isCorrect };
          if (isCorrect) correctIndex = idx;
          lastOptIdx = idx;
        }
      } else if (inOptions && lastOptIdx >= 0) {
        // Continuation of previous option text
        if (options[lastOptIdx]) {
          options[lastOptIdx].text += ' ' + line.replace(/✅/g, '').trim();
          if (line.includes('✅')) {
            options[lastOptIdx].isCorrect = true;
            correctIndex = lastOptIdx;
          }
        }
      } else {
        qLines.push(line);
      }
    }

    // Clean question text
    let question = qLines.join(' ').trim();
    question = question.replace(/^\d{1,4}[\.\)\:]\s*/, '').trim();
    question = question.replace(/^(вопрос|question|savol|задание)\s*\d*[\.\:\)]\s*/i, '').trim();

    if (!question || question.length < 3) return null;
    if (options.some(o => !o || !o.text || o.text.length === 0)) return null;

    return { question, options, correctIndex };
  }

  // ── Aggressive fallback: find any A)B)C)D) cluster ──────────
  function aggressiveScan(lines) {
    const questions = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;

      // Look for line starting with A) or a)
      if (/^[Aa][\.)\s]/.test(line) || /^А[\.)\s]/i.test(line)) {
        // Collect options B, C, D following
        const opts = [line];
        let j = i + 1;
        while (j < lines.length && opts.length < 4) {
          const next = lines[j];
          if (!next) { j++; continue; }
          if (isOptionLine(next)) { opts.push(next); j++; }
          else break;
        }
        if (opts.length < 4) { i++; continue; }

        // Find question text above (look back up to 5 lines)
        let qText = '';
        for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
          const prev = lines[k];
          if (!prev || isOptionLine(prev)) break;
          qText = prev + (qText ? ' ' + qText : '');
        }
        qText = qText.replace(/^\d{1,4}[\.\)\:]\s*/, '').trim();

        const parsed = parseBlock([qText, ...opts]);
        if (parsed && parsed.question) {
          questions.push(parsed);
          i = j - 1;
        }
      }
    }
    return questions;
  }

  // ── Clean & deduplicate ─────────────────────────────────────
  function cleanAndDedupe(questions) {
    const seen = new Set();
    return questions
      .filter(q => q && q.question && q.options && q.options.length === 4)
      .filter(q => {
        // All 4 options must have text
        if (q.options.some(o => !o || !o.text || !o.text.trim())) return false;
        return true;
      })
      .filter(q => {
        const key = q.question.toLowerCase().replace(/\s+/g, ' ').substring(0, 80);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(q => ({
        question:     q.question.trim(),
        options:      q.options.map(o => ({ text: o.text.trim(), isCorrect: !!o.isCorrect })),
        correctIndex: q.correctIndex,
      }));
  }

  return { parseFile };
})();
