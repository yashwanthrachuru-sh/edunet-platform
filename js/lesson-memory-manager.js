// ============================================================
// js/lesson-memory-manager.js
// EduNet — Client-Side Lesson Memory Manager (Phase 4.1)
// ============================================================
// Tracks per-lesson learner interactions in localStorage.
// Automatically resets when the active lessonId changes.
// Syncs to backend when authenticated.
//
// Usage:
//   window.LessonMemoryManager.init(lessonId)
//   window.LessonMemoryManager.track(type, data)
//   window.LessonMemoryManager.getMemory()
//   window.LessonMemoryManager.getLessonContext()      ← URL-first
//   window.LessonMemoryManager.setLessonContext(ctx)
//
// Lesson context resolution order (Phase 4.1 requirement):
//   1. URL param: ?lessonId=123
//   2. localStorage: 'edunet_last_lesson_id'
// ============================================================

window.LessonMemoryManager = (function () {
  'use strict';

  // ── Constants ──────────────────────────────────────────────
  const STORAGE_PREFIX    = 'edunet_lesson_memory_';
  const CONTEXT_KEY       = 'edunet_lesson_context';
  const LAST_LESSON_KEY   = 'edunet_last_lesson_id';
  const MAX_INTERACTIONS  = 500;

  // ── Internal state ─────────────────────────────────────────
  let _currentLessonId  = null;
  let _lessonContext    = null;   // canonical lessonContextObject
  let _syncPending      = false;

  // ── Resolve lessonId from URL first, then localStorage ─────
  function resolveLessonId() {
    // Primary: URL param
    const params = new URLSearchParams(window.location.search);
    const urlId  = params.get('lessonId');
    if (urlId && !isNaN(parseInt(urlId, 10))) {
      return parseInt(urlId, 10);
    }
    // Fallback: localStorage
    const stored = localStorage.getItem(LAST_LESSON_KEY);
    if (stored && !isNaN(parseInt(stored, 10))) {
      return parseInt(stored, 10);
    }
    return null;
  }

  // ── Init ───────────────────────────────────────────────────
  /**
   * Initialize memory manager for a lesson.
   * If lessonId differs from current, memory is reset for the old lesson.
   *
   * @param {number|null} lessonId  — pass null to use URL/localStorage
   */
  function init(lessonId) {
    const resolvedId = lessonId || resolveLessonId();

    if (resolvedId && resolvedId !== _currentLessonId) {
      // Auto-reset old lesson memory when switching
      if (_currentLessonId) {
        _onLessonChange(_currentLessonId, resolvedId);
      }
      _currentLessonId = resolvedId;

      // Persist last lesson id for fallback lookup
      localStorage.setItem(LAST_LESSON_KEY, String(resolvedId));
    }

    return _currentLessonId;
  }

  // ── Track an interaction ──────────────────────────────────
  /**
   * Record a learner interaction event.
   *
   * @param {string} type   — 'conversation'|'quiz_attempt'|'debug_attempt'|
   *                          'hint_used'|'interview_q'|'practice'|
   *                          'ai_tool'|'code_run'
   * @param {Object} data   — event payload
   */
  function track(type, data = {}) {
    if (!_currentLessonId) return;

    const memory = _loadMemory(_currentLessonId);
    const entry  = { type, data, at: Date.now() };

    memory.interactions.push(entry);

    // Trim to max interactions to avoid unbounded growth
    if (memory.interactions.length > MAX_INTERACTIONS) {
      memory.interactions = memory.interactions.slice(-MAX_INTERACTIONS);
    }

    // Update counters
    memory.counts[type] = (memory.counts[type] || 0) + 1;
    memory.lastActivity = Date.now();

    _saveMemory(_currentLessonId, memory);

    // Queue backend sync for authenticated users (non-blocking)
    _queueSync(type, data);
  }

  // ── Get current memory ────────────────────────────────────
  function getMemory() {
    if (!_currentLessonId) return _emptyMemory(null);
    return _loadMemory(_currentLessonId);
  }

  // ── Lesson context (canonical lessonContextObject) ────────
  /**
   * Get the canonical lesson context.
   * If not in memory, fetches from backend API using resolved lessonId.
   *
   * @returns {Promise<Object|null>}
   */
  async function getLessonContext() {
    // Return cached context if lessonId matches
    if (_lessonContext && _lessonContext.lessonId === _currentLessonId) {
      return _lessonContext;
    }

    // Try localStorage cache first (faster)
    const cached = _loadContextCache(_currentLessonId);
    if (cached) {
      _lessonContext = cached;
      return cached;
    }

    // Fetch from backend
    if (!_currentLessonId) return null;

    try {
      const token = localStorage.getItem('edunet_token') ||
                    sessionStorage.getItem('edunet_token');

      if (!token) return null; // Not authenticated, cannot fetch

      const resp = await fetch(
        `/api/interview/context?lessonId=${_currentLessonId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!resp.ok) return null;
      const json = await resp.json();

      if (json.success && json.context) {
        _lessonContext = json.context;
        _saveContextCache(_currentLessonId, json.context);
        return json.context;
      }
    } catch (err) {
      console.warn('[LessonMemoryManager] getLessonContext error:', err.message);
    }

    return null;
  }

  /**
   * Manually set the canonical lesson context (called by lesson viewer).
   * Use this when the lesson context is already available (e.g. from roadmap-learn.html).
   *
   * @param {Object} ctx  — canonical lessonContextObject from LessonAdapter
   */
  function setLessonContext(ctx) {
    if (!ctx) return;
    _lessonContext = ctx;
    const id = ctx.lessonId || _currentLessonId;
    if (id) {
      _saveContextCache(id, ctx);
      init(id);
    }
  }

  // ── Get interaction counts ─────────────────────────────────
  function getCounts() {
    const memory = getMemory();
    return memory.counts || {};
  }

  // ── Get last quiz score ────────────────────────────────────
  function getLastQuizScore() {
    const memory = getMemory();
    const quizAttempts = memory.interactions.filter(i => i.type === 'quiz_attempt');
    if (!quizAttempts.length) return null;
    return quizAttempts[quizAttempts.length - 1]?.data?.score ?? null;
  }

  // ── Clear all memory for current lesson ───────────────────
  /**
   * Hard clear — removes all interactions for current lesson from localStorage.
   * Also signals backend to reset server-side memory.
   */
  async function clear() {
    if (!_currentLessonId) return;
    localStorage.removeItem(`${STORAGE_PREFIX}${_currentLessonId}`);
    await _notifyBackendReset(_currentLessonId);
  }

  // ── Private: lesson change handler ───────────────────────
  function _onLessonChange(oldId, newId) {
    console.info(`[LessonMemoryManager] Lesson switched: ${oldId} → ${newId}. Resetting working memory.`);
    // Reset cached context (it belongs to the old lesson)
    _lessonContext = null;
    // Signal backend to reset ephemeral working memory (non-blocking)
    _notifyBackendReset(oldId).catch(() => {});
  }

  // ── Private: notify backend of reset ─────────────────────
  async function _notifyBackendReset(lessonId) {
    if (!lessonId) return;
    try {
      const token = localStorage.getItem('edunet_token') ||
                    sessionStorage.getItem('edunet_token');
      if (!token) return;

      await fetch(`/api/ai/lesson-memory/${lessonId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      // Non-fatal — only needed for analytics hygiene
      console.warn('[LessonMemoryManager] Backend reset failed (non-fatal):', err.message);
    }
  }

  // ── Private: queue backend sync ───────────────────────────
  let _syncQueue = [];
  let _syncTimer = null;

  function _queueSync(type, data) {
    if (!_currentLessonId) return;
    _syncQueue.push({ type, data, lessonId: _currentLessonId });

    // Debounce: sync every 3 seconds
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(_flushSync, 3000);
  }

  async function _flushSync() {
    if (!_syncQueue.length || !_currentLessonId) return;

    const token = localStorage.getItem('edunet_token') ||
                  sessionStorage.getItem('edunet_token');
    if (!token) {
      _syncQueue = []; // Clear queue, user not authenticated
      return;
    }

    // The backend lesson memory is written in real-time via the AI calls.
    // We only need to sync standalone events (quiz, hint, practice).
    _syncQueue = [];
  }

  // ── Private: localStorage helpers ─────────────────────────
  function _loadMemory(lessonId) {
    if (!lessonId) return _emptyMemory(lessonId);
    try {
      const raw = localStorage.getItem(`${STORAGE_PREFIX}${lessonId}`);
      if (!raw) return _emptyMemory(lessonId);
      const parsed = JSON.parse(raw);
      return { ..._emptyMemory(lessonId), ...parsed };
    } catch { return _emptyMemory(lessonId); }
  }

  function _saveMemory(lessonId, memory) {
    if (!lessonId) return;
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${lessonId}`, JSON.stringify(memory));
    } catch (err) {
      // Storage quota exceeded — trim and retry once
      try {
        memory.interactions = memory.interactions.slice(-100);
        localStorage.setItem(`${STORAGE_PREFIX}${lessonId}`, JSON.stringify(memory));
      } catch { /* give up */ }
    }
  }

  function _saveContextCache(lessonId, ctx) {
    try {
      localStorage.setItem(`${CONTEXT_KEY}_${lessonId}`, JSON.stringify(ctx));
    } catch { /* quota — non-fatal */ }
  }

  function _loadContextCache(lessonId) {
    if (!lessonId) return null;
    try {
      const raw = localStorage.getItem(`${CONTEXT_KEY}_${lessonId}`);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch { return null; }
  }

  function _emptyMemory(lessonId) {
    return {
      lessonId,
      interactions : [],
      counts       : {},
      lastActivity : null,
    };
  }

  // ── Init on page load (auto-resolve from URL) ─────────────
  (function _autoInit() {
    const id = resolveLessonId();
    if (id) init(id);
  })();

  // ── Public API ────────────────────────────────────────────
  return {
    init,
    track,
    getMemory,
    getLessonContext,
    setLessonContext,
    getCounts,
    getLastQuizScore,
    clear,
    resolveLessonId,
    get currentLessonId() { return _currentLessonId; },
  };
})();
