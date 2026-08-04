// ============================================================
// backend/services/lessonContextBuilder.js
// EduNet — Canonical Lesson Context Builder
// ============================================================
// SINGLE SOURCE OF TRUTH for lesson context across all AI features.
//
// Architecture:
//   lessonContextBuilder.buildLessonContext(lessonId)
//     → lessonContextObject (canonical shape)
//     → consumed by: aiController, interviewController,
//                    lessonMemoryManager, AI plugins
//
// Never duplicate this logic in any controller or plugin.
// All features that need lesson context must call buildLessonContext().
// ============================================================
'use strict';

const db = require('../config/db');

// ── Safe accessors ────────────────────────────────────────────
function safeStr(v, fallback = '') {
  if (v == null) return fallback;
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function safeArr(v) {
  if (Array.isArray(v)) return v;
  if (v == null) return [];
  try { const p = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(p) ? p : []; }
  catch { return []; }
}

function safeObj(v) {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try { const p = JSON.parse(v); return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {}; }
    catch { return {}; }
  }
  return {};
}

// ── Extract readable summary from structured_content ─────────
function extractFromStructuredContent(sc) {
  if (!sc) return {};

  const parsed = typeof sc === 'string' ? (() => { try { return JSON.parse(sc); } catch { return {}; } })() : sc;

  // v2.0 lesson schema
  const b  = safeObj(parsed.beginner);
  const im = safeObj(parsed.intermediate);
  const ex = safeObj(parsed.expert);
  const pr = safeObj(parsed.practice);
  const q  = safeObj(parsed.quiz);
  const iv = safeObj(parsed.interview);
  const rv = safeObj(parsed.revision);
  const proj = safeObj(parsed.project);
  const cs = safeObj(parsed.cheatsheet);

  // Theory = combined beginner + intermediate explanation
  const theory = [
    b.simpleExplanation || b.curiosityQuestion || '',
    b.realWorldAnalogy ? `\n\nReal-world analogy: ${b.realWorldAnalogy}` : '',
    b.syntaxExplanation ? `\n\nSyntax: ${b.syntaxExplanation}` : '',
    im.deeperExplanation ? `\n\nDeeper: ${im.deeperExplanation}` : '',
    im.internalImplementation ? `\n\nInternally: ${im.internalImplementation}` : '',
    ex.overview ? `\n\nExpert overview: ${ex.overview}` : '',
  ].filter(Boolean).join('').trim();

  // Examples = beginner + intermediate examples
  const examples = [
    ...safeArr(b.examples).map(e => `${e.title || 'Example'}: ${safeStr(e.code)}`),
    ...safeArr(im.examples).map(e => `${e.title || 'Example'}: ${safeStr(e.code)}`),
  ].filter(Boolean).join('\n\n');

  // Practice exercises summary
  const practice = [
    pr.easy?.title ? `Easy: ${pr.easy.title}` : '',
    pr.medium?.title ? `Medium: ${pr.medium.title}` : '',
    pr.hard?.title ? `Hard: ${pr.hard.title}` : '',
    pr.debugging?.description ? `Debugging: ${pr.debugging.description}` : '',
  ].filter(Boolean).join('\n');

  // Quiz summary
  const quiz = safeArr(q.mcqs).map((m, i) =>
    `Q${i+1}: ${m.question} — Answer: ${m.answer}`
  ).join('\n');

  // Interview content
  const interviewContent = {
    conceptual : safeArr(iv.questions || iv.conceptual),
    coding     : safeArr(iv.coding),
    debugging  : safeArr(iv.debugging),
    behavioral : safeArr(iv.behavioral),
    followups  : safeArr(iv.followups),
  };

  // Project summary
  const project = proj.title
    ? `${proj.title}: ${proj.description || ''}`
    : '';

  // Summary / revision notes
  const summary = [
    rv.oneLineSummary || '',
    rv.summary || '',
    safeArr(rv.keyTakeaways).map(k => `• ${k}`).join('\n'),
  ].filter(Boolean).join('\n');

  // Common mistakes as objectives
  const objectives = safeArr(b.namingRules || b.commonMistakes)
    .map(m => typeof m === 'string' ? m : (m.explanation || ''))
    .filter(Boolean);

  // Starter code
  const code = proj.starterCode || b.examples?.[0]?.code || '';

  return { theory, examples, practice, quiz, interview: interviewContent, project, summary, objectives, code };
}

// ── Build full lesson context from DB ────────────────────────
/**
 * Build the canonical lesson context object consumed by all AI features.
 *
 * @param {number|string} lessonId  — module_lessons.id
 * @returns {Promise<Object>}       — canonical lessonContextObject
 */
async function buildLessonContext(lessonId) {
  const ctx = _emptyContext();
  if (!lessonId) return ctx;

  try {
    // ── Fetch lesson with module + roadmap metadata ────────────
    const [[lesson]] = await db.query(
      `SELECT
         ml.id, ml.title, ml.short_desc, ml.language, ml.difficulty, ml.level,
         ml.structured_content, ml.starter_code, ml.estimated_hours,
         ml.order_index, ml.xp_reward,
         rm.id AS module_id, rm.title AS module_title, rm.description AS module_desc,
         r.id AS roadmap_id, r.title AS roadmap_title, r.category AS roadmap_category
       FROM module_lessons ml
       JOIN roadmap_modules rm ON ml.module_id = rm.id
       JOIN roadmaps r ON rm.roadmap_id = r.id
       WHERE ml.id = ?`,
      [lessonId]
    ).catch(() => [[null]]);

    if (!lesson) return ctx;

    // ── Parse structured_content ──────────────────────────────
    const extracted = extractFromStructuredContent(lesson.structured_content);

    // ── Build canonical context object ─────────────────────────
    ctx.lessonId    = lesson.id;
    ctx.roadmap     = lesson.roadmap_title || '';
    ctx.roadmapId   = lesson.roadmap_id;
    ctx.module      = lesson.module_title  || '';
    ctx.moduleId    = lesson.module_id;
    ctx.lesson      = lesson.title         || '';
    ctx.difficulty  = lesson.difficulty    || lesson.level || 'beginner';
    ctx.language    = lesson.language      || 'python';
    ctx.estimatedTime = lesson.estimated_hours || 30;
    ctx.xpReward    = lesson.xp_reward     || 100;

    // Content fields — all strings (AI prompt-safe)
    ctx.overview    = lesson.short_desc    || extracted.summary || '';
    ctx.objectives  = Array.isArray(extracted.objectives)
      ? extracted.objectives.join('\n')
      : '';
    ctx.theory      = extracted.theory     || '';
    ctx.examples    = extracted.examples   || '';
    ctx.code        = extracted.code       || lesson.starter_code || '';
    ctx.practice    = extracted.practice   || '';
    ctx.project     = extracted.project    || '';
    ctx.summary     = extracted.summary    || '';
    ctx.quiz        = extracted.quiz       || '';

    // Interview content — structured (for interview engine)
    ctx.interview   = extracted.interview  || _emptyInterview();

    // ── Fetch authored resources (non-blocking) ───────────────
    const [resources] = await db.query(
      `SELECT title, url, type FROM lesson_resources WHERE lesson_id = ? LIMIT 10`,
      [lessonId]
    ).catch(() => [[]]);

    ctx.resources = resources.map(r => `${r.title} (${r.type}): ${r.url}`).join('\n');

    return ctx;

  } catch (err) {
    console.warn('[lessonContextBuilder] buildLessonContext error:', err.message);
    return ctx;
  }
}

// ── Build context from a topic name (for interview page without full lessonId) ─
/**
 * Fuzzy-match a lesson by title fragment.
 * Used when the interview page is opened with a topic name rather than lessonId.
 *
 * @param {string} topic
 * @param {string} [roadmap]
 * @returns {Promise<Object>}
 */
async function buildContextByTopic(topic, roadmap) {
  if (!topic) return _emptyContext();

  try {
    const roadmapClause = roadmap ? 'AND r.id = ?' : '';
    const params = roadmap ? [`%${topic}%`, roadmap] : [`%${topic}%`];

    const [[lesson]] = await db.query(
      `SELECT ml.id FROM module_lessons ml
       JOIN roadmap_modules rm ON ml.module_id = rm.id
       JOIN roadmaps r ON rm.roadmap_id = r.id
       WHERE ml.title LIKE ? ${roadmapClause}
       ORDER BY ml.id ASC LIMIT 1`,
      params
    ).catch(() => [[null]]);

    if (lesson?.id) return buildLessonContext(lesson.id);
    return _emptyContext();
  } catch (err) {
    console.warn('[lessonContextBuilder] buildContextByTopic error:', err.message);
    return _emptyContext();
  }
}

// ── Convert canonical context to an AI system prompt string ──
/**
 * Build a rich lesson-aware system prompt from the canonical context.
 * Used by AIService to prepend lesson context to every AI call.
 *
 * @param {Object} lessonCtx  — canonical lessonContextObject
 * @param {Object} userCtx    — { username, xp, rank, completedLessons, weakTopics }
 * @param {string} mode       — AI mode name (explain, debug, quiz, etc.)
 * @returns {string}
 */
function buildSystemPrompt(lessonCtx, userCtx, mode) {
  const hasLesson = !!lessonCtx.lessonId;

  const lessonSection = hasLesson ? `
## Current Lesson Context
- **Lesson**: ${lessonCtx.lesson}
- **Module**: ${lessonCtx.module}
- **Roadmap**: ${lessonCtx.roadmap}
- **Difficulty**: ${lessonCtx.difficulty}
- **Language**: ${lessonCtx.language}

### Lesson Overview
${lessonCtx.overview || 'Not available.'}

### Core Theory
${lessonCtx.theory || 'Not available.'}

### Code Examples
${lessonCtx.examples ? lessonCtx.examples.substring(0, 600) : 'Not available.'}

### Summary
${lessonCtx.summary || 'Not available.'}
` : `
## Current Lesson Context
No lesson selected. Provide general programming guidance.
`;

  const userSection = `
## Student Profile
- **Username**: ${userCtx?.username || 'Student'}
- **XP**: ${userCtx?.xp || 0} | **Rank**: ${userCtx?.rank || 'Beginner'}
- **Weak Topics**: ${(userCtx?.weakTopics || []).join(', ') || 'None identified'}
- **Strong Topics**: ${(userCtx?.strongTopics || []).join(', ') || 'None identified'}
`;

  return `You are an expert AI Coding Mentor on EduNet.

## Mode: ${mode || 'general'}

CRITICAL RULES:
1. If a lesson context is provided, your response MUST reference that specific lesson.
2. Never fabricate lesson content — only use what is provided in the context.
3. If lesson context is empty, say so clearly and provide general guidance.
4. Use rich Markdown: code blocks, tables, bullet points, emojis.
5. Always include at least one code example in ${lessonCtx.language || 'the lesson language'}.
6. For technical questions: show Approach → Code → Time/Space Complexity.
7. Quality target: match or exceed MDN / GeeksforGeeks documentation quality.
${lessonSection}
${userSection}`;
}

// ── Empty context shapes ──────────────────────────────────────
function _emptyContext() {
  return {
    lessonId: null, roadmap: '', roadmapId: null,
    module: '', moduleId: null, lesson: '', difficulty: 'beginner',
    language: 'python', estimatedTime: 30, xpReward: 100,
    overview: '', objectives: '', theory: '', examples: '',
    code: '', practice: '', project: '', resources: '', summary: '', quiz: '',
    interview: _emptyInterview(),
  };
}

function _emptyInterview() {
  return { conceptual: [], coding: [], debugging: [], behavioral: [], followups: [] };
}

module.exports = {
  buildLessonContext,
  buildContextByTopic,
  buildSystemPrompt,
};
