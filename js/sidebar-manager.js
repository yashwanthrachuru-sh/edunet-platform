// ============================================================
// js/sidebar-manager.js — EduNet Sidebar Manager
//
// Renders the Level → Module → Lesson hierarchy.
// Enforces: exactly ONE lesson highlighted as current.
// Persists expanded/collapsed state to localStorage.
// ============================================================
'use strict';

window.SidebarManager = (function () {

  // ── Internal State ───────────────────────────────────────────
  let _roadmap = null;
  let _currentLessonId = null;
  let _onLessonClick = null;       // callback(lessonId)
  let _expandedModules = {};        // { modId: bool }
  const STORAGE_KEY_PREFIX = 'edunet_sidebar_v2_';

  // Level display config
  const LEVEL_CONFIG = {
    beginner:     { label: 'Beginner',     icon: '🌱', cls: 'level-beginner',     order: 1 },
    intermediate: { label: 'Intermediate', icon: '🔥', cls: 'level-intermediate',  order: 2 },
    expert:       { label: 'Expert',       icon: '⚡', cls: 'level-expert',        order: 3 },
  };

  // ── Init ─────────────────────────────────────────────────────
  function init(roadmap, currentLessonId, onLessonClick) {
    _roadmap = roadmap;
    _currentLessonId = currentLessonId ? parseInt(currentLessonId) : null;
    _onLessonClick = onLessonClick || null;
    _loadExpandedState();
  }

  // ── Persist expanded state ───────────────────────────────────
  function _storageKey() {
    return STORAGE_KEY_PREFIX + (_roadmap?.id || 'unknown');
  }

  function _loadExpandedState() {
    try {
      const raw = localStorage.getItem(_storageKey());
      _expandedModules = raw ? JSON.parse(raw) : {};
    } catch (e) {
      _expandedModules = {};
    }
  }

  function _saveExpandedState() {
    try {
      localStorage.setItem(_storageKey(), JSON.stringify(_expandedModules));
    } catch (e) {}
  }

  function setModuleExpanded(modId, expanded) {
    _expandedModules[modId] = !!expanded;
    _saveExpandedState();
  }

  // ── Group modules by level ───────────────────────────────────
  function _groupByLevel(modules) {
    const groups = { beginner: [], intermediate: [], expert: [] };
    (modules || []).forEach(mod => {
      const lvl = (mod.level || 'beginner').toLowerCase();
      if (groups[lvl]) groups[lvl].push(mod);
      else groups.beginner.push(mod);
    });
    return groups;
  }

  // ── Compute level stats from flat lesson arrays ──────────────
  function _getLevelStats(level) {
    const key = level.toLowerCase();
    const lessons = _roadmap?.[key] || [];
    if (!lessons.length) return { total: 0, done: 0, pct: 0 };
    const done = lessons.filter(l => l.completed).length;
    return { total: lessons.length, done, pct: Math.round((done / lessons.length) * 100) };
  }

  // ── Full Render ──────────────────────────────────────────────
  function render() {
    const container = document.getElementById('moduleList');
    if (!container || !_roadmap) return;

    // Update sidebar header
    const titleEl = document.getElementById('sbRoadmapTitle');
    if (titleEl) titleEl.textContent = _roadmap.title || 'Loading...';

    const allLessons = _getAllLessons();
    const doneCount = allLessons.filter(l => l.completed).length;
    const totalCount = allLessons.length;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

    const subEl = document.getElementById('sbRoadmapSub');
    if (subEl) subEl.textContent = `${totalCount} lessons · ${pct}% complete`;

    const fillEl = document.getElementById('sbProgressFill');
    if (fillEl) fillEl.style.width = `${pct}%`;

    const textEl = document.getElementById('sbProgressText');
    if (textEl) textEl.textContent = `${doneCount} / ${totalCount} complete`;

    // Build Level sections
    const groups = _groupByLevel(_roadmap.modules || []);
    const levelOrder = ['beginner', 'intermediate', 'expert'];
    let html = '';
    levelOrder.forEach(lvl => {
      const mods = groups[lvl];
      if (!mods || !mods.length) return;
      html += _renderLevelSection(lvl, mods);
    });

    container.innerHTML = html || '<div style="padding:1.5rem;color:var(--mist);font-size:13px;text-align:center;">No lessons found.</div>';

    // Attach event listeners
    _attachEvents(container);

    // Auto-scroll to current lesson
    scrollToCurrentLesson();
  }

  // ── Render one Level section ─────────────────────────────────
  function _renderLevelSection(level, modules) {
    const cfg = LEVEL_CONFIG[level] || LEVEL_CONFIG.beginner;
    const stats = _getLevelStats(level);
    const isComplete = stats.total > 0 && stats.done === stats.total;

    // Determine if this level has any active/unlocked lesson (expand by default if so)
    const hasCurrentLesson = modules.some(m =>
      (m.lessons || []).some(l => l.id === _currentLessonId || l.status === 'current')
    );

    // Level is locked if all its lessons are locked
    const allLessonsLocked = modules.every(m => (m.lessons || []).every(l => l.locked));
    const isLevelLocked = allLessonsLocked && stats.done === 0;

    const levelBodyId = `level-body-${level}`;
    // Default: expand if has current lesson or is not locked
    const isExpanded = hasCurrentLesson || !isLevelLocked;

    const progressColor = isComplete ? 'var(--emerald)' : 'var(--accent)';

    return `
    <div class="sb-level-section ${isLevelLocked ? 'sb-level-locked' : ''}" data-level="${level}">
      <div class="sb-level-header" onclick="SidebarManager.toggleLevel('${level}')" role="button" tabindex="0" aria-expanded="${isExpanded}">
        <div class="sb-level-left">
          <span class="sb-level-icon">${cfg.icon}</span>
          <span class="sb-level-label ${cfg.cls}">${cfg.label}</span>
          ${isLevelLocked ? '<span class="sb-lock-icon">🔒</span>' : ''}
          ${isComplete ? '<span class="sb-complete-icon" style="color:var(--emerald);">✓</span>' : ''}
        </div>
        <div class="sb-level-right">
          <span class="sb-level-pct" style="color:${progressColor};">${stats.pct}%</span>
          <svg class="sb-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 9l6 6 6-6"/></svg>
        </div>
      </div>
      <div class="sb-level-body" id="${levelBodyId}" style="${isExpanded ? '' : 'display:none;'}">
        ${modules.map(mod => _renderModuleAccordion(mod)).join('')}
      </div>
    </div>`;
  }

  // ── Render one Module accordion ──────────────────────────────
  function _renderModuleAccordion(mod) {
    const lessons = mod.lessons || [];
    const doneCount = lessons.filter(l => l.completed).length;
    const totalCount = lessons.length;
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    const allDone = doneCount === totalCount && totalCount > 0;

    // Auto-expand if contains current lesson or if not yet expanded state is saved
    const hasCurrentLesson = lessons.some(l => l.id === _currentLessonId || l.status === 'current');
    const isExpanded = hasCurrentLesson
      ? true
      : (_expandedModules[mod.id] !== undefined ? _expandedModules[mod.id] : !allDone);

    const bodyId = `mod-body-${mod.id}`;
    const progressColor = allDone ? 'var(--emerald)' : 'var(--accent)';

    const RUI = window.RoadmapUI || {};
    const esc = RUI.escapeHtml || (s => (s || ''));
    const pBar = RUI.renderProgressBar || (() => '');

    return `

    <div class="sb-module-accordion" id="sb-mod-${mod.id}" data-modid="${mod.id}">
      <div class="sb-module-header" onclick="SidebarManager.toggleModule(${mod.id})" role="button" tabindex="0" aria-expanded="${isExpanded}">
        <div class="sb-module-left">
          <svg class="sb-mod-chevron ${isExpanded ? 'open' : ''}" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 6l6 6-6 6"/></svg>
          <span class="sb-module-name">${allDone ? '<span class="sb-done-check">✓</span> ' : ''}${esc(mod.title)}</span>
        </div>
        <div class="sb-module-right">
          <span class="sb-module-count" style="color:${allDone ? 'var(--emerald)' : 'var(--mist-dim)'};">${doneCount}/${totalCount}</span>
        </div>
      </div>
      <div class="sb-module-body" id="${bodyId}" style="${isExpanded ? '' : 'display:none;'}">
        <div class="sb-module-prog">${pBar(pct, progressColor, '3px')}</div>
        ${lessons.map(l => _renderLessonItem(l)).join('')}
      </div>
    </div>`;
  }

  // ── Render one Lesson item ───────────────────────────────────
  function _renderLessonItem(lesson) {
    if (!lesson) return '';
    const id = lesson.id;
    const isCurrent = id === _currentLessonId;
    const RUI = window.RoadmapUI || {};
    const esc = RUI.escapeHtml || (s => (s || ''));

    const isCompleted = !!lesson.completed;
    const isLocked = !!lesson.locked && !isCompleted;


    // Determine state — backend status field is the source of truth
    let stateClass, icon, subtext;
    if (isCompleted) {
      stateClass = 'ls-completed';
      icon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;color:var(--emerald);"><path d="M20 6L9 17l-5-5"/></svg>`;
      subtext = 'Completed';
    } else if (isLocked) {
      stateClass = 'ls-locked';
      icon = `<span style="font-size:11px;flex-shrink:0;opacity:.7;">🔒</span>`;
      subtext = 'Locked';
    } else if (isCurrent) {
      stateClass = 'ls-current';
      icon = `<span class="ls-play-icon">▶</span>`;
      subtext = 'In Progress';
    } else {
      stateClass = 'ls-unlocked';
      icon = `<span style="font-size:10px;flex-shrink:0;color:var(--mist-dim);">○</span>`;
      subtext = 'Available';
    }

    // Clean title — strip "— Lesson N:" prefix if present
    const rawTitle = lesson.title || 'Untitled';
    const cleanTitle = rawTitle.includes('— Lesson')
      ? (rawTitle.split('— Lesson')[1]?.replace(/^\s*\d+:\s*/, '').trim() || rawTitle)
      : rawTitle;

    const clickable = !isLocked;
    const activeAttr = isCurrent ? 'aria-current="true"' : '';
    const disabledAttr = isLocked ? 'aria-disabled="true"' : '';

    return `
    <div class="sb-lesson-item ${stateClass} ${isCurrent ? 'current' : ''}"
         data-lid="${id}"
         role="button"
         tabindex="${isLocked ? -1 : 0}"
         ${activeAttr}
         ${disabledAttr}
         title="${esc(cleanTitle)}"
         ${clickable ? `onclick="SidebarManager.handleLessonClick(${id})"` : ''}>
      <div class="sb-lesson-icon">${icon}</div>
      <div class="sb-lesson-info">
        <div class="sb-lesson-title">${esc(cleanTitle)}</div>
        <div class="sb-lesson-sub">${subtext}</div>
      </div>
    </div>`;
  }


  // ── Toggle Level section ─────────────────────────────────────
  function toggleLevel(level) {
    const bodyEl = document.getElementById(`level-body-${level}`);
    if (!bodyEl) return;
    const header = bodyEl.previousElementSibling;
    const isExpanded = bodyEl.style.display !== 'none';
    bodyEl.style.display = isExpanded ? 'none' : '';
    if (header) header.setAttribute('aria-expanded', !isExpanded);
  }

  // ── Toggle Module accordion ──────────────────────────────────
  function toggleModule(modId) {
    const bodyEl = document.getElementById(`mod-body-${modId}`);
    const chevron = document.querySelector(`#sb-mod-${modId} .sb-mod-chevron`);
    if (!bodyEl) return;
    const isExpanded = bodyEl.style.display !== 'none';
    bodyEl.style.display = isExpanded ? 'none' : '';
    if (chevron) chevron.classList.toggle('open', !isExpanded);
    setModuleExpanded(modId, !isExpanded);

    const header = bodyEl.previousElementSibling;
    if (header) header.setAttribute('aria-expanded', !isExpanded);
  }

  // ── Lesson click handler ─────────────────────────────────────
  function handleLessonClick(lessonId) {
    const id = parseInt(lessonId);
    if (_onLessonClick) {
      _onLessonClick(id);
    }
  }

  // ── Set current lesson highlight ─────────────────────────────
  // Updates only the CSS classes — no full re-render.
  function setCurrentLesson(lessonId) {
    const id = parseInt(lessonId);
    if (_currentLessonId === id) return;
    _currentLessonId = id;

    // Remove current class from all lesson items
    document.querySelectorAll('.sb-lesson-item.current').forEach(el => {
      el.classList.remove('current', 'ls-current');
      // If not completed and not locked, restore to unlocked state
      if (!el.classList.contains('ls-completed') && !el.classList.contains('ls-locked')) {
        el.classList.add('ls-unlocked');
        el.querySelector('.sb-lesson-icon').innerHTML = `<span style="font-size:10px;flex-shrink:0;color:var(--mist-dim);">○</span>`;
        el.querySelector('.sb-lesson-sub').textContent = 'Available';
      }
      el.removeAttribute('aria-current');
    });

    // Apply current class to new lesson item
    const newCurrent = document.querySelector(`.sb-lesson-item[data-lid="${id}"]`);
    if (newCurrent && !newCurrent.classList.contains('ls-completed')) {
      newCurrent.classList.remove('ls-unlocked', 'ls-locked');
      newCurrent.classList.add('ls-current', 'current');
      newCurrent.setAttribute('aria-current', 'true');
      newCurrent.querySelector('.sb-lesson-icon').innerHTML = `<span class="ls-play-icon">▶</span>`;
      newCurrent.querySelector('.sb-lesson-sub').textContent = 'In Progress';
    }

    // Auto-expand parent module if collapsed
    const parentMod = newCurrent?.closest('.sb-module-accordion');
    if (parentMod) {
      const modId = parentMod.dataset.modid;
      const body = document.getElementById(`mod-body-${modId}`);
      if (body && body.style.display === 'none') {
        toggleModule(modId);
      }
    }
  }

  // ── Mark lesson as completed in sidebar ──────────────────────
  function markLessonCompleted(lessonId) {
    const id = parseInt(lessonId);
    const el = document.querySelector(`.sb-lesson-item[data-lid="${id}"]`);
    if (!el) return;
    el.classList.remove('ls-current', 'ls-unlocked', 'ls-locked', 'current');
    el.classList.add('ls-completed');
    el.removeAttribute('aria-current');
    el.querySelector('.sb-lesson-icon').innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;color:var(--emerald);"><path d="M20 6L9 17l-5-5"/></svg>`;
    el.querySelector('.sb-lesson-sub').textContent = 'Completed';

    // Update module progress bar + count
    const parentMod = el.closest('.sb-module-accordion');
    if (parentMod) {
      _updateModuleProgress(parentMod);
    }
  }

  // ── Unlock next lesson in sidebar ────────────────────────────
  function markLessonUnlocked(lessonId) {
    const id = parseInt(lessonId);
    const el = document.querySelector(`.sb-lesson-item[data-lid="${id}"]`);
    if (!el) return;
    if (el.classList.contains('ls-completed')) return;
    el.classList.remove('ls-locked');
    el.classList.add('ls-unlocked');
    el.removeAttribute('aria-disabled');
    el.setAttribute('tabindex', '0');
    el.setAttribute('onclick', `SidebarManager.handleLessonClick(${id})`);
    el.querySelector('.sb-lesson-icon').innerHTML = `<span style="font-size:10px;flex-shrink:0;color:var(--mist-dim);">○</span>`;
    el.querySelector('.sb-lesson-sub').textContent = 'Available';
  }

  // ── Update a single module's progress display ────────────────
  function _updateModuleProgress(modEl) {
    if (!modEl) return;
    const allItems = modEl.querySelectorAll('.sb-lesson-item');
    const doneItems = modEl.querySelectorAll('.sb-lesson-item.ls-completed');
    const total = allItems.length;
    const done = doneItems.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const allDone = done === total && total > 0;

    const countEl = modEl.querySelector('.sb-module-count');
    if (countEl) {
      countEl.textContent = `${done}/${total}`;
      countEl.style.color = allDone ? 'var(--emerald)' : 'var(--mist-dim)';
    }

    const progFill = modEl.querySelector('.rm-prog-fill');
    if (progFill) {
      progFill.style.width = `${pct}%`;
      progFill.style.background = allDone ? 'var(--emerald)' : 'var(--accent)';
    }

    // Add check to module name if all done
    const nameEl = modEl.querySelector('.sb-module-name');
    if (nameEl && allDone && !nameEl.querySelector('.sb-done-check')) {
      nameEl.innerHTML = '<span class="sb-done-check">✓</span> ' + nameEl.innerHTML;
    }
  }

  // ── Full refresh after completion (re-fetch + re-render) ─────
  function refreshAfterCompletion(updatedRoadmap) {
    if (updatedRoadmap) {
      _roadmap = updatedRoadmap;
    }
    const prevLesson = _currentLessonId;
    render();
    // Re-apply current lesson highlight
    if (prevLesson) {
      const currentEl = document.querySelector(`.sb-lesson-item[data-lid="${prevLesson}"]`);
      if (currentEl && currentEl.classList.contains('ls-completed')) {
        // Current lesson is now completed — find the next current
        const nextCurrent = document.querySelector('.sb-lesson-item.ls-current');
        if (nextCurrent) {
          _currentLessonId = parseInt(nextCurrent.dataset.lid);
        }
      }
    }
  }

  // ── Scroll to current lesson ─────────────────────────────────
  function scrollToCurrentLesson() {
    const el = document.querySelector('.sb-lesson-item.current, .sb-lesson-item.ls-current');
    if (el) {
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 150);
    }
  }

  // ── Get flat lesson list from roadmap ────────────────────────
  function _getAllLessons() {
    const lessons = [];
    if (!_roadmap) return lessons;
    ['beginner', 'intermediate', 'expert'].forEach(lvl => {
      if (_roadmap[lvl]) lessons.push(..._roadmap[lvl]);
    });
    return lessons;
  }

  // ── Attach keyboard events ───────────────────────────────────
  function _attachEvents(container) {
    // Keyboard: Enter/Space on lesson items
    container.querySelectorAll('.sb-lesson-item:not([aria-disabled="true"])').forEach(el => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const lid = el.dataset.lid;
          if (lid) handleLessonClick(parseInt(lid));
        }
      });
    });
    // Keyboard: Enter/Space on module/level headers
    container.querySelectorAll('.sb-module-header, .sb-level-header').forEach(el => {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          el.click();
        }
      });
    });
  }

  // ── Expose on window for inline onclick calls ────────────────
  window.SidebarManager = {
    init, render, refreshAfterCompletion, scrollToCurrentLesson,
    setCurrentLesson, markLessonCompleted, markLessonUnlocked,
    toggleLevel, toggleModule, handleLessonClick, setModuleExpanded,
  };
  return window.SidebarManager;

})();
