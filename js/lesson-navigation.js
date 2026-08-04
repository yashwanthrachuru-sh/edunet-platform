// ============================================================
// js/lesson-navigation.js — EduNet Lesson Navigation & Renderer
//
// Controls 10-tab lesson rendering, guided practice flow, note saving,
// and gated Prev/Next navigation.
// ============================================================
'use strict';

window.LessonNav = (function () {

  const { apiFetch, showToast } = window.EduNetAPI;
  const { escapeHtml, markdownToHtml, renderCodeBlock, safeStr, callout, sectionCard, emptyState } = window.RoadmapUI;

  // ── Tab Configuration ─────────────────────────────────────────
  const TABS = [
    { id: 'overview',   label: 'Overview',   icon: '🏠' },
    { id: 'objectives', label: 'Objectives', icon: '🎯' },
    { id: 'theory',     label: 'Theory',     icon: '📖' },
    { id: 'examples',   label: 'Examples',   icon: '💡' },
    { id: 'code',       label: 'Code',       icon: '💻' },
    { id: 'practice',   label: 'Practice',   icon: '🏋️' },
    { id: 'exercise',   label: 'Project',    icon: '🚀' },
    { id: 'resources',  label: 'Resources',  icon: '📚' },
    { id: 'summary',    label: 'Summary',    icon: '📝' },
    { id: 'quiz',       label: 'Quiz',       icon: '✍️' },
  ];

  // ── Navigation State ──────────────────────────────────────────
  let _roadmapId = null;
  let _currentLessonId = null;
  let _currentLessonData = null; // raw API response
  let _currentUI = null;         // normalized via LessonAdapter
  let _activeTab = 'overview';
  let _lessonCompleted = false;
  let _quizPassed = false;
  let _saveNoteDebounced = null;

  // Callbacks
  let onLessonLoaded = null;
  let onProgressChanged = null;

  // ── Init ─────────────────────────────────────────────────────
  function init(roadmapId, options) {
    _roadmapId = roadmapId;
    if (options) {
      if (options.onLessonLoaded) onLessonLoaded = options.onLessonLoaded;
      if (options.onProgressChanged) onProgressChanged = options.onProgressChanged;
    }
    _saveNoteDebounced = RoadmapUI.debounce(_saveNote, 1500);
    _wireNoteEvents();
  }

  // ── Open a specific lesson by ID ──────────────────────────────
  async function openLesson(lessonId) {
    if (!lessonId) return;
    const id = parseInt(lessonId);
    if (isNaN(id)) return;

    _currentLessonId = id;

    // Show loading skeleton
    document.getElementById('contentLoading').style.display = 'flex';
    document.getElementById('moduleContent').style.display = 'none';

    // Highlight sidebar
    window.SidebarManager.setCurrentLesson(id);

    try {
      const data = await apiFetch(`/api/lessons/${id}`);
      if (!data.success) throw new Error(data.message || 'Failed to load lesson');

      if (data.locked) {
        RoadmapUI.showToast('This lesson is locked. Complete preceding lessons and pass the quiz (≥70%) to unlock.', 'warning');
        document.getElementById('contentLoading').style.display = 'none';
        return;
      }

      _currentLessonData = data;
      _currentUI = window.LessonAdapter.normalize(data);
      _lessonCompleted = !!data.completed;

      // Check localStorage for quiz state, but preserve server completion state
      if (window.StageEngine && _currentUI.id) {
        const lsp = window.StageEngine.LessonStageProgress.load(_currentUI.id);
        _quizPassed = !!lsp?.quizPassed || _lessonCompleted;
      } else {
        _quizPassed = _lessonCompleted;
      }

      renderLessonContent(data);
      if (onLessonLoaded) onLessonLoaded(_currentUI, data);

    } catch (err) {
      RoadmapUI.showToast('Error loading lesson: ' + err.message, 'error');
      const loadingEl = document.getElementById('contentLoading');
      if (loadingEl) {
        loadingEl.innerHTML = `<div style="text-align:center;padding:3rem;color:var(--rose);">
          <div style="font-size:2rem;margin-bottom:1rem;">⚠️</div>
          <div>Failed to load lesson.</div>
          <small style="color:var(--mist);">${escapeHtml(err.message)}</small>
        </div>`;
      }
    }
  }

  // ── Render full lesson ────────────────────────────────────────
  function renderLessonContent(data) {
    const ui = _currentUI;

    document.getElementById('contentLoading').style.display = 'none';
    document.getElementById('moduleContent').style.display = 'block';

    // ── Header & Breadcrumb metadata (Strict Alignment) ──────
    const tbRm = document.getElementById('tbRoadmapName');
    if (tbRm) tbRm.textContent = ui.roadmapTitle || (ui.roadmap ? ui.roadmap.toUpperCase() : 'Roadmap');

    const tbMod = document.getElementById('tbModuleName');
    if (tbMod) tbMod.textContent = ui.moduleTitle || ui.title;

    const eyebrow = document.getElementById('moduleRoadmapLabel');
    if (eyebrow) {
      const levelStr = (ui.level || 'Beginner').charAt(0).toUpperCase() + (ui.level || 'Beginner').slice(1);
      eyebrow.textContent = `${levelStr} › ${ui.moduleTitle || 'Module'} › Lesson ${ui.orderIndex || 1}`;
    }

    const titleEl = document.getElementById('moduleTitle');
    if (titleEl) titleEl.textContent = ui.title;

    const descEl = document.getElementById('moduleDesc');
    if (descEl) descEl.textContent = ui.shortDesc || '';

    const xpEl = document.getElementById('moduleXP');
    if (xpEl) xpEl.textContent = ui.xpReward || 100;

    const langEl = document.getElementById('moduleLanguageBadge');
    if (langEl) langEl.textContent = ui.language || 'general';


    // ── Status badge ──────────────────────────────────────────
    const statusBadge = document.getElementById('moduleStatusBadge');
    if (statusBadge) {
      if (_lessonCompleted) {
        statusBadge.textContent = '✓ Completed';
        statusBadge.className = 'badge badge-green';
      } else {
        statusBadge.textContent = 'In Progress';
        statusBadge.className = 'badge badge-blue';
      }
    }

    // ── Completion banner ─────────────────────────────────────
    const banner = document.getElementById('completionBanner');
    if (banner) banner.classList.toggle('show', _lessonCompleted);

    // ── Breadcrumb ────────────────────────────────────────────
    _updateBreadcrumb(ui);

    // ── Build tab headers ─────────────────────────────────────
    renderTabHeaders();

    // ── Render all tab contents ───────────────────────────────
    _renderOverviewTab(ui);
    _renderObjectivesTab(ui);
    _renderTheoryTab(ui);
    _renderExamplesTab(ui);
    _renderCodeTab(ui);
    _renderPracticeTab(ui);
    _renderExerciseTab(ui);
    _renderResourcesTab(ui, data.resources, data.videos);
    _renderSummaryTab(ui);
    _renderQuizTab(ui, data.quizzes);

    // ── Switch to overview tab ────────────────────────────────
    switchTab('overview');

    // ── Prev/Next navigation ──────────────────────────────────
    updatePrevNext(ui.previousLesson || ui.prevLesson, ui.nextLesson);


    // ── Load existing notes ───────────────────────────────────
    _loadNote(ui.id);

    // Scroll to top
    const content = document.getElementById('learnContent');
    if (content) content.scrollTop = 0;

    // Update page title
    document.title = `EduNet — ${ui.title}`;
  }

  // ── Build breadcrumb ─────────────────────────────────────────
  function _updateBreadcrumb(ui) {
    const bc = document.getElementById('lessonBreadcrumb');
    if (!bc) return;
    const lvlLabels = { beginner: 'Beginner', intermediate: 'Intermediate', expert: 'Expert' };
    const lvl = lvlLabels[(ui.level || 'beginner').toLowerCase()] || 'Beginner';
    bc.innerHTML = `
      <span>${lvl}</span>
      <span class="bc-sep">›</span>
      <span>${escapeHtml(ui.moduleTitle || 'Module')}</span>
      <span class="bc-sep">›</span>
      <span style="color:var(--frost);font-weight:600;">${escapeHtml(ui.title)}</span>`;
  }


  // ── Tab header rendering ──────────────────────────────────────
  function renderTabHeaders() {
    const container = document.getElementById('learnTabs');
    if (!container) return;
    container.innerHTML = TABS.map(tab => `
      <button class="lesson-tab ${tab.id === _activeTab ? 'active' : ''}"
              data-tab="${tab.id}"
              id="tab-btn-${tab.id}"
              onclick="LessonNav.switchTab('${tab.id}')"
              role="tab"
              aria-selected="${tab.id === _activeTab}"
              aria-controls="tab-panel-${tab.id}">
        <span class="tab-icon">${tab.icon}</span>
        <span class="tab-label">${tab.label}</span>
      </button>`).join('');
  }

  // ── Switch active tab ─────────────────────────────────────────
  function switchTab(tabId) {
    _activeTab = tabId;

    document.querySelectorAll('.lesson-tab').forEach(btn => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    document.querySelectorAll('.lesson-tab-panel').forEach(panel => {
      panel.style.display = panel.id === `tab-panel-${tabId}` ? 'block' : 'none';
    });

    const learnContent = document.getElementById('learnContent');
    if (learnContent) learnContent.scrollTop = 0;
  }

  // ════════════════════════════════════════════════════════════
  // TAB RENDERERS (Beginner-First LMS Guided Experience)
  // ════════════════════════════════════════════════════════════

  // ── Tab 1: Overview ──────────────────────────────────────────
  function _renderOverviewTab(ui) {
    const el = document.getElementById('tab-panel-overview');
    if (!el) return;
    const b = ui.beginner || {};
    const curiosity = safeStr(b.curiosityQuestion);
    const why = safeStr(b.whyExists || b.problemItSolves || b.realWorldAnalogy);
    const analogyText = safeStr(b.realWorldAnalogy);

    const nextTitle = ui.nextLesson ? _cleanTitle(ui.nextLesson.title) : 'Certification';

    el.innerHTML = sectionCard(`
      <!-- Guided Practice Flow Stepper -->
      <div class="rm-flow-stepper">
        <div class="rm-flow-item active" onclick="LessonNav.switchTab('overview')"><div class="rm-flow-icon">1</div><span>Overview</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item" onclick="LessonNav.switchTab('theory')"><div class="rm-flow-icon">2</div><span>Theory</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item" onclick="LessonNav.switchTab('examples')"><div class="rm-flow-icon">3</div><span>Examples</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item" onclick="LessonNav.switchTab('practice')"><div class="rm-flow-icon">4</div><span>Practice</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item" onclick="LessonNav.switchTab('exercise')"><div class="rm-flow-icon">5</div><span>Project</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item" onclick="LessonNav.switchTab('quiz')"><div class="rm-flow-icon">6</div><span>Quiz (70%)</span></div>
        <div class="rm-flow-sep"></div>
        <div class="rm-flow-item ${_lessonCompleted ? 'done' : ''}"><div class="rm-flow-icon">${_lessonCompleted ? '✓' : '🔓'}</div><span>Unlock</span></div>
      </div>

      <!-- Learning Journey Bar -->
      <div class="rm-journey-bar">
        <span style="font-weight:700;font-size:11.5px;color:var(--mist-dim);">PATH:</span>
        <span class="rm-journey-step active">▶ ${escapeHtml(ui.title)}</span>
        <span class="rm-journey-arrow">→</span>
        <span class="rm-journey-step ${_lessonCompleted ? 'completed' : 'locked'}">${_lessonCompleted ? '✓ Unlocked' : '🔒 Next'}: ${escapeHtml(nextTitle)}</span>
      </div>

      ${curiosity ? `<div class="rm-curiosity-hook">${escapeHtml(curiosity)}</div>` : ''}
      <h2 style="margin-top:${curiosity ? '1.5rem' : '0'}; font-size:1.4rem;">🏠 ${escapeHtml(ui.title)}</h2>
      <p class="rm-p" style="color:var(--mist);font-size:15px;margin-bottom:1.5rem;">${escapeHtml(ui.shortDesc || 'Master this concept step-by-step with clear mental models, visual code examples, and practice.')}</p>

      <!-- Before You Start & Outcomes Cards -->
      <div class="rm-pre-grid">
        <div class="rm-pre-card">
          <div class="rm-pre-title" style="color:var(--emerald);">✔ Before Starting This Lesson</div>
          <ul class="rm-list" style="margin-bottom:0;font-size:13px;">
            ${(ui.prerequisites && ui.prerequisites.length)
              ? ui.prerequisites.map(p => `<li>${escapeHtml(safeStr(p))}</li>`).join('')
              : `<li>Environment setup & file execution</li><li>Basic syntax & console output</li>`}
          </ul>
        </div>
        <div class="rm-pre-card">
          <div class="rm-pre-title" style="color:var(--accent);">🎯 After This Lesson You'll Be Able To</div>
          <ul class="rm-list" style="margin-bottom:0;font-size:13px;">
            ${(ui.learningObjectives && ui.learningObjectives.length)
              ? ui.learningObjectives.slice(0, 4).map(o => `<li>${escapeHtml(safeStr(o))}</li>`).join('')
              : `<li>Understand core ${escapeHtml(ui.title)} mechanics</li><li>Write clean, error-free runnable code</li><li>Avoid beginner pitfalls & naming bugs</li><li>Solve real-world programming problems</li>`}
          </ul>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:.85rem;margin-bottom:1.5rem;">
        <div class="rm-info-card">
          <div class="rm-info-card-label">⏱ Estimated Time</div>
          <div class="rm-info-card-value">${RoadmapUI.formatTime(ui.estimatedTime || 25)}</div>
        </div>
        <div class="rm-info-card">
          <div class="rm-info-card-label">⭐ XP Reward</div>
          <div class="rm-info-card-value">${ui.xpReward || 100} XP</div>
        </div>
        <div class="rm-info-card">
          <div class="rm-info-card-label">🔖 Level</div>
          <div class="rm-info-card-value" style="text-transform:capitalize;">${ui.level || ui.difficulty || 'Beginner'}</div>
        </div>
      </div>

      ${why ? `<div class="rm-why-section">
        <h3>💡 Why Am I Learning This?</h3>
        <div class="rm-why-body">${markdownToHtml(why)}</div>
      </div>` : ''}

      <!-- Real-World Applications -->
      <div class="rm-why-section" style="margin-top:1.25rem;">
        <h3>🌐 Real-World Applications (Where is this used?)</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(200px, 1fr));gap:.6rem;margin-top:.75rem;">
          <div style="background:var(--abyss-2);padding:.6rem .85rem;border-radius:6px;font-size:12.5px;color:var(--text);border:1px solid var(--border);">📸 User profiles & usernames</div>
          <div style="background:var(--abyss-2);padding:.6rem .85rem;border-radius:6px;font-size:12.5px;color:var(--text);border:1px solid var(--border);">🏦 Account balances & totals</div>
          <div style="background:var(--abyss-2);padding:.6rem .85rem;border-radius:6px;font-size:12.5px;color:var(--text);border:1px solid var(--border);">🛒 E-commerce shopping carts</div>
          <div style="background:var(--abyss-2);padding:.6rem .85rem;border-radius:6px;font-size:12.5px;color:var(--text);border:1px solid var(--border);">🤖 AI model inputs & data</div>
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="LessonNav.switchTab('theory')">Start Theory →</button>
      </div>
    `, 'var(--accent)');
  }

  // ── Tab 2: Objectives ────────────────────────────────────────
  function _renderObjectivesTab(ui) {
    const el = document.getElementById('tab-panel-objectives');
    if (!el) return;
    const objs = (ui.learningObjectives || []).filter(o => safeStr(o));
    if (!objs.length) {
      el.innerHTML = emptyState('🎯', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }

    el.innerHTML = sectionCard(`
      <h2>🎯 Measurable Learning Objectives</h2>
      <p class="rm-p" style="color:var(--mist);margin-bottom:1.5rem;">By the end of this lesson you will be able to check off each of these goals:</p>
      <div class="rm-objectives-list">
        ${objs.map((obj, i) => `
          <div class="rm-objective-item">
            <div class="rm-obj-num">✓</div>
            <div class="rm-obj-text">${markdownToHtml(safeStr(obj))}</div>
          </div>`).join('')}
      </div>

      ${(ui.keywords || []).length ? `<div style="margin-top:1.75rem;">
        <h4 style="font-size:13.5px;color:var(--mist);margin-bottom:.5rem;">🏷 Key Concepts & Keywords</h4>
        <div style="display:flex;flex-wrap:wrap;gap:.4rem;">
          ${ui.keywords.map(k => `<code class="rm-inline-code">${escapeHtml(k)}</code>`).join('')}
        </div>
      </div>` : ''}
    `, 'var(--purple, #8b5cf6)');
  }

  // ── Tab 3: Theory (Topic-Aware Guided Beginner Flow) ─────────
  function _renderTheoryTab(ui) {
    const el = document.getElementById('tab-panel-theory');
    if (!el) return;
    const b = ui.beginner || {};
    const im = ui.intermediate || {};

    // Detect one of 21 topic categories (Variables, Conditions, Loops, Stack, OS, Networking, etc.)
    const conceptCategory = RoadmapUI.detectTopicCategory(ui.title, ui.moduleTitle, ui.keywords);

    const auth = ui.authored || {};
    const simple      = auth.plainEnglish || safeStr(b.simpleExplanation);
    const syntax      = auth.stepByStepExplanation || safeStr(b.syntaxExplanation);
    const deeper      = safeStr(im.deeperExplanation);
    let analogyText = (auth.realLifeStory && auth.realLifeStory.text) ? auth.realLifeStory.text : safeStr(b.realWorldAnalogy);

    // If analogy is missing or contains generic filler text, generate category-tailored real-world story
    if (!analogyText || analogyText.includes('specialized workspace') || analogyText.includes('factory') || analogyText.includes('structured logic pattern')) {
      if (conceptCategory === 'stack') {
        analogyText = 'Imagine a stack of cafeteria plates. You add new plates on top (`Push`), and you pick plates off the top (`Pop`). You can never remove the bottom plate without taking off the top plates first!';
      } else if (conceptCategory === 'queue') {
        analogyText = 'Imagine people standing in a line at a ticket counter. The first person to enter the line is the first person served and first to leave (`First-In, First-Out`)!';
      } else if (conceptCategory === 'trees') {
        analogyText = 'Imagine a company organization chart. The CEO sits at the top (`Root Node`). Managers sit underneath (`Child Nodes`), and employees branch out below them!';
      } else if (conceptCategory === 'graphs') {
        analogyText = 'Imagine Google Maps showing cities connected by highways. Each city is a node (vertex) and each highway is an edge connecting two cities!';
      } else if (conceptCategory === 'arrays') {
        analogyText = 'Imagine a row of numbered school lockers. Each locker has a fixed number (`index`). If you know the locker index, you can immediately open it in constant time!';
      } else if (conceptCategory === 'os') {
        analogyText = 'Imagine an airport traffic controller directing airplanes on runways. The Operating System allocates CPU time slices so programs run smoothly without crashing into each other!';
      } else if (conceptCategory === 'networking' || conceptCategory === 'web_api') {
        analogyText = 'Imagine ordering food from a restaurant. You (`Client`) hand your order to the waiter (`API Request`), who brings it to the kitchen (`Server`) and returns your meal (`Response`)!';
      } else if (conceptCategory === 'database') {
        analogyText = 'Imagine a hospital record spreadsheet. Each student or patient has a row, and columns hold specific fields like Name, Age, and Medical ID!';
      } else {
        analogyText = `Imagine a labeled storage box. A variable is simply a box with a label holding a specific value inside your computer memory!`;
      }
    }

    const steps     = (auth.executionWalkthrough && auth.executionWalkthrough.length) ? auth.executionWalkthrough : (Array.isArray(b.stepByStep) ? b.stepByStep : []);
    const mistakes  = (auth.commonMistakes && auth.commonMistakes.length) ? auth.commonMistakes : (Array.isArray(b.commonMistakes) ? b.commonMistakes.filter(Boolean) : []);
    const practices = Array.isArray(im.bestPractices) ? im.bestPractices.filter(Boolean) : [];


    el.innerHTML = sectionCard(`
      <h2>📖 Guided Learning Theory</h2>

      <!-- 1. Encouraging Welcome Box -->
      <div style="background:rgba(99,102,241,.08);border:1px solid rgba(99,102,241,.2);border-radius:10px;padding:1rem 1.25rem;margin-bottom:1.5rem;">
        <div style="font-weight:700;font-size:14px;color:var(--frost);margin-bottom:.3rem;">👋 Welcome to ${escapeHtml(ui.title)}!</div>
        <div style="font-size:13.5px;color:var(--text);line-height:1.6;">Don't worry if you have zero coding experience! We will learn this step-by-step using stories, topic-specific visual diagrams, and guided execution.</div>
      </div>

      <!-- 2. Real-Life Story & Analogy (FIRST, before any code!) -->
      <div class="rm-analogy" style="background:linear-gradient(135deg, rgba(99,102,241,.08), rgba(168,85,247,.05));border-left:4px solid var(--accent);margin-bottom:1.5rem;">
        <h4 style="font-size:15px;">📦 1. Imagine This Real-Life Story</h4>
        <div style="font-size:13.5px;line-height:1.75;color:var(--text);">
          ${markdownToHtml(analogyText)}
        </div>
      </div>


      <!-- 3. Topic-Specific Visualizer -->
      <div style="margin-bottom:1.5rem;">
        <h3 class="rm-h3">🎨 2. Topic-Specific Visual Model</h3>
        ${RoadmapUI.renderTopicSpecificVisualizer(conceptCategory, ui.title, ui)}
      </div>

      <!-- 4. Interactive Student Widget (Live interactive experimentation) -->
      ${(window.InteractiveWidgets && conceptCategory === 'variables') ? `<div style="margin-bottom:1.5rem;">${window.InteractiveWidgets.renderMemoryInspector('memWidgetContainer', 'age', '18')}</div>` : ''}
      ${(window.InteractiveWidgets && conceptCategory === 'loops') ? `<div style="margin-bottom:1.5rem;">${window.InteractiveWidgets.renderLoopPlayer()}</div>` : ''}
      ${(window.InteractiveWidgets && conceptCategory === 'stack') ? `<div style="margin-bottom:1.5rem;">${window.InteractiveWidgets.renderStackDeck()}</div>` : ''}


      <!-- 4. Plain English Explanation (Zero Jargon) -->
      ${simple ? `
        <div style="margin-top:1.5rem;">
          <h3 class="rm-h3">📌 3. Plain-English Explanation (What is this?)</h3>
          <div class="rm-theory-body">${markdownToHtml(simple)}</div>
        </div>` : ''}

      <!-- 5. Introducing Code & Syntax -->
      ${syntax ? `
        <div style="margin-top:1.5rem;">
          <h3 class="rm-h3">🔤 4. Introducing Code & Syntax</h3>
          <div class="rm-theory-body">${markdownToHtml(syntax)}</div>
        </div>` : ''}

      <!-- 6. Step-by-Step Code Execution -->
      <div style="margin-top:1.75rem;">
        <h3 class="rm-h3">📋 5. Step-by-Step Code Execution Inspector</h3>
        ${RoadmapUI.renderExecutionSteps(steps, ui)}
      </div>


      <!-- 8. What Happens Behind the Scenes -->
      ${deeper ? `
        <div style="margin-top:1.5rem;">
          <h3 class="rm-h3">⚙️ 7. What Happens Behind the Scenes</h3>
          <div class="rm-theory-body">${markdownToHtml(deeper)}</div>
        </div>` : ''}

      <!-- 9. What Beginners Usually Misunderstand (Common Mistakes) -->
      ${mistakes.length ? `
        <div style="margin-top:1.75rem;">
          <h3 class="rm-h3">❌ 8. What Beginners Usually Misunderstand & How to Fix It</h3>
          ${RoadmapUI.renderMistakes(mistakes)}
        </div>` : ''}

      <!-- 10. Beginner Pro-Tips -->
      ${practices.length ? `
        <div style="margin-top:1.5rem;">
          ${callout('tip', '💡 9. Beginner Pro-Tips & Best Practices', practices.map((p, i) => `• ${typeof p === 'object' ? (p.practice || p.rule || JSON.stringify(p)) : p}`).join('\n'))}
        </div>` : ''}

      <div style="display:flex;justify-content:flex-end;margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="LessonNav.switchTab('examples')">View Code Examples →</button>
      </div>
    `, '#10b981');
  }



  // ── Tab 4: Examples ──────────────────────────────────────────
  function _renderExamplesTab(ui) {
    const el = document.getElementById('tab-panel-examples');
    if (!el) return;
    const lang = ui.language || 'javascript';
    const allExamples = [
      ...((ui.beginner || {}).examples || []),
      ...((ui.intermediate || {}).examples || []),
      ...((ui.expert || {}).examples || []),
    ].filter(ex => ex && (ex.code || ex.title));

    if (!allExamples.length) {
      el.innerHTML = emptyState('💡', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }


    const levelLabels = ['🌱 Beginner', '🔥 Intermediate', '⚡ Expert'];
    const bLen = ((ui.beginner || {}).examples || []).length;
    const iLen = ((ui.intermediate || {}).examples || []).length;

    el.innerHTML = sectionCard(`
      <h2>💡 Visual Code Examples</h2>
      <p class="rm-p" style="color:var(--mist);margin-bottom:1.5rem;">Learn through ${allExamples.length} runnable code examples with step-by-step output previews.</p>
      ${allExamples.map((ex, i) => {
        const levelIdx = i < bLen ? 0 : i < bLen + iLen ? 1 : 2;
        return `
          <div class="rm-example-block">
            <div class="rm-example-header">
              <span class="rm-example-level">${levelLabels[levelIdx]}</span>
              <span class="rm-example-title">${escapeHtml(ex.title || `Example ${i + 1}`)}</span>
            </div>
            ${ex.explanation ? `<div class="rm-example-desc">${markdownToHtml(safeStr(ex.explanation))}</div>` : ''}
            ${ex.code ? renderCodeBlock(ex.code, lang, ex.title) : ''}
            ${ex.output ? `<div class="rm-example-output"><strong>Console Output:</strong><br><code>${escapeHtml(ex.output)}</code></div>` : ''}
            ${ex.explanation2 || ex.breakdown ? `<div class="rm-example-breakdown">${markdownToHtml(safeStr(ex.explanation2 || ex.breakdown))}</div>` : ''}
          </div>`;
      }).join('')}

      <div style="display:flex;justify-content:flex-end;margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="LessonNav.switchTab('practice')">Try Practice Exercises →</button>
      </div>
    `, 'var(--accent)');
  }

  // ── Tab 5: Code Reference ────────────────────────────────────
  function _renderCodeTab(ui) {
    const el = document.getElementById('tab-panel-code');
    if (!el) return;
    const lang = ui.language || 'javascript';
    const cs = ui.cheatsheet || {};
    const sections = Array.isArray(cs.sections) ? cs.sections : [];

    const codeSamples = [];
    const addCode = (code, title) => { if (code?.trim()) codeSamples.push({ code, title }); };
    ((ui.beginner || {}).examples || []).forEach((ex, i) => addCode(ex.code, ex.title || `Beginner Example ${i + 1}`));
    if ((ui.project || {}).starterCode) addCode(ui.project.starterCode, 'Starter Code');
    if ((ui.practice?.easy || {}).codeTemplate) addCode(ui.practice.easy.codeTemplate, 'Practice Template');

    el.innerHTML = sectionCard(`
      <h2>💻 Code Reference & Cheatsheet</h2>
      <p class="rm-p" style="color:var(--mist);margin-bottom:1.5rem;">Syntax reference and copyable code templates for <strong>${escapeHtml(ui.title)}</strong>.</p>

      ${sections.length ? `
        <h3 class="rm-h3">📑 Quick Reference</h3>
        ${sections.map(sec => `
          <div class="rm-code-section" style="margin-bottom:1rem;">
            <h4 class="rm-h4">${escapeHtml(sec.heading || sec.title || 'Syntax')}</h4>
            ${markdownToHtml(safeStr(sec.content || sec.markdown))}
          </div>`).join('')}` : ''}

      ${codeSamples.length ? `
        <h3 class="rm-h3" style="margin-top:${sections.length ? '1.5rem' : '0'};">🧩 Code Samples</h3>
        ${codeSamples.map(s => renderCodeBlock(s.code, lang, s.title)).join('')}` : ''}
    `, '#3b82f6');
  }

  function _cleanTokens(str) {
    if (!str) return '';
    return String(str)
      .replace(/TOKEN\d+\s*/g, '')
      .replace(/&#TOKEN\d+;?/g, '')
      .replace(/&#\d+;/g, '');
  }

  // ── Tab 6: Practice ──────────────────────────────────────────
  function _renderPracticeTab(ui) {
    const el = document.getElementById('tab-panel-practice');
    if (!el) return;
    const p = ui.practice || {};
    const lang = ui.language || 'javascript';

    const difficulties = [
      { key: 'easy',      label: '🟢 Easy Practice',   color: 'var(--emerald)' },
      { key: 'medium',    label: '🟡 Medium Challenge', color: '#fbbf24' },
      { key: 'hard',      label: '🔴 Advanced Problem', color: '#ef4444' },
      { key: 'debugging', label: '🐛 Debugging Task',   color: '#8b5cf6' },
    ];

    const hasPractice = difficulties.some(d => p[d.key]);
    if (!hasPractice) {
      el.innerHTML = emptyState('🏋️', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }


    el.innerHTML = sectionCard(`
      <h2>🏋️ Guided Practice Exercises</h2>
      <p class="rm-p" style="color:var(--mist);margin-bottom:1.5rem;">Apply what you learned by solving these exercises step-by-step.</p>
      ${difficulties.map(({ key, label, color }) => {
        const ex = p[key];
        if (!ex) return '';
        const task = typeof ex === 'object' ? ex : {};
        let title = safeStr(task.title || task.problem || task.prompt || '');
        if (!title || title === label) title = 'Practice Task';
        const description = safeStr(task.description || task.problem || task.prompt || '');
        const hints = Array.isArray(task.hints) ? task.hints : (task.hint ? [task.hint] : []);
        const solution = safeStr(task.solution || task.answer);
        const exId = `ex-sol-${key}-${_currentLessonId}`;

        return `
          <div class="rm-practice-block" style="border-left:3px solid ${color};margin-bottom:1.25rem;">
            <div class="rm-practice-header" style="display:flex;align-items:center;gap:.75rem;margin-bottom:.5rem;">
              <span class="rm-practice-level" style="color:${color};font-weight:700;">${label}</span>
              <span class="rm-practice-title" style="font-weight:600;color:var(--frost);">${escapeHtml(title)}</span>
            </div>
            ${description ? `<div class="rm-practice-desc">${markdownToHtml(_cleanTokens(description))}</div>` : ''}
            ${task.codeTemplate || task.starterCode || task.code ? renderCodeBlock(_cleanTokens(task.codeTemplate || task.starterCode || task.code), lang, 'Starter Code') : ''}
            ${task.expectedOutput ? `<div style="margin-top:.75rem;"><strong>🎯 Expected Output:</strong><pre style="background:var(--abyss-2);padding:.6rem .85rem;border-radius:6px;font-size:12.5px;color:var(--emerald);margin-top:.3rem;border:1px solid var(--border);">${escapeHtml(_cleanTokens(task.expectedOutput))}</pre></div>` : ''}
            ${hints.length ? `
              <details class="rm-hints" style="margin-top:.75rem;">
                <summary>💡 Show Hints</summary>
                <ul class="rm-list">${hints.map(h => `<li>${escapeHtml(_cleanTokens(safeStr(h)))}</li>`).join('')}</ul>
              </details>` : ''}
            ${solution ? `
              <details class="rm-solution" id="${exId}" style="margin-top:.75rem;">
                <summary>🔓 Show Solution & Explanation</summary>
                ${renderCodeBlock(_cleanTokens(solution), lang, 'Solution')}
              </details>` : ''}
          </div>`;
      }).join('')}

      <div style="display:flex;justify-content:flex-end;margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="LessonNav.switchTab('exercise')">Go to Mini Project →</button>
      </div>
    `, '#10b981');
  }

  // ── Tab 7: Exercise (Mini Project) ───────────────────────────
  function _renderExerciseTab(ui) {
    const el = document.getElementById('tab-panel-exercise');
    if (!el) return;
    const pr = ui.project || {};
    const lang = ui.language || 'javascript';

    if (!pr.title && !pr.description) {
      el.innerHTML = emptyState('🚀', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }

    const starterCodeClean = _cleanTokens(pr.starterCode);
    const solutionClean = _cleanTokens(pr.solution);

    el.innerHTML = sectionCard(`
      <h2>🚀 Lesson Mini Project</h2>
      ${pr.tagline ? `<p class="rm-tagline">${escapeHtml(pr.tagline)}</p>` : ''}
      <h3 class="rm-h3">${escapeHtml(pr.title || 'Mini Project')}</h3>
      ${pr.description ? `<div class="rm-project-desc">${markdownToHtml(_cleanTokens(pr.description))}</div>` : ''}

      ${(pr.requirements || []).length ? `
        <h4 class="rm-h4">📋 Project Requirements</h4>
        <ul class="rm-list">
          ${pr.requirements.map(r => `<li>${escapeHtml(_cleanTokens(safeStr(r)))}</li>`).join('')}
        </ul>` : ''}

      ${starterCodeClean ? `<h4 class="rm-h4">🧩 Starter Code Template</h4>${renderCodeBlock(starterCodeClean, lang, 'Starter Template')}` : ''}

      ${pr.expectedOutput ? `<h4 class="rm-h4">🎯 Expected Console Output</h4>
        <div class="rm-expected">${markdownToHtml(_cleanTokens(safeStr(pr.expectedOutput)))}</div>` : ''}

      ${solutionClean ? `
        <details class="rm-solution" style="margin-top:1.25rem;">
          <summary>🔓 View Complete Solution</summary>
          ${renderCodeBlock(solutionClean, lang, 'Solution')}
          ${pr.solutionExpl ? `<div class="rm-solution-expl">${markdownToHtml(_cleanTokens(safeStr(pr.solutionExpl)))}</div>` : ''}
        </details>` : ''}

      <div style="display:flex;justify-content:flex-end;margin-top:1.5rem;">
        <button class="btn btn-primary" onclick="LessonNav.switchTab('quiz')">Take Checkpoint Quiz →</button>
      </div>
    `, '#8b5cf6');
  }

  // ── Tab 8: Resources ─────────────────────────────────────────

  function _renderResourcesTab(ui, resources, videos) {
    const el = document.getElementById('tab-panel-resources');
    if (!el) return;

    const vids = Array.isArray(ui.videos) ? ui.videos : (Array.isArray(videos) ? videos : []);
    const res  = Array.isArray(ui.resources) ? ui.resources : (Array.isArray(resources) ? resources : []);
    const iv   = ui.interview || {};
    const qs   = Array.isArray(iv.questions) ? iv.questions : [];

    if (!vids.length && !res.length && !qs.length) {
      el.innerHTML = emptyState('📚', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }

    el.innerHTML = sectionCard(`
      <h2>📚 Recommended Learning Resources</h2>
      <p class="rm-p" style="color:var(--mist);margin-bottom:1.5rem;">Curated documentation, video courses, cheat sheets, and interview questions for <strong>${escapeHtml(ui.title)}</strong>.</p>



      ${vids.length ? `
        <h3 class="rm-h3">🎥 Video Lessons & Walkthroughs</h3>
        <div class="rm-videos-grid">
          ${vids.map(v => {
            const title = v.title || 'Video Lesson';
            const embedUrl = v.embed_url || v.youtube_url || v.url || '';
            const thumb = v.thumbnail || '';
            if (!embedUrl) return '';
            return `<div class="rm-video-card" onclick="LessonNav.openVideoModal('${escapeHtml(embedUrl)}', '${escapeHtml(title)}')">
              ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(title)}" class="rm-video-thumb">` : '<div class="rm-video-thumb-placeholder">▶</div>'}
              <div class="rm-video-title">${escapeHtml(title)}</div>
            </div>`;
          }).join('')}
        </div>` : ''}

      ${res.length ? `
        <h3 class="rm-h3" style="margin-top:${vids.length ? '1.5rem' : '0'};">🔗 Documentation & Cheat Sheets</h3>
        <div class="rm-resources-list">
          ${res.map(r => {
            const title = typeof r === 'string' ? r : (r.title || r.name || 'Resource');
            const url   = typeof r === 'string' ? r : (r.url || r.link || '#');
            const desc  = typeof r === 'object' ? (r.description || '') : '';
            return `<a class="rm-resource-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">
              <div class="rm-resource-icon">📘</div>
              <div>
                <div class="rm-resource-title">${escapeHtml(title)}</div>
                ${desc ? `<div class="rm-resource-desc">${escapeHtml(desc)}</div>` : ''}
              </div>
              <div class="rm-resource-ext">↗</div>
            </a>`;
          }).join('')}
        </div>` : ''}

      ${qs.length ? `
        <h3 class="rm-h3" style="margin-top:${(vids.length || res.length) ? '1.5rem' : '0'};">🎤 Top Company Interview Questions</h3>
        <div class="rm-interview-list">
          ${qs.map((q, i) => {
            const question = typeof q === 'string' ? q : (q.question || q.title || '');
            const answer   = typeof q === 'object' ? (q.fullAnswer || q.answer || '') : '';
            return `<div class="rm-interview-q">
              <div class="rm-interview-q-text">${i + 1}. ${escapeHtml(question)}</div>
              ${answer ? `<details class="rm-interview-answer">
                <summary>View Answer</summary>
                <div class="rm-interview-answer-body">${markdownToHtml(answer)}</div>
              </details>` : ''}
            </div>`;
          }).join('')}
        </div>` : ''}
    `, '#6366f1');
  }

  // ── Tab 9: Summary ───────────────────────────────────────────
  function _renderSummaryTab(ui) {
    const el = document.getElementById('tab-panel-summary');
    if (!el) return;
    const rv = ui.revision || {};
    const summary    = safeStr(rv.summary || rv.oneLineSummary);
    const takeaways  = Array.isArray(rv.keyTakeaways) ? rv.keyTakeaways.filter(Boolean) : [];
    const tricks     = Array.isArray(rv.memoryTricks) ? rv.memoryTricks.filter(Boolean) : [];
    const errors     = Array.isArray(rv.commonErrors) ? rv.commonErrors.filter(Boolean) : [];
    const checklist  = Array.isArray(rv.preInterviewChecklist) ? rv.preInterviewChecklist.filter(Boolean) : [];

    if (!summary && !takeaways.length && !tricks.length && !errors.length) {
      el.innerHTML = emptyState('📝', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }

    el.innerHTML = sectionCard(`
      <h2>📝 Lesson Summary ("Today You Learned")</h2>



      ${summary ? `<div class="rm-summary-hero">${markdownToHtml(summary)}</div>` : ''}

      <h3 class="rm-h3">✅ Today You Learned</h3>
      <ul class="rm-list">
        ${takeaways.length
          ? takeaways.map(t => `<li>${markdownToHtml(safeStr(t))}</li>`).join('')
          : `<li>The fundamental mechanics of ${escapeHtml(ui.title)}</li>
             <li>How to write, execute, and debug code cleanly</li>
             <li>Key naming conventions and best practices</li>
             <li>How to solve real-world problems using this concept</li>`}
      </ul>

      ${tricks.length ? `${callout('tip', 'Memory Tricks', tricks.map((t, i) => `${i + 1}. ${t}`).join('\n'))}` : ''}

      ${errors.length ? `${callout('warning', 'Common Errors Checklist', errors.map((e, i) => `${i + 1}. ${e}`).join('\n'))}` : ''}

      <!-- Next Topic Bridge -->
      <div style="background:rgba(59,130,246,.08);border:1px solid rgba(59,130,246,.2);border-radius:10px;padding:1rem 1.25rem;margin-top:1.5rem;">
        <div style="font-size:14px;font-weight:700;color:#60a5fa;margin-bottom:.3rem;">🗺 What Comes Next?</div>
        <div style="font-size:13.5px;color:var(--text);">Now that you understand <strong>${escapeHtml(ui.title)}</strong>, you are ready to learn ${ui.nextLesson ? `<strong>${escapeHtml(_cleanTitle(ui.nextLesson.title))}</strong>` : 'the next module'}! Pass the quiz (≥70%) to unlock it.</div>
      </div>

      <div class="rm-notes-section" style="margin-top:1.5rem;">
        <h3 class="rm-h3">📓 Your Personal Study Notes</h3>
        <textarea id="studentNotesArea"
          style="width:100%;min-height:140px;background:var(--abyss);border:1px solid var(--border);border-radius:8px;color:var(--text);padding:.85rem;font-family:inherit;font-size:13.5px;resize:vertical;"
          placeholder="Write your personal notes, thoughts, or reminders for this lesson..."></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:.5rem;">
          <span id="notesStatus" style="font-size:11px;color:var(--mist-dim);">Auto-saved.</span>
          <button class="btn btn-primary btn-sm" id="saveNotesBtn" onclick="LessonNav.saveNote()">Save Notes</button>
        </div>
      </div>
    `, '#10b981');
  }


  // ── Tab 10: Quiz & Unlock Flow ──────────────────────────────
  function _renderQuizTab(ui, quizzes) {
    const el = document.getElementById('tab-panel-quiz');
    if (!el) return;

    let allQuizzes = Array.isArray(quizzes) ? [...quizzes] : [];
    const uiMCQs = (ui.quiz?.mcqs || []);
    if (!allQuizzes.length && uiMCQs.length) {
      allQuizzes = uiMCQs;
    }

    if (!allQuizzes.length) {
      el.innerHTML = emptyState('✍️', 'Section Not Authored', 'This lesson section has not been authored yet.');
      return;
    }

    if (_lessonCompleted && _quizPassed) {

      el.innerHTML = sectionCard(`
        <div class="quiz-completed-state">
          <div style="font-size:2.5rem;margin-bottom:.75rem;">🎉</div>
          <h3 style="color:var(--emerald);">Quiz Passed! (Lesson Completed)</h3>
          <p style="color:var(--mist);margin-bottom:1rem;">You passed the checkpoint quiz with score ≥ 70%. The next lesson is unlocked!</p>
          <button class="btn btn-secondary btn-sm" onclick="QuizManager.render(window._cachedQuizzes || [], 'quiz-retry-container', ${ui.id})">Retake Quiz</button>
          <div id="quiz-retry-container" style="margin-top:1.5rem;"></div>
        </div>
      `, 'var(--emerald)');
      window._cachedQuizzes = allQuizzes;
      return;
    }

    el.innerHTML = `<div id="quizContainer"></div>`;
    window.QuizManager.render(allQuizzes, 'quizContainer', ui.id);
  }

  // ════════════════════════════════════════════════════════════
  // PREV/NEXT NAVIGATION
  // ════════════════════════════════════════════════════════════

  function updatePrevNext(prevLesson, nextLesson) {
    const prevBtn = document.getElementById('prevModBtn');
    const nextBtn = document.getElementById('nextModBtn');
    const navBar  = document.getElementById('moduleNav');

    if (!prevBtn || !nextBtn) return;
    if (navBar) navBar.style.display = 'flex';

    // Previous button
    if (prevLesson) {
      prevBtn.style.display = 'inline-flex';
      prevBtn.disabled = false;
      const prevTitle = _cleanTitle(prevLesson.title);
      prevBtn.innerHTML = `<span>←</span> ${escapeHtml(prevTitle)}`;
      prevBtn.onclick = () => openLesson(prevLesson.id);
    } else {
      prevBtn.style.display = 'inline-flex';
      prevBtn.disabled = true;
      prevBtn.innerHTML = '<span>←</span> First Lesson';
    }

    // Next button
    if (nextLesson) {
      nextBtn.style.display = 'inline-flex';
      const nextTitle = _cleanTitle(nextLesson.title);
      const isNextAvailable = _lessonCompleted || _quizPassed || !nextLesson.locked;
      if (isNextAvailable) {
        nextBtn.disabled = false;
        nextBtn.innerHTML = `${escapeHtml(nextTitle)} <span>→</span>`;
        nextBtn.onclick = () => openLesson(nextLesson.id);
        nextBtn.classList.add('btn-unlocked');
      } else {
        nextBtn.disabled = false;
        nextBtn.innerHTML = `${escapeHtml(nextTitle)} <span>🔒 →</span>`;
        nextBtn.onclick = () => {
          RoadmapUI.showToast(`Pass the Quiz (≥70%) to unlock "${nextTitle}"!`, 'warning');
          switchTab('quiz');
        };
        nextBtn.classList.remove('btn-unlocked');
      }
    } else {
      nextBtn.style.display = 'inline-flex';
      nextBtn.disabled = true;
      nextBtn.innerHTML = 'Last Lesson <span>✓</span>';
    }
  }

  function _cleanTitle(rawTitle) {
    if (!rawTitle) return 'Lesson';
    return rawTitle.includes('— Lesson')
      ? (rawTitle.split('— Lesson')[1]?.replace(/^\s*\d+:\s*/, '').trim() || rawTitle)
      : rawTitle;
  }

  function goToPrev() {
    if (_currentUI?.prevLesson) openLesson(_currentUI.prevLesson.id);
  }

  function goToNext() {
    if (_currentUI?.nextLesson) openLesson(_currentUI.nextLesson.id);
  }

  function openVideoModal(embedUrl, title) {
    const modal = document.getElementById('vidModal');
    const iframe = document.getElementById('vidIframe');
    const titleEl = document.getElementById('vidModalTitle');
    if (!modal || !iframe) return;
    if (titleEl) titleEl.textContent = title || 'Video';
    iframe.src = embedUrl;
    modal.classList.add('active');
  }

  function _wireNoteEvents() {
    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'studentNotesArea') {
        const statusEl = document.getElementById('notesStatus');
        if (statusEl) statusEl.textContent = 'Unsaved changes...';
        _saveNoteDebounced();
      }
    });
  }

  async function _saveNote() {
    const textarea = document.getElementById('studentNotesArea');
    const statusEl = document.getElementById('notesStatus');
    if (!textarea || !_currentLessonId) return;
    try {
      await ProgressManager.saveLessonNote(_currentLessonId, textarea.value);
      if (statusEl) statusEl.textContent = 'Saved ✓';
    } catch (e) {
      if (statusEl) statusEl.textContent = 'Save failed.';
    }
  }

  async function saveNote() {
    await _saveNote();
  }

  async function _loadNote(lessonId) {
    if (!lessonId) return;
    try {
      const note = await ProgressManager.loadLessonNote(lessonId);
      const textarea = document.getElementById('studentNotesArea');
      if (textarea) textarea.value = note || '';
    } catch (e) {}
  }

  function markCompleted() {
    _lessonCompleted = true;
    _quizPassed = true;
    const statusBadge = document.getElementById('moduleStatusBadge');
    if (statusBadge) {
      statusBadge.textContent = '✓ Completed';
      statusBadge.className = 'badge badge-green';
    }
    const banner = document.getElementById('completionBanner');
    if (banner) banner.classList.add('show');
    if (_currentUI) updatePrevNext(_currentUI.prevLesson, _currentUI.nextLesson);
  }

  const api = {
    init,
    openLesson,
    renderLessonContent,
    renderTabHeaders,
    switchTab,
    updatePrevNext,
    goToPrev,
    goToNext,
    openVideoModal,
    saveNote,
    markCompleted,
    get currentLessonId() { return _currentLessonId; },
    get currentUI() { return _currentUI; },
    get lessonCompleted() { return _lessonCompleted; },
    get quizPassed() { return _quizPassed; },
    set onLessonLoaded(fn) { onLessonLoaded = fn; },
    set onProgressChanged(fn) { onProgressChanged = fn; },
  };

  window.LessonNav = api;
  return api;

})();
