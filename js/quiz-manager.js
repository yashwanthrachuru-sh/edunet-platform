// ============================================================
// js/quiz-manager.js — EduNet Quiz Manager
//
// Renders MCQ quiz, tracks answers, scores, and fires callbacks
// for pass (≥70%) and fail. Retry is always allowed.
// ============================================================
'use strict';

window.QuizManager = (function () {

  const PASS_THRESHOLD = 70; // percent

  // ── State ────────────────────────────────────────────────────
  let _quizzes = [];
  let _answers = {};      // questionId → selectedOption
  let _submitted = false;
  let _lessonId = null;
  let _containerId = null;

  // Callbacks set by orchestrator
  let onPassCallback = null;
  let onFailCallback = null;

  // ── Render quiz into container ───────────────────────────────
  function render(quizzes, containerId, lessonId) {
    _quizzes = quizzes || [];
    _containerId = containerId || 'quizContainer';
    _lessonId = lessonId;
    _answers = {};
    _submitted = false;

    const container = document.getElementById(_containerId);
    if (!container) return;

    if (!_quizzes.length) {
      container.innerHTML = RoadmapUI.emptyState('📝', 'No Quiz Available', 'This lesson does not have a quiz yet.');
      return;
    }

    const totalQ = _quizzes.length;
    const minCorrect = Math.ceil((PASS_THRESHOLD / 100) * totalQ);
    const passPct = Math.round((minCorrect / totalQ) * 100);
    const passText = totalQ === 2
      ? `Answer both questions correctly (2/2 = 100%) to unlock the next lesson.`
      : `Answer all ${totalQ} questions. Score at least ${minCorrect}/${totalQ} (${passPct}%) to unlock the next lesson.`;

    container.innerHTML = `
      <div class="quiz-wrap">
        <div class="quiz-header">
          <h3 class="quiz-title">📝 Lesson Quiz</h3>
          <p class="quiz-sub">${passText}</p>
        </div>

        <div class="quiz-questions" id="quiz-questions-list">
          ${_quizzes.map((q, idx) => _renderQuestion(q, idx)).join('')}
        </div>
        <div class="quiz-footer" id="quiz-footer">
          <div class="quiz-score-preview" id="quiz-score-preview" style="display:none;"></div>
          <div style="display:flex;gap:.75rem;justify-content:flex-end;align-items:center;">
            <button class="btn btn-secondary" id="quiz-retry-btn" style="display:none;" onclick="QuizManager.retry()">🔄 Retry</button>
            <button class="btn btn-primary" id="quiz-submit-btn" onclick="QuizManager.submit()">Submit Quiz →</button>
          </div>
        </div>
      </div>`;
  }

  // ── Render single question ───────────────────────────────────
  function _renderQuestion(q, idx) {
    // Normalize question fields from both DB schema and AI-generated schema
    const qId = q.id || String(idx);
    const questionText = q.question || q.question_text || q.text || `Question ${idx + 1}`;

    // Build options array regardless of source format
    let options = [];
    if (Array.isArray(q.options)) {
      options = q.options;
    } else {
      if (q.option_a) options.push(q.option_a);
      if (q.option_b) options.push(q.option_b);
      if (q.option_c) options.push(q.option_c);
      if (q.option_d) options.push(q.option_d);
    }

    const optionLetters = ['A', 'B', 'C', 'D'];

    return `
      <div class="quiz-question-block" id="qq-${qId}" data-qid="${qId}">
        <div class="quiz-q-number">Q${idx + 1} of ${_quizzes.length}</div>
        <div class="quiz-q-text">${RoadmapUI.escapeHtml(questionText)}</div>
        <div class="quiz-options" role="radiogroup" aria-label="Question ${idx + 1} options">
          ${options.map((opt, oi) => `
            <div class="quiz-option" data-qid="${qId}" data-opt="${optionLetters[oi]}"
                 role="radio" aria-checked="false" tabindex="0"
                 onclick="QuizManager.selectOption('${qId}', '${optionLetters[oi]}')"
                 onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();QuizManager.selectOption('${qId}','${optionLetters[oi]}');}">
              <span class="quiz-opt-letter">${optionLetters[oi]}</span>
              <span class="quiz-opt-text">${RoadmapUI.escapeHtml(String(opt))}</span>
            </div>`).join('')}
        </div>
        <div class="quiz-q-feedback" id="qf-${qId}" style="display:none;"></div>
      </div>`;
  }

  // ── Normalize correct answer letter ─────────────────────────
  // FIX (Bug #2): Previously defaulted to 'A' when correct_option/answer
  // was absent, making every non-A answer wrong.
  // Now handles: DB letter ('A'), numeric index (0), or full option text.
  function _getCorrectLetter(q, idx) {
    const LETTERS = ['A', 'B', 'C', 'D'];
    const options = Array.isArray(q.options) ? q.options : [
      q.option_a, q.option_b, q.option_c, q.option_d
    ].filter(Boolean);

    // 1. Direct letter from DB (most common case after our backend fix)
    const directLetter = (q.correct_option || q.answer || '');
    if (typeof directLetter === 'string' && LETTERS.includes(directLetter.trim().toUpperCase())) {
      return directLetter.trim().toUpperCase();
    }

    // 2. Numeric index from curriculum JSON
    if (typeof q.correct === 'number' && q.correct >= 0 && q.correct <= 3) {
      return LETTERS[q.correct];
    }
    if (typeof directLetter === 'number' && directLetter >= 0 && directLetter <= 3) {
      return LETTERS[directLetter];
    }

    // 3. Full text match
    if (typeof directLetter === 'string' && directLetter.length > 1) {
      const idx2 = options.findIndex(o => o && o.trim().toLowerCase() === directLetter.trim().toLowerCase());
      if (idx2 !== -1) return LETTERS[idx2];
    }

    // 4. No valid answer found — do NOT default to 'A', return null
    //    so we can detect unanswerable questions
    console.warn('[QuizManager] Could not determine correct letter for question:', q.id || idx, q.question?.substring(0, 50));
    return null;
  }

  // ── Select an option ─────────────────────────────────────────
  function selectOption(qId, option) {
    if (_submitted) return;
    _answers[qId] = option;

    // Update visual state — only within this question block
    const block = document.getElementById(`qq-${qId}`);
    if (!block) return;
    block.querySelectorAll('.quiz-option').forEach(el => {
      const isSelected = el.dataset.opt === option;
      el.classList.toggle('selected', isSelected);
      el.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });
  }

  // ── Submit quiz ───────────────────────────────────────────────
  async function submit() {
    if (_submitted) return;

    // Check all answered
    const unanswered = _quizzes.filter(q => {
      const qId = q.id || String(_quizzes.indexOf(q));
      return !_answers[qId];
    });
    if (unanswered.length > 0) {
      RoadmapUI.showToast(`Please answer all ${unanswered.length} remaining question${unanswered.length > 1 ? 's' : ''}.`, 'warning');
      return;
    }

    _submitted = true;

    // Disable submit button
    const submitBtn = document.getElementById('quiz-submit-btn');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Grading...'; }

    // ── Score locally using normalized correct letter ──────────
    // FIX (Bug #2): Use _getCorrectLetter() which handles all formats.
    // Previously: q.answer || q.correct_option || 'A' — defaulted to 'A',
    // making every non-A answer incorrect.
    let correct = 0;
    _quizzes.forEach((q, idx) => {
      const qId = q.id || String(idx);
      const selected = _answers[qId];
      const correctLetter = _getCorrectLetter(q, idx);
      // Only count if we know the correct answer
      if (correctLetter && selected && selected.toUpperCase() === correctLetter) correct++;
    });

    // If ALL questions have null correct_letter (purely server-side quiz),
    // we must use the backend's score. Set locally to -1 as sentinel.
    const hasLocalAnswers = _quizzes.some((q, idx) => _getCorrectLetter(q, idx) !== null);
    let score = hasLocalAnswers ? Math.round((correct / _quizzes.length) * 100) : -1;
    let passed = score >= PASS_THRESHOLD;

    // ── POST to backend (non-blocking but we need the result) ───
    try {
      const { apiFetch } = window.EduNetAPI;
      const submitRes = await apiFetch(`/api/lessons/${_lessonId}/quiz/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: _answers, score, passed })
      });
      // FIX: If local score was -1 (unknown correct answers), use backend score
      if (score === -1 && submitRes && typeof submitRes.score === 'number') {
        score = submitRes.score;
        correct = submitRes.correct || 0;
        passed = submitRes.passed || score >= PASS_THRESHOLD;
        // Rebuild _answers feedback from backend results for reveal
        if (Array.isArray(submitRes.results)) {
          submitRes.results.forEach(r => {
            const q = _quizzes.find(qq => String(qq.id) === String(r.id) || String(qq.id) === String(r.quiz_id));
            if (q) {
              // Attach correct_option so _revealAnswers works
              q.correct_option = r.correct_option;
            }
          });
        }
      }
    } catch (e) {
      console.warn('[QuizManager] Backend quiz submit failed (non-fatal):', e.message);
    }

    // ── Reveal answers ────────────────────────────────────────
    _revealAnswers(score, passed, correct);

    // ── Fire callbacks ────────────────────────────────────────
    if (passed) {
      if (typeof onPassCallback === 'function') onPassCallback(_lessonId, score);
    } else {
      if (typeof onFailCallback === 'function') onFailCallback(_lessonId, score);
    }
  }

  // ── Reveal correct/wrong answers ─────────────────────────────
  function _revealAnswers(score, passed, correctCount) {
    _quizzes.forEach((q, idx) => {
      const qId = q.id || String(idx);
      const selected = _answers[qId];
      // FIX (Bug #2): Use _getCorrectLetter for reveal, not hardcoded fallback
      const correctAnswer = _getCorrectLetter(q, idx);
      const block = document.getElementById(`qq-${qId}`);
      if (!block) return;

      block.querySelectorAll('.quiz-option').forEach(el => {
        const opt = el.dataset.opt;
        el.classList.remove('selected');
        el.style.pointerEvents = 'none';
        el.setAttribute('aria-checked', 'false');
        if (correctAnswer && opt === correctAnswer) {
          el.classList.add('correct');
        } else if (opt === selected && selected !== correctAnswer) {
          el.classList.add('wrong');
        }
      });

      // Show explanation if available
      const feedbackEl = document.getElementById(`qf-${qId}`);
      const explanation = q.explanation || q.structured_explanation || '';
      const isCorrect = correctAnswer ? (selected === correctAnswer) : false;
      if (feedbackEl) {
        feedbackEl.style.display = 'block';
        feedbackEl.innerHTML = `<div class="quiz-explanation">
          <span class="${isCorrect ? 'quiz-correct-tag' : 'quiz-wrong-tag'}">${isCorrect ? '✓ Correct' : (correctAnswer ? '✗ Incorrect' : '⚠ Graded by server')}</span>
          ${correctAnswer && !isCorrect ? `<span style="font-size:12px;color:var(--emerald);margin-left:.5rem;">Correct: <strong>${correctAnswer}</strong></span>` : ''}
          ${explanation ? `<span style="color:var(--mist);font-size:13px;margin-left:.5rem;">${RoadmapUI.escapeHtml(explanation)}</span>` : ''}
        </div>`;
      }
    });

    // ── Score summary ────────────────────────────────────────
    const actualCorrect = typeof correctCount === 'number' ? correctCount : 0;
    const scorePreview = document.getElementById('quiz-score-preview');
    if (scorePreview) {
      scorePreview.style.display = 'flex';
      scorePreview.innerHTML = passed
        ? `<div class="quiz-pass-banner">
            🎉 <strong>You passed!</strong> Score: <strong>${score}%</strong> &nbsp;(${actualCorrect}/${_quizzes.length} correct)
            <br><small>Next lesson has been unlocked! →</small>
           </div>`
        : `<div class="quiz-fail-banner">
            😔 <strong>Not quite.</strong> Score: <strong>${score}%</strong> — need ≥${PASS_THRESHOLD}% to pass.
            <br><small>Review the material above and try again.</small>
           </div>`;
    // ── Update buttons ───────────────────────────────────────
    const submitBtn = document.getElementById('quiz-submit-btn');
    const retryBtn = document.getElementById('quiz-retry-btn');
    if (submitBtn) submitBtn.style.display = 'none';
    if (retryBtn) retryBtn.style.display = 'inline-flex';
  }

  // ── Retry quiz ───────────────────────────────────────────────
  function retry() {
    render(_quizzes, _containerId, _lessonId);
  }

  // ── Check if quiz is passed (from stage engine localStorage) ─
  function isPassed() {
    if (!_lessonId || !window.StageEngine) return false;
    try {
      const lsp = window.StageEngine.LessonStageProgress.load(_lessonId);
      return !!lsp?.quizPassed;
    } catch (e) {
      return false;
    }
  }

  // ── Get current score ────────────────────────────────────────
  function getScore() {
    if (!_quizzes.length) return 0;
    let correct = 0;
    _quizzes.forEach((q, idx) => {
      const qId = q.id || String(idx);
      const selected = _answers[qId];
      // FIX (Bug #2): Use _getCorrectLetter for consistent scoring
      const correctLetter = _getCorrectLetter(q, idx);
      if (correctLetter && selected && selected.toUpperCase() === correctLetter) correct++;
    });
    return Math.round((correct / _quizzes.length) * 100);
  }

  // ── Reset all state ──────────────────────────────────────────
  function reset() {
    _quizzes = [];
    _answers = {};
    _submitted = false;
    _lessonId = null;
    _containerId = null;
  }

  // ── Public API ───────────────────────────────────────────────
  const api = {
    render,
    selectOption,
    submit,
    retry,
    reset,
    isPassed,
    getScore,
    get onPassCallback() { return onPassCallback; },
    set onPassCallback(fn) { onPassCallback = fn; },
    get onFailCallback() { return onFailCallback; },
    set onFailCallback(fn) { onFailCallback = fn; },
  };

  window.QuizManager = api;
  return api;

})();
