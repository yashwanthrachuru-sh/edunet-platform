// ============================================================
// backend/services/interview/VisperInterviewEngine.js
// Visper Architecture Baseline Alignment: Interview Evolution
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');
const lessonContextBuilder = require('../lessonContextBuilder');
const VisperMemoryManager = require('./VisperMemoryManager');
const VisperConceptGraph = require('./VisperConceptGraph');
const AnswerAnalyzer = require('./AnswerAnalyzer');
const VisperReasoningEngine = require('./VisperReasoningEngine');
const VisperPromptRouter = require('./VisperPromptRouter');
const VisperInterviewOrchestrator = require('./VisperInterviewOrchestrator');
const ScoreEngine = require('./ScoreEngine');
const LMM = require('../lessonMemoryManager');

const COMPANIES_DIR = path.join(__dirname, '../../curriculum/companies');
const companyProfiles = {};

function getCompanyProfile(companyId = 'google') {
  const cid = (companyId || 'google').toLowerCase();
  if (companyProfiles[cid]) return companyProfiles[cid];

  const filePath = path.join(COMPANIES_DIR, `${cid}.json`);
  if (fs.existsSync(filePath)) {
    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      companyProfiles[cid] = data;
      return data;
    } catch (e) {
      console.warn(`[VisperInterviewEngine] Failed to parse company profile ${cid}:`, e.message);
    }
  }

  return {
    id: 'google',
    name: 'Google',
    interviewerPersona: { name: 'Alex', tone: 'analytical, encouraging, precise' },
    rounds: ['intro', 'conceptual', 'coding', 'debugging', 'optimization', 'behavioral', 'scorecard']
  };
}

/**
 * Create a new stateful Visper AI interview session.
 */
async function createSession({ userId, lessonId, topic, companyId = 'google', level = 'sde1' }) {
  console.log('[VISPER INTERVIEW ENGINE] Ingesting context and building execution graph for topic:', topic);
  const company = getCompanyProfile(companyId);
  const lessonCtx = lessonId
    ? await lessonContextBuilder.buildLessonContext(parseInt(lessonId, 10))
    : await lessonContextBuilder.buildContextByTopic(topic || 'Linked List');

  const topicName = lessonCtx.lesson || topic || 'Technical Concepts';
  const rounds = company.rounds || ['intro', 'conceptual', 'coding', 'debugging', 'optimization', 'behavioral', 'scorecard'];

  const knowledgeGraph = VisperConceptGraph.getTopicGraph(topicName);
  const memory = VisperMemoryManager.createVisperMemory({
    userId,
    lessonId: lessonCtx.lessonId || (lessonId ? parseInt(lessonId, 10) : null),
    topic: topicName,
    companyId: company.id,
    level,
    rounds,
    knowledgeGraph
  });

  memory.lessonCtx = lessonCtx;

  const targetNodeId = Object.keys(memory.nodeStates)[0] || 'core_concept';
  const targetNodeState = memory.nodeStates[targetNodeId];

  const reasoningAction = {
    action: 'INTRODUCE',
    reason: `Visper Context Ingestion: Initial conceptual greeting for ${topicName}`,
    bloomsLevel: 'Remember',
    targetNodeId,
    targetConcept: targetNodeState.label
  };

  const selectedQuestion = await VisperPromptRouter.routePromptAndGenerateQuestion({
    memory,
    reasoningAction,
    lessonCtx,
    companyProfile: company
  });

  memory.currentRoundIndex = 1;
  memory.currentRound = rounds[1] || 'conceptual';

  const introMsg = selectedQuestion.interviewerReply || `Welcome to your ${company.name} technical interview on ${topicName}!\n\nCan you explain the core principles of ${topicName}?`;

  VisperMemoryManager.updateVisperMemory(memory, {
    interviewerReply: introMsg
  });

  memory.questionsAsked.push({ prompt: introMsg, round: memory.currentRound, targetNodeId });
  memory.currentQuestion = { type: memory.currentRound, prompt: introMsg, targetNodeId };

  if (userId && memory.lessonId) {
    await LMM.recordInteraction(userId, memory.lessonId, 'interview_q', {
      sessionId: memory.sessionId,
      company: company.name,
      level,
      event: 'start'
    });
  }

  console.log('[VISPER INTERVIEW ENGINE] Visper Execution Graph successfully initialized. Session ID:', memory.id);
  return memory;
}

/**
 * Process candidate answer through Visper reasoning loop.
 */
async function processUserAnswer(memory, userMessage) {
  console.log('[VISPER INTERVIEW ENGINE] Running Visper reasoning loop for topic:', memory.topic, '| Stage:', memory.currentRound);
  const { lessonCtx, topic, companyId, level } = memory;
  const company = getCompanyProfile(companyId);

  // 1. Determine target node in Visper Semantic Memory
  const targetNodeId = memory.currentQuestion?.targetNodeId || Object.keys(memory.nodeStates)[0];
  const targetNodeState = memory.nodeStates[targetNodeId];

  // 2. LLM Answer Evaluation
  const analysisResult = await AnswerAnalyzer.analyzeAnswer({
    userMessage,
    currentQuestion: memory.currentQuestion,
    topic,
    companyId,
    level,
    lessonCtx
  });

  // 3. Update Visper Memory Window (Episodic, Semantic, Audit Chain)
  VisperMemoryManager.updateVisperMemory(memory, {
    userMessage,
    analysis: analysisResult,
    targetNodeId
  });

  // 4. Determine Stage Transition via Visper Orchestrator
  const nextStage = VisperInterviewOrchestrator.determineStageTransition(memory);
  if (nextStage !== memory.currentRound) {
    memory.currentRound = nextStage;
    memory.currentRoundIndex = memory.rounds.indexOf(nextStage);
  }

  // 5. Visper Reasoning Loop: Action Dispatcher
  const reasoningAction = VisperReasoningEngine.dispatchReasoningAction({
    memory,
    targetNodeState: memory.nodeStates[targetNodeId] || targetNodeState,
    analysis: analysisResult
  });

  // 6. Visper Prompt Router & Candidate Scoring
  const selectedQuestion = await VisperPromptRouter.routePromptAndGenerateQuestion({
    memory,
    reasoningAction,
    lessonCtx,
    companyProfile: company
  });

  // Handle Scorecard Stage
  if (memory.currentRound === 'scorecard') {
    memory.status = 'completed';
    memory.scorecard = ScoreEngine.computeScorecard(memory);
    selectedQuestion.interviewerReply = `### Interview Completed!\n\nOverall Score: **${memory.scorecard.overallScore}/100**\nRecommendation: **${memory.scorecard.hiringRecommendation}**\n\n${memory.scorecard.summary}`;
  }

  // Record turn in Visper Memory
  VisperMemoryManager.updateVisperMemory(memory, {
    interviewerReply: selectedQuestion.interviewerReply
  });

  memory.questionsAsked.push({ prompt: selectedQuestion.interviewerReply, round: memory.currentRound, targetNodeId: reasoningAction.targetNodeId });
  memory.currentQuestion = { type: memory.currentRound, prompt: selectedQuestion.interviewerReply, targetNodeId: reasoningAction.targetNodeId };

  return {
    session: memory,
    reply: selectedQuestion.interviewerReply,
    evaluation: analysisResult,
    isCompleted: memory.status === 'completed',
    scorecard: memory.scorecard || null
  };
}

module.exports = {
  getCompanyProfile,
  createSession,
  processUserAnswer
};
