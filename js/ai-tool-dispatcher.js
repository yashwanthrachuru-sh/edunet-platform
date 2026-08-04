// ============================================================
// js/ai-tool-dispatcher.js
// EduNet — AI Tool Dispatcher & Plugin Architecture (25 AI Features)
// ============================================================
// Plugin-based AI tools. Every plugin consumes the canonical
// lesson context provided by LessonMemoryManager / lessonContextBuilder.
// ============================================================

window.AIToolDispatcher = (function () {
  'use strict';

  const plugins = {};

  function registerPlugin(name, pluginInstance) {
    plugins[name.toLowerCase()] = pluginInstance;
  }

  async function dispatch(toolName, userMessage, customOpts = {}) {
    const name = toolName.toLowerCase();
    const plugin = plugins[name];

    if (!plugin) {
      console.warn(`AI Tool Plugin '${toolName}' not found. Falling back to default mentor.`);
      return defaultDispatch(toolName, userMessage, customOpts);
    }

    // Get canonical lesson context
    const lessonCtx = (window.LessonMemoryManager && await window.LessonMemoryManager.getLessonContext()) || {};
    const memory = (window.LessonMemoryManager && window.LessonMemoryManager.getMemory()) || {};

    // Track analytics
    if (window.LessonMemoryManager && window.LessonMemoryManager.track) {
      window.LessonMemoryManager.track('ai_tool', { tool: name, message: userMessage });
    }

    return plugin.execute({
      userMessage,
      lessonCtx,
      memory,
      options: customOpts
    });
  }

  async function defaultDispatch(mode, message, options) {
    const token = localStorage.getItem('edunet_token') || sessionStorage.getItem('edunet_token');
    const baseUrl = window.EduNetAPI?.API_BASE || 'http://localhost:5000';
    const resp = await fetch(`${baseUrl}/api/ai/mentor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ mode, message, ...options })
    });
    const data = await resp.json();
    return data.reply || data.message;
  }

  return {
    registerPlugin,
    dispatch,
    getRegisteredTools: () => Object.keys(plugins)
  };
})();

// ── Base Plugin Class ─────────────────────────────────────────
class AIToolPlugin {
  constructor(name) {
    this.name = name;
  }

  async execute({ userMessage, lessonCtx, memory, options }) {
    throw new Error('Plugin execute() must be implemented');
  }

  async callBackend(mode, message, lessonCtx, extra = {}) {
    const token = localStorage.getItem('edunet_token') || sessionStorage.getItem('edunet_token');
    const baseUrl = window.EduNetAPI?.API_BASE || 'http://localhost:5000';
    const fullUrl = `${baseUrl}/api/ai/mentor`;

    const resp = await fetch(fullUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        mode,
        message,
        lesson_id: lessonCtx?.lessonId,
        ...extra
      })
    });
    return resp.json();
  }
}

// ── 25 Specialized AI Tool Plugins ───────────────────────────
class GenericPlugin extends AIToolPlugin {
  constructor(name, mode) {
    super(name);
    this.mode = mode;
  }
  async execute({ userMessage, lessonCtx }) {
    const res = await this.callBackend(this.mode, userMessage, lessonCtx);
    return res.reply || res.message;
  }
}

// Register 25 AI Plugins
const TOOL_MAPPINGS = {
  'explain': 'lesson_explain',
  'simplify': 'lesson_simplify',
  'deep_explain': 'explain',
  'analogy': 'analogy',
  'visual': 'visual',
  'notes': 'generate_revision_notes',
  'cheatsheet': 'generate_cheatsheet',
  'flashcards': 'generate_flashcards',
  'doubt': 'explain_code',
  'course_mentor': 'explain',
  'roadmap_coach': 'roadmap_guidance',
  'code_mentor': 'interview_hint',
  'debug': 'debug_code',
  'code_review': 'code_review',
  'project_mentor': 'project_review',
  'quiz': 'lesson_quiz',
  'revision_coach': 'generate_revision_notes',
  'interview_coach': 'interview_questions',
  'resume_review': 'resume_review',
  'career_coach': 'career_coaching',
  'skill_gap': 'roadmap_guidance',
  'study_planner': 'roadmap_guidance',
  'challenge': 'practice_generate',
  'roadmap_optimizer': 'roadmap_guidance',
  'learning_companion': 'career_coaching'
};

for (const [toolName, modeName] of Object.entries(TOOL_MAPPINGS)) {
  window.AIToolDispatcher.registerPlugin(toolName, new GenericPlugin(toolName, modeName));
}
