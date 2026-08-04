// ============================================================
// js/interview-engine.js
// EduNet — Client-Side AI Mock Interview Engine Orchestrator (Phase 5)
// ============================================================
// Zero frontend-generated templates or hardcoded interview scripts.
// All reasoning, questions, evaluations, and round transitions are
// provided by backend AI service.
// ============================================================

window.InterviewEngine = (function () {
  'use strict';

  let currentSession = null;
  let onStateChangeCallbacks = [];

  function subscribe(fn) {
    if (typeof fn === 'function') onStateChangeCallbacks.push(fn);
  }

  function notify() {
    onStateChangeCallbacks.forEach(fn => fn(currentSession));
  }

  async function safeFetchJson(url, options = {}) {
    const token = localStorage.getItem('edunet_token') || sessionStorage.getItem('edunet_token');
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };

    const baseUrl = window.EduNetAPI?.API_BASE || 'http://localhost:5000';
    const fullUrl = url.startsWith('http') ? url : (baseUrl + url);

    const resp = await fetch(fullUrl, { ...options, headers });

    if (!resp.ok) {
      const errText = await resp.text();
      let msg = `HTTP ${resp.status}`;
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.message || msg;
      } catch {
        msg = errText || msg;
      }
      throw new Error(msg);
    }

    return resp.json();
  }

  async function startSession({ topic, companyId = 'google', level = 'sde1', lessonId }) {
    const resolvedLessonId = lessonId || window.LessonMemoryManager.resolveLessonId();
    console.log('[TRACE 3] js/interview-engine.js -> startSession() sending POST /api/interview/session', { topic, companyId, level, lessonId: resolvedLessonId });

    try {
      const data = await safeFetchJson('/api/interview/session', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          companyId,
          level,
          lessonId: resolvedLessonId
        })
      });

      console.log('[TRACE 3.1] js/interview-engine.js -> received /api/interview/session response:', data.success);

      if (data.success && data.session) {
        currentSession = data.session;
        notify();
        return currentSession;
      } else {
        throw new Error(data.message || 'AI Interview Service initialized with error.');
      }
    } catch (err) {
      console.error('[TRACE ERROR 3] js/interview-engine.js -> startSession error:', err.message);
      
      const errMsg = `⚠️ AI Interview Service Connection Issue (${err.message}). Please ensure the backend server on port 5000 is active.`;
      currentSession = {
        id: 'iv_err_' + Date.now(),
        topic: topic || 'Technical Interview',
        company: (companyId || 'google').toUpperCase(),
        companyId: companyId || 'google',
        level: level || 'sde1',
        rounds: ['intro'],
        currentRoundIndex: 0,
        currentRound: 'intro',
        status: 'error',
        history: [
          { role: 'interviewer', message: errMsg, round: 'intro' }
        ],
        startedAt: Date.now()
      };
      notify();
      return currentSession;
    }
  }

  async function sendAnswer(messageText) {
    if (!currentSession) throw new Error('No active interview session.');
    console.log('[TRACE 4] js/interview-engine.js -> sendAnswer() sending POST /api/interview/message', { sessionId: currentSession.id, message: messageText.substring(0, 50) });

    currentSession.history.push({
      role: 'user',
      message: messageText,
      timestamp: Date.now()
    });
    notify();

    try {
      const data = await safeFetchJson('/api/interview/message', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: currentSession.id,
          message: messageText
        })
      });

      console.log('[TRACE 4.1] js/interview-engine.js -> received /api/interview/message response:', data.success);

      if (data.success && data.session) {
        currentSession = data.session;
        notify();
        return data;
      } else {
        throw new Error(data.message || 'Invalid AI interviewer response.');
      }
    } catch (err) {
      console.error('[InterviewEngine] Backend AI message error:', err.message);
      
      const reply = `⚠️ Unable to communicate with AI Interview Service (${err.message}). Please check server connectivity on port 5000 and try submitting again.`;
      
      currentSession.history.push({
        role: 'interviewer',
        message: reply,
        timestamp: Date.now(),
        round: currentSession.currentRound
      });

      notify();
      return { reply, session: currentSession };
    }
  }

  function endSession() {
    if (!currentSession) return;
    currentSession.status = 'completed';
    notify();
  }

  return {
    startSession,
    sendAnswer,
    endSession,
    subscribe,
    getCurrentSession: () => currentSession
  };
})();
