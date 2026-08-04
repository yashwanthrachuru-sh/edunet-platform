// ============================================================
// js/progress-manager.js — EduNet Progress Manager
//
// Handles all progress-related API calls and UI updates.
// Caches 4-level progress per roadmap for the session.
// ============================================================
'use strict';

window.ProgressManager = (function () {

  const { apiFetch } = window.EduNetAPI;
  const AVG_LESSON_MINS = 25; // default time estimate per lesson
  const PROGRESS_CACHE = {};  // roadmapId -> { data, timestamp }
  const CACHE_TTL_MS = 30000; // 30s cache TTL

  // ── Load 4-level progress from API ──────────────────────────
  async function load(roadmapId) {
    const cached = PROGRESS_CACHE[roadmapId];
    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      return cached.data;
    }
    try {
      const data = await apiFetch(`/api/progress/4level/${roadmapId}`);
      if (data.success && data.progress) {
        PROGRESS_CACHE[roadmapId] = { data: data.progress, timestamp: Date.now() };
        return data.progress;
      }
    } catch (e) {
      console.warn('[ProgressManager] Could not load 4-level progress:', e.message);
    }
    return null;
  }

  // ── Invalidate cache for roadmap ─────────────────────────────
  function invalidateCache(roadmapId) {
    delete PROGRESS_CACHE[roadmapId];
  }

  // ── Mark lesson complete ─────────────────────────────────────
  async function completeLesson(lessonId, roadmapId) {
    try {
      const data = await apiFetch(`/api/lessons/${lessonId}/progress`, {
        method: 'POST',
        body: JSON.stringify({ completed: true })
      });
      invalidateCache(roadmapId);
      return data;
    } catch (err) {
      console.error('[ProgressManager] completeLesson error:', err);
      throw err;
    }
  }

  // ── Save lesson note ─────────────────────────────────────────
  async function saveLessonNote(lessonId, content) {
    try {
      const data = await apiFetch(`/api/lessons/${lessonId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content })
      });
      return data.success;
    } catch (err) {
      console.warn('[ProgressManager] saveLessonNote error:', err.message);
      return false;
    }
  }

  // ── Load lesson note ─────────────────────────────────────────
  async function loadLessonNote(lessonId) {
    try {
      const data = await apiFetch(`/api/lessons/${lessonId}/notes`);
      return data.note?.content || '';
    } catch (err) {
      return '';
    }
  }

  // ── Calculate remaining time ─────────────────────────────────
  function getRemainingTime(progress) {
    if (!progress) return null;
    const total = progress.lessons_total || 0;
    const done = progress.lessons_completed || 0;
    const remaining = total - done;
    if (remaining <= 0) return 0;
    return remaining * AVG_LESSON_MINS;
  }

  // ── Update ALL progress UI elements ─────────────────────────
  function updateAllProgressUI(progress, roadmap) {
    if (!progress) return;

    const total = progress.lessons_total || 0;
    const done = progress.lessons_completed || 0;
    const overallPct = progress.overall_progress_pct || 0;
    const remainingMins = getRemainingTime(progress);

    // ── Topbar mini bar ──────────────────────────────────────
    const tbProgressEl = document.getElementById('tbProgress');
    if (tbProgressEl) tbProgressEl.textContent = `${done}/${total} lessons`;

    const tbBarEl = document.getElementById('tbProgressBar');
    if (tbBarEl) tbBarEl.style.width = `${overallPct}%`;

    // ── Right panel progress ring ────────────────────────────
    _updateProgressRing(overallPct, done, total);

    // ── Right panel level bars ───────────────────────────────
    _updateLevelBars(progress.tiers, remainingMins);

    // ── Sidebar header ───────────────────────────────────────
    const sbFill = document.getElementById('sbProgressFill');
    if (sbFill) sbFill.style.width = `${overallPct}%`;

    const sbText = document.getElementById('sbProgressText');
    if (sbText) sbText.textContent = `${done} / ${total} complete`;

    const sbSub = document.getElementById('sbRoadmapSub');
    if (sbSub) sbSub.textContent = `${total} lessons · ${overallPct}% complete`;

    // ── Right panel stats ────────────────────────────────────
    const rpModules = document.getElementById('rp_modules');
    if (rpModules) rpModules.textContent = `${done} / ${total}`;

    // XP estimate: 100 XP per completed lesson
    const rpXp = document.getElementById('rp_xp');
    if (rpXp) rpXp.textContent = `${done * 100} XP`;
  }

  // ── Progress ring update ─────────────────────────────────────
  function _updateProgressRing(pct, done, total) {
    const ring = document.getElementById('progressRingCircle');
    if (ring) {
      const circumference = 150.8;
      const offset = circumference - (pct / 100) * circumference;
      ring.style.strokeDashoffset = offset;
    }

    const ringPct = document.getElementById('progressRingPct');
    if (ringPct) ringPct.textContent = `${pct}%`;

    const ringLabel = document.getElementById('progressRingLabel');
    if (ringLabel) ringLabel.textContent = `${done} / ${total} done`;
  }

  // ── Level progress bars update ───────────────────────────────
  function _updateLevelBars(tiers, remainingMins) {
    const container = document.getElementById('rpLevelBars');
    if (!container || !tiers) return;

    const levels = [
      { key: 'beginner',     label: 'Beginner',     icon: '🌱', color: '#818cf8' },
      { key: 'intermediate', label: 'Intermediate', icon: '🔥', color: '#fbbf24' },
      { key: 'expert',       label: 'Expert',       icon: '⚡', color: '#f87171' },
    ];

    container.innerHTML = levels.map(({ key, label, icon, color }) => {
      const tier = tiers[key] || { total: 0, completed: 0, pct: 0 };
      const isComplete = tier.total > 0 && tier.completed === tier.total;
      const isLocked = tier.total === 0 || (tier.completed === 0 && tier.pct === 0);

      return `
        <div class="rp-tier-row">
          <div class="rp-tier-header">
            <span class="rp-tier-label" style="color:${color};">${icon} ${label}</span>
            <span class="rp-tier-stat" style="color:${isComplete ? 'var(--emerald)' : 'var(--mist)'};">
              ${isComplete ? '✓ Done' : isLocked ? '🔒 Locked' : `${tier.completed}/${tier.total}`}
            </span>
          </div>
          <div class="rm-prog-track" style="height:4px;background:var(--border);border-radius:99px;overflow:hidden;margin-top:.3rem;">
            <div class="rm-prog-fill" style="width:${tier.pct}%;height:100%;background:${isComplete ? 'var(--emerald)' : color};border-radius:99px;transition:width .5s ease;"></div>
          </div>
          <div style="font-size:10px;color:var(--mist-dim);margin-top:.2rem;">${tier.pct}% complete</div>
        </div>`;
    }).join('');

    // Time remaining
    const timeEl = document.getElementById('rpTimeRemaining');
    if (timeEl && remainingMins != null) {
      timeEl.textContent = remainingMins > 0 ? `~${RoadmapUI.formatTime(remainingMins)} remaining` : 'Course complete 🎉';
    }
  }

  // ── Update right panel current lesson info ───────────────────
  function updateCurrentLessonInfo(lessonUI, roadmap) {
    const levelEl = document.getElementById('rpCurrentLevel');
    if (levelEl && lessonUI) {
      const lvl = lessonUI.level || lessonUI.difficulty || 'beginner';
      const labels = { beginner: '🌱 Beginner', intermediate: '🔥 Intermediate', expert: '⚡ Expert' };
      levelEl.textContent = labels[lvl.toLowerCase()] || lvl;
    }

    const modEl = document.getElementById('rpCurrentModule');
    if (modEl && lessonUI) {
      modEl.textContent = lessonUI.moduleTitle || '—';
    }

    const lessonEl = document.getElementById('rpCurrentLesson');
    if (lessonEl && lessonUI) {
      lessonEl.textContent = lessonUI.title || '—';
    }
  }

  return {
    load,
    invalidateCache,
    completeLesson,
    saveLessonNote,
    loadLessonNote,
    getRemainingTime,
    updateAllProgressUI,
    updateCurrentLessonInfo,
  };

})();
