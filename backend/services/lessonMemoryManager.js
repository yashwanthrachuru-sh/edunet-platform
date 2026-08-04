// ============================================================
// backend/services/lessonMemoryManager.js
// EduNet — Server-Side Lesson Memory Manager
// ============================================================
// Tracks per-user, per-lesson interaction history:
//   - AI conversations
//   - Quiz attempts
//   - Debug history
//   - Hint usage
//   - Interview sessions
//   - Practice attempts
//   - AI tool usage analytics
//
// Auto-resets when the user switches to a different lessonId.
//
// Storage:
//   - ai_chat_logs table (already exists) for conversations
//   - lesson_memory table (new — created in migration) for structured data
//
// Usage:
//   const LMM = require('./lessonMemoryManager');
//   await LMM.recordInteraction(userId, lessonId, 'quiz', { score: 80 });
//   const memory = await LMM.getMemory(userId, lessonId);
//   await LMM.resetMemory(userId, lessonId);
// ============================================================
'use strict';

const db = require('../config/db');

// ── Interaction types ──────────────────────────────────────────
const INTERACTION_TYPES = [
  'conversation',   // AI chat message/response
  'quiz_attempt',   // Quiz submission + score
  'debug_attempt',  // Code debugging session
  'hint_used',      // Hint clicked/requested
  'interview_q',    // Interview question answered
  'practice',       // Practice exercise submitted
  'ai_tool',        // AI tool used (explain, simplify, etc.)
  'code_run',       // Code runner execution
];

// ── Ensure table exists before any write ─────────────────────
let _tableReady = false;

async function ensureTable() {
  if (_tableReady) return;
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS lesson_memory (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        user_id       INT NOT NULL,
        lesson_id     INT NOT NULL,
        type          VARCHAR(50) NOT NULL,
        data          JSON,
        created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_lesson (user_id, lesson_id),
        INDEX idx_type (type),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    _tableReady = true;
  } catch (err) {
    // Table may already exist — suppress if so
    if (!err.message.includes('already exists')) {
      console.warn('[lessonMemoryManager] ensureTable warning:', err.message);
    }
    _tableReady = true;
  }
}

// ── Record an interaction ─────────────────────────────────────
/**
 * Record a learner interaction for a specific lesson.
 *
 * @param {number} userId
 * @param {number} lessonId
 * @param {string} type   — one of INTERACTION_TYPES
 * @param {Object} data   — interaction-specific payload
 */
async function recordInteraction(userId, lessonId, type, data = {}) {
  if (!userId || !lessonId) return;
  await ensureTable();

  try {
    await db.query(
      `INSERT INTO lesson_memory (user_id, lesson_id, type, data) VALUES (?, ?, ?, ?)`,
      [userId, lessonId, type, JSON.stringify(data)]
    );
  } catch (err) {
    console.warn('[lessonMemoryManager] recordInteraction error:', err.message);
  }
}

// ── Get full memory for a lesson ──────────────────────────────
/**
 * Retrieve structured lesson memory for a user+lesson pair.
 *
 * @param {number} userId
 * @param {number} lessonId
 * @returns {Promise<Object>} — structured memory object
 */
async function getMemory(userId, lessonId) {
  if (!userId || !lessonId) return _emptyMemory(lessonId);
  await ensureTable();

  try {
    const [rows] = await db.query(
      `SELECT type, data, created_at FROM lesson_memory
       WHERE user_id = ? AND lesson_id = ?
       ORDER BY created_at ASC LIMIT 200`,
      [userId, lessonId]
    ).catch(() => [[]]);

    // Also pull conversation history from ai_chat_logs
    const [chatRows] = await db.query(
      `SELECT role, message, created_at FROM ai_chat_logs
       WHERE user_id = ? AND lesson_id = ?
       ORDER BY created_at ASC LIMIT 50`,
      [userId, lessonId]
    ).catch(() => [[]]);

    return buildMemoryObject(lessonId, rows, chatRows);
  } catch (err) {
    console.warn('[lessonMemoryManager] getMemory error:', err.message);
    return _emptyMemory(lessonId);
  }
}

// ── Get analytics summary ─────────────────────────────────────
/**
 * Aggregate analytics for dashboard display.
 *
 * @param {number} userId
 * @param {number} [lessonId]  — if omitted, returns cross-lesson analytics
 * @returns {Promise<Object>}
 */
async function getAnalytics(userId, lessonId) {
  if (!userId) return {};
  await ensureTable();

  try {
    const lessonClause = lessonId ? 'AND lesson_id = ?' : '';
    const params = lessonId ? [userId, lessonId] : [userId];

    const [rows] = await db.query(
      `SELECT type, COUNT(*) AS count, MAX(created_at) AS last_at
       FROM lesson_memory
       WHERE user_id = ? ${lessonClause}
       GROUP BY type`,
      params
    ).catch(() => [[]]);

    const analytics = {};
    rows.forEach(r => {
      analytics[r.type] = { count: r.count, lastAt: r.last_at };
    });

    // Quiz performance
    const [quizRows] = await db.query(
      `SELECT AVG(JSON_EXTRACT(data, '$.score')) AS avg_score,
              COUNT(*) AS attempts,
              MIN(JSON_EXTRACT(data, '$.score')) AS min_score,
              MAX(JSON_EXTRACT(data, '$.score')) AS max_score
       FROM lesson_memory
       WHERE user_id = ? AND type = 'quiz_attempt' ${lessonClause}`,
      params
    ).catch(() => [[null]]);

    if (quizRows[0]) {
      analytics.quiz = {
        avgScore   : Math.round(quizRows[0]?.avg_score || 0),
        attempts   : quizRows[0]?.attempts || 0,
        minScore   : quizRows[0]?.min_score || 0,
        maxScore   : quizRows[0]?.max_score || 0,
      };
    }

    // Interview performance
    const [ivRows] = await db.query(
      `SELECT COUNT(*) AS attempts,
              AVG(JSON_EXTRACT(data, '$.overallScore')) AS avg_score
       FROM lesson_memory
       WHERE user_id = ? AND type = 'interview_q' ${lessonClause}`,
      params
    ).catch(() => [[null]]);

    if (ivRows[0]) {
      analytics.interview = {
        attempts : ivRows[0]?.attempts || 0,
        avgScore : Math.round(ivRows[0]?.avg_score || 0),
      };
    }

    // AI tool usage breakdown
    const [toolRows] = await db.query(
      `SELECT JSON_EXTRACT(data, '$.tool') AS tool, COUNT(*) AS uses
       FROM lesson_memory
       WHERE user_id = ? AND type = 'ai_tool' ${lessonClause}
       GROUP BY tool`,
      params
    ).catch(() => [[]]);

    analytics.aiToolUsage = {};
    toolRows.forEach(r => {
      const toolName = (r.tool || '').replace(/"/g, '');
      if (toolName) analytics.aiToolUsage[toolName] = r.uses;
    });

    return analytics;
  } catch (err) {
    console.warn('[lessonMemoryManager] getAnalytics error:', err.message);
    return {};
  }
}

// ── Reset memory for a lesson ─────────────────────────────────
/**
 * Reset all lesson memory when user switches to a new lesson.
 * Does NOT delete analytics — only clears working memory.
 * Conversation history in ai_chat_logs is preserved.
 *
 * @param {number} userId
 * @param {number} lessonId
 */
async function resetMemory(userId, lessonId) {
  if (!userId || !lessonId) return;
  await ensureTable();

  try {
    // Only delete ephemeral working memory entries (not analytics-worthy ones)
    await db.query(
      `DELETE FROM lesson_memory
       WHERE user_id = ? AND lesson_id = ? AND type IN ('hint_used', 'ai_tool')`,
      [userId, lessonId]
    );
  } catch (err) {
    console.warn('[lessonMemoryManager] resetMemory error:', err.message);
  }
}

// ── Get weak/strong topics for a user ─────────────────────────
/**
 * Identify weak topics (avg quiz score < 60%) and strong topics (>= 80%).
 *
 * @param {number} userId
 * @returns {Promise<{weakTopics: string[], strongTopics: string[]}>}
 */
async function getTopicStrengths(userId) {
  if (!userId) return { weakTopics: [], strongTopics: [] };

  try {
    const [rows] = await db.query(
      `SELECT ml.title, AVG(qr.score) AS avg_score
       FROM quiz_results qr
       JOIN module_lessons ml ON qr.lesson_id = ml.id
       WHERE qr.user_id = ?
       GROUP BY ml.id, ml.title
       HAVING COUNT(*) >= 1
       ORDER BY avg_score ASC`,
      [userId]
    ).catch(() => [[]]);

    const weak   = rows.filter(r => r.avg_score < 60).map(r => r.title).slice(0, 5);
    const strong = rows.filter(r => r.avg_score >= 80).map(r => r.title).slice(0, 5);

    return { weakTopics: weak, strongTopics: strong };
  } catch (err) {
    console.warn('[lessonMemoryManager] getTopicStrengths error:', err.message);
    return { weakTopics: [], strongTopics: [] };
  }
}

// ── Build structured memory object ───────────────────────────
function buildMemoryObject(lessonId, rows, chatRows) {
  const memory = _emptyMemory(lessonId);

  rows.forEach(row => {
    const data = typeof row.data === 'string' ? (() => { try { return JSON.parse(row.data); } catch { return {}; } })() : (row.data || {});

    switch (row.type) {
      case 'quiz_attempt':
        memory.quizAttempts.push({ ...data, at: row.created_at });
        if (data.score != null) memory.lastQuizScore = data.score;
        break;
      case 'debug_attempt':
        memory.debugHistory.push({ ...data, at: row.created_at });
        break;
      case 'hint_used':
        memory.hintsUsed.push({ ...data, at: row.created_at });
        break;
      case 'interview_q':
        memory.interviewHistory.push({ ...data, at: row.created_at });
        break;
      case 'practice':
        memory.practiceAttempts.push({ ...data, at: row.created_at });
        break;
      case 'ai_tool':
        memory.aiToolUsage.push({ ...data, at: row.created_at });
        break;
      case 'code_run':
        memory.codeRuns.push({ ...data, at: row.created_at });
        break;
    }
  });

  memory.conversations = chatRows.map(r => ({
    role: r.role,
    message: r.message,
    at: r.created_at,
  }));

  memory.totalInteractions = rows.length + chatRows.length;

  return memory;
}

function _emptyMemory(lessonId) {
  return {
    lessonId,
    conversations    : [],
    quizAttempts     : [],
    debugHistory     : [],
    hintsUsed        : [],
    interviewHistory : [],
    practiceAttempts : [],
    aiToolUsage      : [],
    codeRuns         : [],
    lastQuizScore    : null,
    totalInteractions: 0,
  };
}

module.exports = {
  recordInteraction,
  getMemory,
  getAnalytics,
  resetMemory,
  getTopicStrengths,
  INTERACTION_TYPES,
};
