// ============================================================
// backend/services/interview/InterviewEngineV3.js
// EduNet — FAANG AI Interview Engine (Version 3.0)
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');
const lessonContextBuilder = require('../lessonContextBuilder');
const EvidenceMemoryManager = require('./EvidenceMemoryManager');
const KnowledgeGapDetector = require('./KnowledgeGapDetector');
const AnswerAnalyzer = require('./AnswerAnalyzer');
const ReasoningEngine = require('./ReasoningEngine');
const CandidateQuestionPool = require('./CandidateQuestionPool');
const InterviewOrchestrator = require('./InterviewOrchestrator');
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
      console.warn(`[InterviewEngineV3] Failed to parse company profile ${cid}:`, e.message);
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
 * Create a stateful AI mock interview session (V3 Engine).
 */
async function createSession({ userId, lessonId, topic, companyId = 'google', level = 'sde1' }) {
  console.log('[ENGINE V3] Initializing new FAANG AI Interview session for topic:', topic);
  const company = getCompanyProfile(companyId);
  const lessonCtx = lessonId
    ? await lessonContextBuilder.buildLessonContext(parseInt(lessonId, 10))
    : await lessonContextBuilder.buildContextByTopic(topic || 'Linked List');

  const topicName = lessonCtx.lesson || topic || 'Technical Concepts';
  const rounds = company.rounds || ['intro', 'conceptual', 'coding', 'debugging', 'optimization', 'behavioral', 'scorecard'];

  const knowledgeGraph = KnowledgeGapDetector.getTopicGraph(topicName);
  const memory = EvidenceMemoryManager.createEvidenceMemory({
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
    reason: `Initial conceptual greeting for ${topicName}`,
    bloomsLevel: 'Remember',
    targetNodeId,
    targetConcept: targetNodeState.label
  };

  const selectedQuestion = await CandidateQuestionPool.selectBestQuestionFromPool({
    memory,
    reasoningAction,
    lessonCtx,
    companyProfile: company
  });

  memory.currentRoundIndex = 1;
  memory.currentRound = rounds[1] || 'conceptual';

  const introMsg = selectedQuestion.interviewerReply || `Welcome to your ${company.name} technical interview on ${topicName}!\n\nCan you explain the core principles of ${topicName}?`;

  EvidenceMemoryManager.updateEvidenceMemory(memory, {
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

  console.log('[ENGINE V3] Session successfully initialized. ID:', memory.id);
  return memory;
}

/**
 * Process candidate response using state machine & evidence chain.
 */
async function processUserAnswer(memory, userMessage) {
  console.log('[ENGINE V3] Processing candidate response for topic:', memory.topic, '| Round:', memory.currentRound);
  const { lessonCtx, topic, companyId, level } = memory;
  const company = getCompanyProfile(companyId);

  // 1. Determine target concept node
  const targetNodeId = memory.currentQuestion?.targetNodeId || Object.keys(memory.nodeStates)[0];
  const targetNodeState = memory.nodeStates[targetNodeId];

  // 2. Perform True LLM Answer Evaluation
  const analysisResult = await AnswerAnalyzer.analyzeAnswer({
    userMessage,
    currentQuestion: memory.currentQuestion,
    topic,
    companyId,
    level,
    lessonCtx
  });

  // 3. Update Evidence Memory & State Machine
  EvidenceMemoryManager.updateEvidenceMemory(memory, {
    userMessage,
    analysis: analysisResult,
    targetNodeId
  });

  // 4. Check Phase Transition via Orchestrator
  const nextPhase = InterviewOrchestrator.determinePhaseTransition(memory);
  if (nextPhase !== memory.currentRound) {
    memory.currentRound = nextPhase;
    memory.currentRoundIndex = memory.rounds.indexOf(nextPhase);
  }

  // 5. Determine Next Action via Reasoning Engine
  const reasoningAction = ReasoningEngine.determineNextAction({
    memory,
    targetNodeState: memory.nodeStates[targetNodeId] || targetNodeState,
    analysis: analysisResult
  });

  // 6. Score Candidate Question Pool and Select Best Question
  const selectedQuestion = await CandidateQuestionPool.selectBestQuestionFromPool({
    memory,
    reasoningAction,
    lessonCtx,
    companyProfile: company
  });

  // Handle Scorecard Generation if completed
  if (memory.currentRound === 'final_evaluation' || memory.currentRound === 'scorecard') {
    memory.status = 'completed';
    memory.scorecard = ScoreEngine.computeScorecard(memory);
    selectedQuestion.interviewerReply = `### Interview Completed!\n\nOverall Score: **${memory.scorecard.overallScore}/100**\nRecommendation: **${memory.scorecard.hiringRecommendation}**\n\n${memory.scorecard.summary}`;
  }

  // Record turn in evidence memory
  EvidenceMemoryManager.updateEvidenceMemory(memory, {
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
