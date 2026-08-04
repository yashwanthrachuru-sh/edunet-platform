// ============================================================
// backend/services/aiService.js
// EduNet — AI Provider Abstraction Layer
// ============================================================
// Wraps aiProvider.js with a clean public interface.
// ALL AI calls in the application must go through AIService.
// Changing AI providers = change only .env, not any controller.
//
// Architecture:
//   AIService.complete(systemPrompt, userMessage, options)
//     → OpenAIProvider   (if AI_PROVIDER=openai + AI_API_KEY)
//     → GeminiProvider   (if AI_PROVIDER=gemini + AI_API_KEY)
//     → OpenRouterProvider (if AI_PROVIDER=openrouter + AI_API_KEY)
//     → OfflineProvider  (fallback — always works, no key needed)
//
// Usage:
//   const AIService = require('./aiService');
//   const reply = await AIService.complete(systemPrompt, userMsg);
//   const reply = await AIService.completeWithLessonContext(lessonCtx, userCtx, mode, msg);
// ============================================================
'use strict';

const aiProvider = require('./aiProvider');
const { buildSystemPrompt } = require('./lessonContextBuilder');
const offlineGen = require('./offlineGenerators');

// ── Provider Status ───────────────────────────────────────────
function getProviderName() {
  const config = aiProvider.getProviderConfig();
  if (aiProvider.hasExternalProvider()) {
    return config.provider || 'openai';
  }
  return 'offline';
}

function isExternalProviderAvailable() {
  return aiProvider.hasExternalProvider();
}

// ── Core completion (provider-agnostic) ───────────────────────
/**
 * Call the configured AI provider. Falls back to offline if unavailable.
 *
 * @param {string} systemPrompt
 * @param {string} userMessage
 * @param {Object} [options]   — { temperature, offlineFallback }
 * @returns {Promise<string>}  — always returns a non-empty string
 */
async function complete(systemPrompt, userMessage, options = {}) {
  console.log('[TRACE 14] AIService.complete() invoked. Provider:', getProviderName());
  // Try external provider first
  const externalReply = await aiProvider.complete(systemPrompt, userMessage, {
    temperature: options.temperature || 0.7,
  });

  if (externalReply) return externalReply;

  // Use provided offline fallback or generic response
  if (typeof options.offlineFallback === 'function') {
    return options.offlineFallback();
  }

  if (typeof options.offlineFallback === 'string') {
    return options.offlineFallback;
  }

  // Last resort: generic helpful response
  return `## Response\n\nI'm operating in offline mode. Your question about **${userMessage.substring(0, 80)}...** has been received.\n\nPlease check your AI provider configuration or ask a more specific question that matches the lesson content.`;
}

// ── Lesson-aware completion ───────────────────────────────────
/**
 * Complete with full lesson context and user profile injected into system prompt.
 * This is the primary method used by all lesson-aware AI tools.
 *
 * @param {Object} lessonCtx  — from lessonContextBuilder.buildLessonContext()
 * @param {Object} userCtx    — { username, xp, rank, weakTopics, strongTopics }
 * @param {string} mode       — 'explain' | 'simplify' | 'debug' | 'quiz' | 'interview' | etc.
 * @param {string} userMessage — the actual user request
 * @param {Object} [options]  — { temperature, offlineFallback }
 * @returns {Promise<string>}
 */
async function completeWithLessonContext(lessonCtx, userCtx, mode, userMessage, options = {}) {
  const systemPrompt = buildSystemPrompt(lessonCtx, userCtx, mode);

  // Build offline fallback from lesson context if no external provider
  const offlineFallback = options.offlineFallback ||
    (() => generateOfflineResponse(mode, lessonCtx, userCtx, userMessage));

  return complete(systemPrompt, userMessage, {
    temperature: options.temperature || 0.7,
    offlineFallback,
  });
}

// ── Mode-specific offline generators ─────────────────────────
/**
 * Generate an offline response for a specific mode using the existing
 * offlineGenerators.js, contextualized with the canonical lesson context.
 *
 * @param {string} mode
 * @param {Object} lessonCtx
 * @param {Object} userCtx
 * @param {string} message
 * @returns {string}
 */
function generateOfflineResponse(mode, lessonCtx, userCtx, message) {
  // Build the legacy ctx shape that offlineGenerators expects
  const legacyCtx = {
    lesson: { title: lessonCtx.lesson, language: lessonCtx.language, starter_code: lessonCtx.code },
    module: { title: lessonCtx.module, language: lessonCtx.language },
    roadmap: { title: lessonCtx.roadmap, id: lessonCtx.roadmapId },
    userContext: userCtx,
    username: userCtx?.username,
    user_code: message && message.includes('\n') ? message : '',
    // Inject rich lesson body so offline generators can use it
    _lessonCtx: lessonCtx,
  };

  switch (mode) {
    case 'explain':
    case 'lesson_explain':
      return generateLessonExplain(lessonCtx, userCtx, message);

    case 'simplify':
    case 'lesson_simplify':
      return generateLessonSimplify(lessonCtx, userCtx, message);

    case 'debug':
    case 'lesson_debug':
      return generateDebugResponse(lessonCtx, message);

    case 'quiz':
    case 'lesson_quiz':
      return offlineGen.generateQuizResponse ? JSON.stringify(offlineGen.generateQuizResponse(legacyCtx)) : '{}';

    case 'interview_questions':
      return JSON.stringify(offlineGen.generateInterviewQuestions(legacyCtx));

    case 'career_coaching':
      return offlineGen.generateCareerCoachingResponse(legacyCtx, message);

    case 'roadmap_guidance':
      return offlineGen.generateRoadmapGuidanceResponse(legacyCtx, message);

    case 'project_review':
      return offlineGen.generateProjectReviewResponse(legacyCtx, message);

    case 'resume_review':
      return offlineGen.generateResumeReviewResponse(legacyCtx, message);

    case 'portfolio_help':
      return offlineGen.generatePortfolioHelpResponse(legacyCtx, message);

    default:
      return offlineGen.generateSmartChatResponse
        ? offlineGen.generateSmartChatResponse(legacyCtx, message)
        : `## ${lessonCtx.lesson || 'Topic'}\n\nI'm here to help with ${lessonCtx.lesson || 'your current lesson'}. Please ask a specific question.`;
  }
}

// ── Offline: Lesson-aware Explain ────────────────────────────
function generateLessonExplain(lessonCtx, userCtx, message) {
  const topic = lessonCtx.lesson || 'this topic';
  const lang  = lessonCtx.language || 'python';
  const level = lessonCtx.difficulty || 'beginner';

  const hasTheory    = lessonCtx.theory?.trim().length > 20;
  const hasExamples  = lessonCtx.examples?.trim().length > 10;
  const hasSummary   = lessonCtx.summary?.trim().length > 10;

  return `## 📖 Explanation: ${topic}

${hasTheory
    ? `### Core Concept\n${lessonCtx.theory.substring(0, 600)}\n`
    : `### Core Concept\n${topic} is a fundamental concept in ${lang} programming. Let me break it down step by step.`
}

${hasExamples
    ? `### Code Examples\n\`\`\`${lang}\n${lessonCtx.examples.substring(0, 400)}\n\`\`\``
    : `### Code Example\n\`\`\`${lang}\n# Demonstrating ${topic}\nprint("See lesson examples in the lesson viewer")\n\`\`\``
}

${hasSummary
    ? `### Key Takeaways\n${lessonCtx.summary.substring(0, 400)}`
    : `### Key Takeaways\n- Study the lesson content to understand ${topic} deeply.\n- Practice the exercises to build muscle memory.\n- Review the quiz to verify your understanding.`
}

${lessonCtx.overview ? `\n> **Lesson Overview**: ${lessonCtx.overview}` : ''}

*Ask me to explain a specific part: "Explain why push() is O(1)" or "Show me an analogy for ${topic}"*`;
}

// ── Offline: Lesson-aware Simplify ───────────────────────────
function generateLessonSimplify(lessonCtx, userCtx, message) {
  const topic = lessonCtx.lesson || 'this topic';
  const lang  = lessonCtx.language || 'python';

  // Detect requested simplify mode from message
  const msgLower = (message || '').toLowerCase();
  const mode = msgLower.includes('analogy') ? 'analogy'
    : msgLower.includes('visual') ? 'visual'
    : msgLower.includes('interview') ? 'interview'
    : msgLower.includes('one minute') || msgLower.includes('1 minute') ? 'oneminute'
    : 'beginner';

  switch (mode) {
    case 'analogy':
      return `## 🎯 Real-World Analogy: ${topic}\n\n${
        lessonCtx.theory?.includes('analogy') || lessonCtx.theory?.includes('like')
          ? lessonCtx.theory.substring(0, 400)
          : `Think of **${topic}** like a recipe in cooking — it tells you the exact steps to transform ingredients (input) into a dish (output).`
      }\n\n*This analogy maps directly to your lesson: "${lessonCtx.overview || topic}"*`;

    case 'visual':
      return `## 🖼️ Visual Explanation: ${topic}\n\n\`\`\`\n${
        generateTextDiagram(topic, lang)
      }\n\`\`\`\n\n${lessonCtx.theory ? lessonCtx.theory.substring(0, 300) : 'See your lesson for detailed visuals.'}`;

    case 'interview':
      return `## 💼 Interview-Focused: ${topic}\n\n**What interviewers expect:**\n1. Define ${topic} in one sentence\n2. Explain the time/space complexity\n3. Give a real-world use case\n4. Show a code implementation\n\n**Your lesson covers:** ${lessonCtx.overview || topic}\n\n${lessonCtx.summary ? `**Key points to mention:**\n${lessonCtx.summary.substring(0, 400)}` : ''}`;

    case 'oneminute':
      return `## ⚡ One-Minute Summary: ${topic}\n\n${
        lessonCtx.summary || lessonCtx.overview || `${topic} is a core concept in ${lang} that every developer needs to know.`
      }\n\n${lessonCtx.theory ? lessonCtx.theory.substring(0, 200) + '...' : ''}\n\n*For the full picture, see your lesson's Theory section.*`;

    default: // beginner
      return `## 🟢 Simple Explanation: ${topic}\n\n**In plain English:**\n${
        lessonCtx.overview || lessonCtx.theory?.substring(0, 300) || `${topic} is a way to organize data and solve problems in ${lang}.`
      }\n\n**Think of it this way:** Imagine you're organizing your desk — ${topic} is the rule you follow to keep things in order.\n\n\`\`\`${lang}\n# Simplest possible example:\n${lessonCtx.code?.split('\n').slice(0, 5).join('\n') || `# See your lesson for starter code`}\n\`\`\``;
  }
}

// ── Offline: Debug Response ───────────────────────────────────
function generateDebugResponse(lessonCtx, codeOrMessage) {
  const lang = lessonCtx.language || 'python';
  const topic = lessonCtx.lesson || 'this topic';
  const hasCode = codeOrMessage && (codeOrMessage.includes('def ') || codeOrMessage.includes('function') || codeOrMessage.includes('class ') || codeOrMessage.includes('='));

  return `## 🐛 Debug Analysis: ${topic}

${hasCode
    ? `### Your Code\n\`\`\`${lang}\n${codeOrMessage.substring(0, 800)}\n\`\`\``
    : `### Debug Mode Active\nPaste your code below and I'll identify the bug, explain why it occurs, and provide a fix.`
}

### Common Bugs in ${topic}

${lessonCtx.interview?.debugging?.length > 0
    ? lessonCtx.interview.debugging.slice(0, 2).map(d =>
        `**Bug**: ${d.bug || 'Logic error'}\n**Fix**: ${d.fix || 'Check the documentation'}\n**Why**: ${d.explanation || 'See lesson debugging section'}`
      ).join('\n\n')
    : `1. **Off-by-one errors** — Check array bounds and loop conditions\n2. **Null/undefined access** — Always validate input before use\n3. **Type mismatches** — Ensure variable types match expected operations\n4. **Logic inversions** — Check if/else conditions are correct`
}

### How to Debug Systematically
1. **Read the error message** — It tells you exactly what went wrong
2. **Add print/console.log statements** — Trace values at each step
3. **Check the input** — Is it what you expect?
4. **Isolate the problem** — Comment out code until the bug disappears
5. **Compare to a working example** — Use your lesson's sample code

*Paste your specific code and I'll give you a line-by-line analysis.*`;
}

// ── Text diagram generator ───────────────────────────────────
function generateTextDiagram(topic, lang) {
  const t = (topic || '').toLowerCase();
  if (t.includes('stack')) {
    return `Stack (LIFO):
┌─────────┐
│  TOP    │ ← push() / pop() here
│  item3  │
│  item2  │
│  item1  │ ← pushed first
└─────────┘`;
  }
  if (t.includes('queue')) {
    return `Queue (FIFO):
Front ← [item1] [item2] [item3] ← Back
        dequeue()    enqueue()`;
  }
  if (t.includes('tree') || t.includes('binary')) {
    return `Binary Tree:
         root
        /    \\
     left    right
    /    \\
 ll      lr`;
  }
  if (t.includes('linked list')) {
    return `Linked List:
[head] → [node1] → [node2] → [node3] → null`;
  }
  return `${topic}:
Input → [Process] → Output
              ↓
         [State/Memory]`;
}

// ── Public API ────────────────────────────────────────────────
module.exports = {
  complete,
  completeWithLessonContext,
  generateOfflineResponse,
  getProviderName,
  isExternalProviderAvailable,
};
