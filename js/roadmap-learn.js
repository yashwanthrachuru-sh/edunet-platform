// ============================================================
// js/roadmap-learn.js — EduNet Roadmap Learn Orchestrator
//
// Entry point. Coordinates all modules:
//   SidebarManager, LessonNav, ProgressManager, QuizManager, RoadmapUI
//
// Rules:
//   - Backend logic untouched. All API calls via existing routes.
//   - No content rewriting. Presentation only.
//   - lesson-adapter.js + stage-engine.js reused as-is.
// ============================================================
'use strict';

// ── Guard: ensure dependencies are loaded ───────────────────
if (!window.RoadmapUI || !window.SidebarManager || !window.ProgressManager ||
    !window.QuizManager || !window.LessonNav || !window.LessonAdapter) {
  console.error('[RoadmapLearn] Missing required module(s). Check script load order.');
}

// ── URL Parameters (Support both ?rm= and ?id=) ─────────────
const _params     = new URLSearchParams(window.location.search);
const ROADMAP_ID  = _params.get('rm') || _params.get('id') || 'python';
const INIT_LESSON = (_params.get('l') || _params.get('lesson')) ? parseInt(_params.get('l') || _params.get('lesson')) : null;

// ── Page Shell (existing auth gate) ─────────────────────────
const session = window.initPageShell ? window.initPageShell('roadmap-learn.html') : null;

// ── Cached roadmap data for session ──────────────────────────
let _roadmap = null;

// ── Init ─────────────────────────────────────────────────────
async function init() {
  try {
    // 1. Load roadmap structure
    _roadmap = await loadRoadmap();
    if (!_roadmap) return;

    // 2. Init sidebar with click handler
    window.SidebarManager.init(_roadmap, null, (lessonId) => {
      window.LessonNav.openLesson(lessonId);
    });
    window.SidebarManager.render();

    // 3. Init lesson navigation
    window.LessonNav.init(ROADMAP_ID, {
      onLessonLoaded: _onLessonLoaded,
      onProgressChanged: _onProgressChanged,
    });

    // 4. Wire up quiz callbacks
    window.QuizManager.onPassCallback = _onQuizPass;
    window.QuizManager.onFailCallback = _onQuizFail;

    // 5. Load initial progress
    const progress = await window.ProgressManager.load(ROADMAP_ID);
    window.ProgressManager.updateAllProgressUI(progress, _roadmap);

    // 6. Open first or requested lesson
    const firstLesson = _getInitialLesson();
    await window.LessonNav.openLesson(INIT_LESSON || firstLesson?.id);

    // 7. Wire up misc UI & bookmark handlers
    _wireUI();

  } catch (err) {
    console.error('[RoadmapLearn] init() error:', err);
    // UI error state handled in loadRoadmap()
  }
}

// ── Load Roadmap ─────────────────────────────────────────────
async function loadRoadmap() {
  const { apiFetch } = window.EduNetAPI;
  try {
    const data = await apiFetch('/api/roadmaps/' + ROADMAP_ID);
    if (!data.success || !data.roadmap) {
      throw new Error(data.message || 'Roadmap data not found');
    }

    const rm = data.roadmap;
    // Update header DOM
    const tbName = document.getElementById('tbRoadmapName');
    if (tbName) tbName.textContent = rm.title || 'Roadmap';
    document.title = `EduNet — Learn ${rm.title || 'Roadmap'}`;
    return rm;
  } catch (err) {
    console.error('[RoadmapLearn] loadRoadmap error:', err);

    // Render clear error state in Sidebar and Main Content
    const container = document.getElementById('moduleList');
    if (container) {
      container.innerHTML = `
        <div style="padding:1.5rem 1rem;text-align:center;color:var(--mist);">
          <div style="font-size:1.8rem;margin-bottom:.5rem;">🔌</div>
          <div style="font-weight:700;font-size:13.5px;margin-bottom:.3rem;color:var(--text);">Cannot connect to API</div>
          <div style="font-size:11.5px;color:var(--mist-dim);margin-bottom:.875rem;">${window.RoadmapUI.escapeHtml(err.message)}</div>
          <button class="btn btn-primary btn-sm" onclick="location.reload()">🔄 Retry Connection</button>
        </div>`;
    }
    const loadingEl = document.getElementById('contentLoading');
    if (loadingEl) {
      loadingEl.innerHTML = `
        <div style="text-align:center;padding:3rem 1.5rem;color:var(--mist);">
          <div style="font-size:2.5rem;margin-bottom:.75rem;">⚠️</div>
          <div style="font-size:16px;font-weight:700;color:var(--text);margin-bottom:.4rem;">Failed to load Roadmap (${window.RoadmapUI.escapeHtml(ROADMAP_ID)})</div>
          <div style="font-size:13px;color:var(--mist-dim);margin-bottom:1.25rem;">${window.RoadmapUI.escapeHtml(err.message)}</div>
          <div style="display:flex;gap:.5rem;justify-content:center;">
            <button class="btn btn-primary btn-sm" onclick="location.reload()">Retry Connection</button>
            <a href="roadmaps.html" class="btn btn-secondary btn-sm">Browse All Roadmaps</a>
          </div>
        </div>`;
    }
    throw err;
  }
}

// ── Get initial lesson to open ───────────────────────────────
function _getInitialLesson() {
  if (!_roadmap) return null;
  // Flatten all lessons across all levels
  const all = [
    ...(_roadmap.beginner     || []),
    ...(_roadmap.intermediate || []),
    ...(_roadmap.expert       || []),
  ];
  // Find first incomplete, unlocked lesson
  const firstIncomplete = all.find(l => !l.completed && !l.locked);
  return firstIncomplete || all.find(l => !l.locked) || all[0] || null;
}

// ── Callback: lesson loaded ──────────────────────────────────
function _onLessonLoaded(ui, rawData) {
  // Update sidebar current highlight
  window.SidebarManager.setCurrentLesson(ui.id);
  // Update right-panel current info
  window.ProgressManager.updateCurrentLessonInfo(ui, _roadmap);
  // Update bookmark status for current lesson
  _checkBookmarkStatus(ui.id);
}

// ── Callback: progress changed ───────────────────────────────
async function _onProgressChanged() {
  window.ProgressManager.invalidateCache(ROADMAP_ID);
  const progress = await window.ProgressManager.load(ROADMAP_ID);
  window.ProgressManager.updateAllProgressUI(progress, _roadmap);
}

// ── Quiz PASS callback ────────────────────────────────────────
async function _onQuizPass(lessonId, score) {
  // 1. Save quiz state to localStorage via StageEngine
  if (window.StageEngine && lessonId) {
    const lsp = window.StageEngine.LessonStageProgress.load(lessonId);
    lsp.setQuizScore(score);
    lsp.complete();
  }

  // 2. Mark lesson complete in backend
  try {
    await window.ProgressManager.completeLesson(lessonId, ROADMAP_ID);
  } catch (e) {
    console.warn('[RoadmapLearn] completeLesson API call failed:', e.message);
  }

  // 3. Invalidate cache INSTANTLY
  window.ProgressManager.invalidateCache(ROADMAP_ID);

  // 4. Update lesson UI to show completed
  window.LessonNav.markCompleted();

  // 5. Update sidebar: mark lesson done, unlock next
  window.SidebarManager.markLessonCompleted(lessonId);

  // 6. Re-fetch roadmap to get updated lock states from server
  try {
    const { apiFetch } = window.EduNetAPI;
    const data = await apiFetch('/api/roadmaps/' + ROADMAP_ID);
    if (data.success && data.roadmap) {
      _roadmap = data.roadmap;
      // Identify newly unlocked lessons and update sidebar items
      const allLessons = [
        ...(_roadmap.beginner     || []),
        ...(_roadmap.intermediate || []),
        ...(_roadmap.expert       || []),
      ];
      allLessons.forEach(l => {
        if (!l.locked && !l.completed) {
          window.SidebarManager.markLessonUnlocked(l.id);
        }
      });
    }
  } catch (e) {
    console.warn('[RoadmapLearn] Roadmap refresh after completion failed:', e.message);
  }

  // 7. Refresh all progress UI instantly
  await _onProgressChanged();

  // 8. Show XP toast
  const xp = window.LessonNav.currentUI?.xpReward || 100;
  window.RoadmapUI.showToast(`🎉 Lesson complete! +${xp} XP earned.`, 'success');
}

// ── Quiz FAIL callback ────────────────────────────────────────
function _onQuizFail(lessonId, score) {
  window.RoadmapUI.showToast(
    `Score: ${score}% — Need ≥70% to unlock the next lesson. Review the material and try again!`,
    'warning'
  );
}

// ── Bookmark Handlers ─────────────────────────────────────────
async function _checkBookmarkStatus(lessonId) {
  if (!lessonId || !window.EduNetAPI?.getToken()) return;
  try {
    const res = await window.EduNetAPI.apiFetch('/api/bookmarks');
    const isBookmarked = res.bookmarks && res.bookmarks.some(b => b.item_type === 'lesson' && b.item_id == lessonId);
    const btn = document.getElementById('bookmarkBtn');
    if (btn) {
      if (isBookmarked) {
        btn.innerHTML = '🔖 Bookmarked';
        btn.classList.add('btn-bookmarked');
      } else {
        btn.innerHTML = '📑 Bookmark';
        btn.classList.remove('btn-bookmarked');
      }
    }
  } catch (e) {}
}

async function toggleBookmark() {
  const currentId = window.LessonNav.currentLessonId;
  if (!currentId) return;
  if (!window.EduNetAPI?.getToken()) {
    window.RoadmapUI.showToast('Please log in to save bookmarks.', 'warning');
    return;
  }
  try {
    const res = await window.EduNetAPI.apiFetch('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify({ item_type: 'lesson', item_id: currentId })
    });
    const btn = document.getElementById('bookmarkBtn');
    if (btn) {
      if (res.bookmarked) {
        btn.innerHTML = '🔖 Bookmarked';
        btn.classList.add('btn-bookmarked');
        window.RoadmapUI.showToast('Lesson saved to bookmarks!', 'success');
      } else {
        btn.innerHTML = '📑 Bookmark';
        btn.classList.remove('btn-bookmarked');
        window.RoadmapUI.showToast('Bookmark removed', 'info');
      }
    }
  } catch (err) {
    window.RoadmapUI.showToast(err.message, 'warning');
  }
}

// ── Wire misc UI elements ─────────────────────────────────────
function _wireUI() {
  // Bookmark button click
  const bmBtn = document.getElementById('bookmarkBtn');
  if (bmBtn) bmBtn.onclick = toggleBookmark;

  // Video modal close
  const vidClose = document.getElementById('vidModalClose');
  if (vidClose) vidClose.onclick = () => {
    const modal = document.getElementById('vidModal');
    const iframe = document.getElementById('vidIframe');
    if (modal) modal.classList.remove('active');
    if (iframe) iframe.src = '';
  };
  document.getElementById('vidModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'vidModal') {
      const iframe = document.getElementById('vidIframe');
      if (iframe) iframe.src = '';
      e.currentTarget.classList.remove('active');
    }
  });

  // AI modal buttons
  const aiClose = document.getElementById('aiModalClose');
  if (aiClose) aiClose.onclick = () => document.getElementById('aiModal')?.classList.remove('active');

  document.querySelectorAll('.ai-tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.ai;
      if (window.handleAIAction) {
        window.handleAIAction(action);
      } else {
        // Open AI modal
        const modal = document.getElementById('aiModal');
        if (modal) modal.classList.add('active');
      }
    });
  });

  // Mock interview button
  const mockBtn = document.getElementById('mockInterviewBtn');
  if (mockBtn) mockBtn.onclick = () => {
    const currentLesson = window.LessonNav?.currentUI?.title || 'Current Topic';
    const currentLessonId = window.LessonNav?.currentLessonId;
    if (window.InterviewEngine) {
      window.InterviewEngine.startSession({
        topic: currentLesson,
        lessonId: currentLessonId,
        companyId: 'google',
        level: 'sde1'
      });
    } else {
      window.location.href = `interview.html?lessonId=${currentLessonId || ''}`;
    }
  };

  // Topbar avatar
  const avatarEl = document.getElementById('topbarAvatar');
  if (avatarEl && session?.user) {
    const initials = (session.user.username || 'ST').slice(0, 2).toUpperCase();
    avatarEl.textContent = initials;
  }

  // Take exam / cert buttons
  _wireCertSection();

  // Sidebar toggle for mobile
  _wireMobileSidebar();
}

// ── Certification section wiring ─────────────────────────────
function _wireCertSection() {
  const takeExamBtn = document.getElementById('takeExamBtn');
  const certLabel   = document.getElementById('certLabel');
  if (!takeExamBtn) return;

  window.ProgressManager.load(ROADMAP_ID).then(progress => {
    if (!progress) return;
    const total = progress.lessons_total || 0;
    const done  = progress.lessons_completed || 0;
    if (done >= total && total > 0) {
      takeExamBtn.style.display = 'inline-flex';
      if (certLabel) certLabel.textContent = 'You\'re eligible for the certification exam!';
    }
  });

  takeExamBtn.onclick = () => {
    if (window.startExamSession) window.startExamSession('final', ROADMAP_ID);
    else window.RoadmapUI.showToast('Certification exam available!', 'info');
  };
}

// ── Mobile sidebar toggle ─────────────────────────────────────
function _wireMobileSidebar() {
  const toggleBtn = document.getElementById('sidebarToggleBtn');
  const sidebar   = document.getElementById('learnSidebar');
  const overlay   = document.getElementById('sidebarOverlay');

  function openSidebar() {
    sidebar?.classList.add('mobile-open');
    overlay?.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  function closeSidebar() {
    sidebar?.classList.remove('mobile-open');
    overlay?.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (toggleBtn) toggleBtn.onclick = openSidebar;
  if (overlay) overlay.onclick = closeSidebar;

  document.getElementById('moduleList')?.addEventListener('click', (e) => {
    if (e.target.closest('.sb-lesson-item') && window.innerWidth < 768) {
      closeSidebar();
    }
  });
}

// ── Expose minimal globals ──────────────────────────────────
window.goToStepId = (id) => window.LessonNav.switchTab(id);
window.toggleBookmark = toggleBookmark;

// ── Start ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
