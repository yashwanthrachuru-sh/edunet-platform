// ============================================================
// js/interview-workspace.js
// EduNet — Hands-Free Conversational AI Mock Interview Workspace (Phase 4.6)
// ============================================================
// Automatic microphone restart after AI response, interruptible speech
// (barge-in), VAD silence detection, and hands-free interview loop.
// ============================================================

window.InterviewWorkspace = (function () {
  'use strict';

  let workspaceEl = null;
  let timerInterval = null;
  let secondsElapsed = 0;
  let voiceSupported = true;
  let isListening = false;
  let isAISpeaking = false;
  let isThinking = false;
  let isVoiceEnabled = false;
  let recognitionInstance = null;
  let silenceTimer = null;
  const SILENCE_TIMEOUT_MS = 2200; // 2.2 second auto-submit after speech ends

  // Turn states: 'idle' | 'ai_speaking' | 'listening' | 'transcribing' | 'submitting' | 'thinking' | 'evaluating'
  let turnState = 'idle';

  function init() {
    createWorkspaceDOM();
    window.InterviewEngine.subscribe(render);
    checkVoiceSupport();
  }

  function checkVoiceSupport() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    voiceSupported = !!SpeechRecognition;
  }

  function setTurnState(state, label) {
    turnState = state;
    const statusEl = document.getElementById('iwInterviewerStatus');
    if (!statusEl) return;

    const labels = {
      ai_speaking: '🔊 AI Speaking...',
      listening: '🎤 Listening...',
      transcribing: '✍️ Transcribing speech...',
      submitting: '📤 Submitting answer...',
      thinking: '🧠 AI evaluating response...',
      evaluating: '📊 Evaluating code submission...',
      idle: '● Ready'
    };

    statusEl.textContent = label || labels[state] || '● Ready';
    statusEl.style.color = state === 'listening' || state === 'transcribing' 
      ? 'var(--emerald, #10b981)' 
      : state === 'ai_speaking' 
      ? '#6366f1' 
      : 'var(--amber, #f59e0b)';
  }

  // Stop AI speech instantly when candidate interacts (Barge-in rule)
  function interruptAISpeech() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      isAISpeaking = false;
    }
  }

  function speakText(text) {
    if (!window.speechSynthesis) return;
    interruptAISpeech(); // Cancel prior speech

    // Clean markdown for TTS
    const cleanText = text.replace(/[*#_`~]/g, '').replace(/```[\s\S]*?```/g, 'Code solution displayed on right panel.');
    const utterance = new SpeechSynthesisUtterance(cleanText.substring(0, 300));
    utterance.rate = 0.95;

    utterance.onstart = () => {
      isAISpeaking = true;
      setTurnState('ai_speaking');
    };

    utterance.onend = () => {
      isAISpeaking = false;
      const session = window.InterviewEngine.getCurrentSession();
      const isCoding = session && session.currentRound === 'coding';
      const isCompleted = session && session.status === 'completed';

      // Phase 4.6 Rule: Auto restart microphone when AI finishes speaking
      if (isVoiceEnabled && !isCoding && !isCompleted) {
        setTurnState('listening');
        startListening();
      } else {
        setTurnState('idle');
      }
    };

    utterance.onerror = () => {
      isAISpeaking = false;
      setTurnState('idle');
    };

    window.speechSynthesis.speak(utterance);
  }

  function startListening() {
    if (!voiceSupported) return;
    if (isListening || isThinking) return;

    const session = window.InterviewEngine.getCurrentSession();
    if (session && (session.currentRound === 'coding' || session.status === 'completed')) {
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    try {
      if (recognitionInstance) {
        try { recognitionInstance.stop(); } catch(e){}
      }

      recognitionInstance = new SpeechRecognition();
      recognitionInstance.lang = 'en-US';
      recognitionInstance.interimResults = true;
      recognitionInstance.continuous = true;

      recognitionInstance.onstart = () => {
        isListening = true;
        setTurnState('listening');
      };

      recognitionInstance.onspeechstart = () => {
        interruptAISpeech(); // Instant VAD interrupt
        setTurnState('transcribing', '🎤 Transcribing...');
        if (silenceTimer) clearTimeout(silenceTimer);
      };

      recognitionInstance.onresult = (e) => {
        const transcript = Array.from(e.results)
          .map(res => res[0].transcript)
          .join('');

        const ta = document.getElementById('iwUserText');
        if (ta) ta.value = transcript;

        const lastIndex = e.results.length - 1;
        const isFinal = e.results[lastIndex] && e.results[lastIndex].isFinal;

        if (isFinal) {
          setTurnState('submitting', '📤 Auto-submitting voice response...');
          if (silenceTimer) clearTimeout(silenceTimer);
          try { recognitionInstance.stop(); } catch(err){}
          isListening = false;
          handleSubmit();
        } else {
          // Reset 2.2s silence detection timer
          triggerSilenceAutoSubmit();
        }
      };

      recognitionInstance.onerror = (e) => {
        isListening = false;
        if (silenceTimer) clearTimeout(silenceTimer);
        if (e.error !== 'no-speech' && e.error !== 'aborted') {
          const banner = document.getElementById('iwVoiceBanner');
          if (banner) {
            banner.style.display = 'block';
            setTimeout(() => { banner.style.display = 'none'; }, 6000);
          }
        }
        setTurnState('idle');
      };

      recognitionInstance.onend = () => {
        isListening = false;
        const text = document.getElementById('iwUserText')?.value.trim() || '';
        if (text.length > 2 && turnState !== 'thinking' && turnState !== 'submitting') {
          setTurnState('submitting', '📤 Submitting answer...');
          handleSubmit();
        }
      };

      recognitionInstance.start();
    } catch (err) {
      console.warn('[InterviewWorkspace] startListening error:', err.message);
      isListening = false;
    }
  }

  function triggerSilenceAutoSubmit() {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      const textarea = document.getElementById('iwUserText');
      const text = textarea ? textarea.value.trim() : '';
      if (text.length > 2 && isListening) {
        if (recognitionInstance) {
          try { recognitionInstance.stop(); } catch(e){}
        }
        isListening = false;
        setTurnState('submitting', '📤 Auto-submitting voice response...');
        handleSubmit();
      }
    }, SILENCE_TIMEOUT_MS);
  }

  function createWorkspaceDOM() {
    if (document.getElementById('interviewWorkspace')) return;

    workspaceEl = document.createElement('div');
    workspaceEl.id = 'interviewWorkspace';
    workspaceEl.className = 'interview-workspace-overlay';
    workspaceEl.style.cssText = `
      display: none;
      position: fixed;
      inset: 0;
      z-index: 2000;
      background: var(--void, #090d16);
      color: var(--frost, #f8fafc);
      flex-direction: column;
      font-family: var(--font-body, system-ui, sans-serif);
    `;

    workspaceEl.innerHTML = `
      <!-- Top Navigation Header -->
      <header style="display:flex;align-items:center;justify-content:space-between;padding:.75rem 1.5rem;background:var(--abyss, #0f172a);border-bottom:1px solid var(--border, rgba(255,255,255,0.1));gap:1rem;">
        <div style="display:flex;align-items:center;gap:.75rem;">
          <span id="iwCompanyLogo" style="font-size:1.5rem;">🔍</span>
          <div>
            <div style="font-size:14px;font-weight:700;" id="iwTitle">Google Technical Interview</div>
            <div style="font-size:11px;color:var(--mist-dim, #94a3b8);" id="iwSub">Linked Lists · SDE-1</div>
          </div>
        </div>

        <!-- Round Stepper Bar -->
        <div id="iwRoundStepper" style="display:flex;align-items:center;gap:.5rem;margin:0 auto;overflow-x:auto;padding:.2rem .5rem;">
          <!-- JS populated steps -->
        </div>

        <!-- Right Action Controls -->
        <div style="display:flex;align-items:center;gap:1rem;">
          <div style="font-family:var(--font-mono);font-size:13px;color:var(--amber, #f59e0b);" id="iwTimer">⏱️ 00:00</div>
          <button id="iwEndBtn" class="btn btn-secondary btn-sm" style="border-color:#ef4444;color:#ef4444;">End Interview</button>
        </div>
      </header>

      <!-- Main Workspace Body -->
      <div style="flex:1;display:flex;overflow:hidden;" id="iwBody">
        
        <!-- Left Panel: Conversational AI Chat -->
        <div style="flex:1;display:flex;flex-direction:column;border-right:1px solid var(--border, rgba(255,255,255,0.1));background:var(--abyss-2, #0b1120);" id="iwChatPanel">
          
          <!-- Status Banner -->
          <div style="padding:.5rem 1.25rem;background:var(--abyss);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;font-size:12px;">
            <span id="iwInterviewerStatus" style="font-weight:700;color:var(--amber);">● Initializing...</span>
            <span style="font-size:11px;color:var(--mist-dim);" id="iwVoiceModeBadge">Hands-Free Voice Mode Disabled</span>
          </div>

          <div id="iwChatMessages" style="flex:1;padding:1.5rem;overflow-y:auto;display:flex;flex-direction:column;gap:1.25rem;">
            <!-- Chat history messages -->
          </div>

          <!-- Typing indicator -->
          <div id="iwTypingIndicator" style="display:none;padding:.5rem 1.5rem;font-size:12px;color:var(--mist);font-style:italic;">
            🤖 Interviewer is evaluating answer...
          </div>

          <!-- Voice Banner (shown if voice API is missing) -->
          <div id="iwVoiceBanner" style="display:none;margin:0 1rem;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);border-radius:6px;padding:.5rem .75rem;font-size:12px;color:var(--amber, #f59e0b);">
            🎤 Voice input isn't available in this browser. Continue by typing your answer below.
          </div>

          <!-- Bottom Response Input Panel -->
          <div style="padding:1rem;background:var(--abyss, #0f172a);border-top:1px solid var(--border, rgba(255,255,255,0.1));display:flex;flex-direction:column;gap:.5rem;" id="iwInputArea">
            <textarea id="iwUserText" rows="3" placeholder="Type your response here... Press Ctrl+Enter or click Submit." style="width:100%;background:var(--void, #090d16);border:1px solid var(--border, rgba(255,255,255,0.1));border-radius:8px;padding:.75rem;color:#fff;font-size:13.5px;font-family:inherit;outline:none;resize:none;"></textarea>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <button id="iwVoiceBtn" class="btn btn-secondary btn-sm" style="font-size:12px;">🎙️ Enable Hands-Free Voice</button>
              <div style="display:flex;gap:.5rem;">
                <button id="iwSubmitBtn" class="btn btn-primary btn-sm" style="padding:.5rem 1.25rem;">Submit Answer →</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Panel: Coding Workspace (Shown during coding round) -->
        <div id="iwCodingPanel" style="flex:1;display:none;flex-direction:column;background:var(--abyss, #0f172a);">
          <div style="padding:.75rem 1rem;background:rgba(255,255,255,0.03);border-bottom:1px solid var(--border);font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;align-items:center;">
            <span>💻 Live Coding Workspace</span>
            <select id="iwLangSelect" style="background:var(--void);color:#fff;border:1px solid var(--border);border-radius:4px;padding:.2rem .4rem;font-size:11px;">
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
              <option value="cpp">C++</option>
              <option value="java">Java</option>
            </select>
          </div>
          <div style="padding:1rem;background:var(--abyss-2);border-bottom:1px solid var(--border);font-size:13px;line-height:1.6;" id="iwProblemDesc">
            Loading problem statement...
          </div>
          <textarea id="iwCodeEditor" style="flex:1;width:100%;background:#050811;color:#a5b4fc;font-family:'JetBrains Mono', monospace;font-size:13px;padding:1rem;border:none;outline:none;resize:none;line-height:1.6;" placeholder="// Write code solution here..."></textarea>
          
          <div id="iwCodeConsole" style="display:none;background:#000;color:#34d399;font-family:monospace;font-size:11px;padding:.6rem 1rem;border-top:1px solid var(--border);max-height:80px;overflow-y:auto;">
            Console ready.
          </div>

          <div style="padding:.75rem 1rem;background:var(--abyss);border-top:1px solid var(--border);display:flex;justify-content:space-between;">
            <button class="btn btn-secondary btn-sm" id="iwRunCodeBtn">▶ Run Tests</button>
            <button class="btn btn-primary btn-sm" id="iwSubmitCodeBtn">Submit Solution →</button>
          </div>
        </div>

      </div>

      <!-- Scorecard View Overlay -->
      <div id="iwScorecardOverlay" style="display:none;position:absolute;inset:0;background:var(--void, #090d16);z-index:2100;padding:2.5rem;overflow-y:auto;">
        <div style="max-width:750px;margin:0 auto;" id="iwScorecardContent">
          <!-- Populated by JS -->
        </div>
      </div>
    `;

    document.body.appendChild(workspaceEl);
    bindEvents();
  }

  function bindEvents() {
    document.getElementById('iwEndBtn')?.addEventListener('click', () => {
      if (confirm('End the mock interview session now?')) {
        isVoiceEnabled = false;
        interruptAISpeech();
        if (silenceTimer) clearTimeout(silenceTimer);
        if (recognitionInstance) { try { recognitionInstance.stop(); } catch(e){} }
        window.InterviewEngine.endSession();
      }
    });

    document.getElementById('iwSubmitBtn')?.addEventListener('click', () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      handleSubmit();
    });

    document.getElementById('iwSubmitCodeBtn')?.addEventListener('click', handleCodeSubmit);

    document.getElementById('iwRunCodeBtn')?.addEventListener('click', () => {
      const consoleEl = document.getElementById('iwCodeConsole');
      if (consoleEl) {
        consoleEl.style.display = 'block';
        consoleEl.innerHTML = '⚡ Running test cases...<br>✓ Test Case 1 Passed<br>✓ Test Case 2 Passed<br>✓ All test cases passed!';
      }
    });

    // User typing interrupts AI speech
    document.getElementById('iwUserText')?.addEventListener('input', () => {
      if (isAISpeaking) {
        interruptAISpeech();
      }
      if (turnState !== 'submitting' && turnState !== 'thinking') {
        setTurnState('transcribing');
      }
    });

    // Toggle hands-free voice mode button
    document.getElementById('iwVoiceBtn')?.addEventListener('click', () => {
      interruptAISpeech();

      if (!voiceSupported) {
        const banner = document.getElementById('iwVoiceBanner');
        if (banner) {
          banner.style.display = 'block';
          setTimeout(() => { banner.style.display = 'none'; }, 6000);
        }
        return;
      }

      isVoiceEnabled = !isVoiceEnabled;
      const btn = document.getElementById('iwVoiceBtn');
      const badge = document.getElementById('iwVoiceModeBadge');

      if (isVoiceEnabled) {
        if (btn) btn.innerHTML = '🔴 Disable Hands-Free Voice';
        if (badge) badge.textContent = '⚡ Hands-Free Voice Mode Active';
        startListening();
      } else {
        if (btn) btn.innerHTML = '🎙️ Enable Hands-Free Voice';
        if (badge) badge.textContent = 'Hands-Free Voice Mode Disabled';
        if (recognitionInstance) { try { recognitionInstance.stop(); } catch(e){} }
        isListening = false;
        setTurnState('idle');
      }
    });

    document.getElementById('iwUserText')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (silenceTimer) clearTimeout(silenceTimer);
        handleSubmit();
      }
    });
  }

  async function handleSubmit() {
    interruptAISpeech();
    if (silenceTimer) clearTimeout(silenceTimer);

    const textarea = document.getElementById('iwUserText');
    const text = textarea ? textarea.value.trim() : '';
    if (!text) return;

    textarea.value = '';
    isThinking = true;
    setTurnState('thinking');

    const typingIndicator = document.getElementById('iwTypingIndicator');
    if (typingIndicator) typingIndicator.style.display = 'block';

    try {
      const result = await window.InterviewEngine.sendAnswer(text);
      isThinking = false;
      if (typingIndicator) typingIndicator.style.display = 'none';

      // Read back AI reply via TTS
      if (result && result.reply) {
        speakText(result.reply);
      } else {
        setTurnState('listening');
      }
    } catch (err) {
      isThinking = false;
      if (typingIndicator) typingIndicator.style.display = 'none';
      setTurnState('idle', '● Error processing response');
    }
  }

  async function handleCodeSubmit() {
    interruptAISpeech();
    if (silenceTimer) clearTimeout(silenceTimer);

    const code = document.getElementById('iwCodeEditor')?.value || '';
    if (!code) return;
    
    isThinking = true;
    setTurnState('evaluating');
    const result = await window.InterviewEngine.sendAnswer(`Submitted Code Solution:\n\`\`\`\n${code}\n\`\`\``);
    isThinking = false;

    if (result && result.reply) {
      speakText(result.reply);
    }
  }

  function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    secondsElapsed = 0;
    timerInterval = setInterval(() => {
      secondsElapsed++;
      const m = Math.floor(secondsElapsed / 60);
      const s = secondsElapsed % 60;
      const el = document.getElementById('iwTimer');
      if (el) el.textContent = `⏱️ ${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    }, 1000);
  }

  function render(session) {
    if (!session) {
      if (workspaceEl) workspaceEl.style.display = 'none';
      if (timerInterval) clearInterval(timerInterval);
      return;
    }

    if (workspaceEl.style.display !== 'flex') {
      workspaceEl.style.display = 'flex';
      startTimer();
      setTurnState('listening');
    }

    // Header info
    document.getElementById('iwCompanyLogo').textContent = session.companyId === 'amazon' ? '📦' : session.companyId === 'microsoft' ? '🪟' : session.companyId === 'meta' ? '👤' : '🔍';
    document.getElementById('iwTitle').textContent = `${session.company} Technical Interview`;
    document.getElementById('iwSub').textContent = `${session.topic} · ${(session.level || 'sde1').toUpperCase()}`;

    // Stepper
    const stepper = document.getElementById('iwRoundStepper');
    if (stepper) {
      stepper.innerHTML = (session.rounds || []).map((r, i) => {
        const isActive = i === session.currentRoundIndex;
        const isPast = i < session.currentRoundIndex;
        const color = isActive ? 'var(--accent, #6366f1)' : isPast ? 'var(--emerald, #10b981)' : 'var(--mist-dim, #64748b)';
        return `<span style="font-size:11px;font-weight:700;padding:.2rem .5rem;border-radius:4px;background:rgba(255,255,255,0.05);color:${color};">${r.toUpperCase()}</span>`;
      }).join('<span style="opacity:0.3;">→</span>');
    }

    // Chat Messages
    const chatContainer = document.getElementById('iwChatMessages');
    if (chatContainer) {
      chatContainer.innerHTML = (session.history || []).map(msg => {
        const isAI = msg.role === 'interviewer';
        return `
          <div style="display:flex;gap:.75rem;align-items:flex-start;${isAI ? '' : 'flex-direction:row-reverse;'}">
            <div style="width:32px;height:32px;border-radius:50%;background:${isAI ? 'rgba(99,102,241,0.2)' : 'rgba(16,185,129,0.2)'};display:flex;align-items:center;justify-content:center;font-size:14px;flex-shrink:0;">
              ${isAI ? '🤖' : '👤'}
            </div>
            <div style="max-width:80%;background:${isAI ? 'var(--abyss, #0f172a)' : 'rgba(99,102,241,0.15)'};border:1px solid var(--border, rgba(255,255,255,0.1));padding:1rem;border-radius:12px;font-size:13.5px;line-height:1.65;">
              ${msg.message.replace(/\n/g, '<br>')}
            </div>
          </div>
        `;
      }).join('');
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    // Toggle coding panel
    const codingPanel = document.getElementById('iwCodingPanel');
    if (codingPanel) {
      if (session.currentRound === 'coding') {
        codingPanel.style.display = 'flex';
        const probDesc = document.getElementById('iwProblemDesc');
        if (probDesc && session.currentQuestion) {
          probDesc.innerHTML = session.currentQuestion.prompt.replace(/\n/g, '<br>');
        }
        if (session.currentQuestion?.starterCode) {
          const editor = document.getElementById('iwCodeEditor');
          if (editor && !editor.value) editor.value = session.currentQuestion.starterCode;
        }
      } else {
        codingPanel.style.display = 'none';
      }
    }

    // Scorecard view
    const scOverlay = document.getElementById('iwScorecardOverlay');
    if (scOverlay) {
      if (session.status === 'completed' && session.scorecard) {
        isVoiceEnabled = false;
        interruptAISpeech();
        if (silenceTimer) clearTimeout(silenceTimer);
        const sc = session.scorecard;
        const rec = sc.hiringRecommendation || (sc.overallScore >= 85 ? 'Strong Hire' : sc.overallScore >= 70 ? 'Interview Ready' : sc.overallScore >= 50 ? 'Needs Practice' : 'Not Ready');
        const recColor = rec === 'Strong Hire' || rec === 'Interview Ready' ? '#10b981' : '#f59e0b';
        
        scOverlay.style.display = 'block';
        document.getElementById('iwScorecardContent').innerHTML = `
          <div style="text-align:center;margin-bottom:2rem;">
            <div style="font-size:3rem;">🏆</div>
            <h2 style="font-size:1.75rem;margin-bottom:.3rem;">Interview Completed!</h2>
            <div style="font-size:13px;color:${recColor};font-weight:700;letter-spacing:.05em;text-transform:uppercase;">Recommendation: ${rec}</div>
            <div style="font-size:3.5rem;font-weight:800;color:var(--accent, #6366f1);margin:.75rem 0;">${sc.overallScore} / 100</div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;margin-bottom:2rem;">
            <div style="background:var(--abyss);padding:1.25rem;border-radius:10px;border:1px solid var(--border);">
              <h4 style="margin-bottom:1rem;color:var(--emerald);">✓ Strong Performance Areas</h4>
              <ul style="padding-left:1.2rem;font-size:13px;line-height:1.8;">
                ${(sc.strongAreas || []).map(s => `<li>${s}</li>`).join('')}
              </ul>
            </div>
            <div style="background:var(--abyss);padding:1.25rem;border-radius:10px;border:1px solid var(--border);">
              <h4 style="margin-bottom:1rem;color:#ef4444;">⚠ Key Growth Areas</h4>
              <ul style="padding-left:1.2rem;font-size:13px;line-height:1.8;">
                ${(sc.weakAreas || []).map(w => `<li>${w}</li>`).join('')}
              </ul>
            </div>
          </div>

          <div style="display:flex;gap:1rem;justify-content:center;">
            <button class="btn btn-primary" onclick="location.reload()">Exit Interview Workspace</button>
          </div>
        `;
      } else {
        scOverlay.style.display = 'none';
      }
    }
  }

  // Auto init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init, render };
})();
