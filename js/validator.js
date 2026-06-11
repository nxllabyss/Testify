/* ============================================================
   TESTIFY — VALIDATOR
   Validates parsed questions, generates detailed report
   ============================================================ */

window.Validator = (function() {

  function validate(questions) {
    const errors = [];
    const warnings = [];
    let valid = 0;

    if (!questions || questions.length === 0) {
      errors.push({ type: 'fatal', msg: 'No questions detected in file.' });
      return { ok: false, errors, warnings, valid: 0, total: 0 };
    }

    questions.forEach((q, idx) => {
      const num = idx + 1;

      // Check question text
      if (!q.question || q.question.trim().length < 3) {
        errors.push({ type: 'error', qnum: num, msg: 'Question text is empty or too short.' });
        return;
      }

      // Check options count
      if (!q.options || q.options.length !== 4) {
        errors.push({ type: 'error', qnum: num, msg: `Expected 4 options, found ${q.options ? q.options.length : 0}.` });
        return;
      }

      // Check each option
      let emptyOpts = 0;
      q.options.forEach((opt, oi) => {
        if (!opt || !opt.text || opt.text.trim().length === 0) emptyOpts++;
      });

      if (emptyOpts > 0) {
        errors.push({ type: 'error', qnum: num, msg: `${emptyOpts} option(s) have empty text.` });
        return;
      }

      // Check correct answer
      if (q.correctIndex === -1 || q.correctIndex === undefined) {
        warnings.push({ type: 'warning', qnum: num, msg: 'No correct answer marked (✅). Question will not score.' });
      }

      const correctCount = q.options.filter(o => o.isCorrect).length;
      if (correctCount > 1) {
        errors.push({ type: 'error', qnum: num, msg: `${correctCount} correct answers found — only 1 allowed.` });
        return;
      }

      valid++;
    });

    const ok = errors.length === 0 && valid > 0;

    return {
      ok,
      errors,
      warnings,
      valid,
      total: questions.length,
      invalid: questions.length - valid,
    };
  }

  function renderReport(result, container) {
    container.innerHTML = '';

    // Summary cards
    const summary = document.createElement('div');
    summary.className = 'validation-summary';

    const cards = [
      { label: 'Total Questions', value: result.total, type: result.total > 0 ? 'success' : 'error' },
      { label: 'Valid', value: result.valid, type: result.valid > 0 ? 'success' : 'error' },
      { label: 'Errors', value: result.errors.length, type: result.errors.length > 0 ? 'error' : 'success' },
      { label: 'Warnings', value: result.warnings.length, type: result.warnings.length > 0 ? 'warning' : 'success' },
    ];

    cards.forEach(c => {
      const card = document.createElement('div');
      card.className = `vs-card ${c.type}`;
      card.innerHTML = `<span class="vs-num">${c.value}</span><span class="vs-label">${c.label}</span>`;
      summary.appendChild(card);
    });

    container.appendChild(summary);

    // Status banner
    const banner = document.createElement('div');
    if (result.ok) {
      banner.className = 'validation-status-banner success';
      banner.innerHTML = `✅ All ${result.valid} questions validated successfully!`;
    } else if (result.valid > 0) {
      banner.className = 'validation-status-banner warning';
      banner.innerHTML = `⚠️ ${result.valid} of ${result.total} questions are valid. Review issues below.`;
    } else {
      banner.className = 'validation-status-banner error';
      banner.innerHTML = `❌ Validation failed. No valid questions found.`;
    }
    container.appendChild(banner);

    // Errors list
    const allIssues = [...result.errors, ...result.warnings];
    if (allIssues.length > 0) {
      const errBox = document.createElement('div');
      errBox.className = 'validation-errors';
      errBox.innerHTML = `<div class="ve-header">Issues Found (${allIssues.length})</div>`;
      const list = document.createElement('ul');
      list.className = 've-list';

      allIssues.slice(0, 100).forEach(issue => {
        const li = document.createElement('li');
        li.className = 've-item';
        const icon = issue.type === 'error' ? '❌' : '⚠️';
        const qnum = issue.qnum ? `<span class="ve-qnum">Q${issue.qnum}</span> ` : '';
        li.innerHTML = `<span class="ve-icon">${icon}</span><span class="ve-msg">${qnum}${escapeHtml(issue.msg)}</span>`;
        list.appendChild(li);
      });

      if (allIssues.length > 100) {
        const li = document.createElement('li');
        li.className = 've-item';
        li.innerHTML = `<span class="ve-icon">ℹ️</span><span class="ve-msg">...and ${allIssues.length - 100} more issues.</span>`;
        list.appendChild(li);
      }

      errBox.appendChild(list);
      container.appendChild(errBox);
    }
  }

  function escapeHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return { validate, renderReport };
})();
