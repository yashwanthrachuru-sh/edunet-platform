// ============================================================
// backend/services/interview/InterviewEngineV2.js
// EduNet — Principal AI Interview Engine Orchestrator
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');
const lessonContextBuilder = require('../lessonContextBuilder');
const MemoryManager = require('./MemoryManager');
const KnowledgeGapDetector = require('./KnowledgeGapDetector');
const AnswerAnalyzer = require('./AnswerAnalyzer');
const ConversationPlanner = require('./ConversationPlanner');
const QuestionGenerator = require('./QuestionGenerator');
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
      console.warn(`[InterviewEngineV2] Failed to parse company profile ${cid}:`, e.message);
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
 * Create a new stateful AI mock interview session.
 */
async function createSession({ userId, lessonId, topic, companyId = 'google', level = 'sde1' }) {
  console.log('[TRACE 8] InterviewEngineV2.createSession() invoked for topic:', topic);
  const company = getCompanyProfile(companyId);
  const lessonCtx = lessonId
    ? await lessonContextBuilder.buildLessonContext(parseInt(lessonId, 10))
    : await lessonContextBuilder.buildContextByTopic(topic || 'Linked List');

  const topicName = lessonCtx.lesson || topic || 'Technical Concepts';
  const rounds = (company.levelAdjustments && company.levelAdjustments[level]?.roundsEnabled)
    || company.preferredRounds
    || company.rounds
    || ['intro', 'conceptual', 'coding', 'debugging', 'optimization', 'behavioral', 'scorecard'];

  const knowledgeGraph = KnowledgeGapDetector.getTopicGraph(topicName);
  const memory = MemoryManager.createMemory({
    userId,
    lessonId: lessonCtx.lessonId || (lessonId ? parseInt(lessonId, 10) : null),
    topic: topicName,
    companyId: company.id,
    level,
    rounds,
    knowledgeGraph
  });

  memory.lessonCtx = lessonCtx;

  // Generate initial greeting + question via QuestionGenerator
  const plannedStep = {
    action: 'start_interview',
    bloomsLevel: 'Remember',
    targetConcept: topicName,
    nextRound: rounds[1] || 'conceptual'
  };

  const generated = await QuestionGenerator.generateNextQuestion({
    memory,
    plannedStep,
    lessonCtx,
    companyProfile: company
  });

  memory.currentRoundIndex = 1;
  memory.currentRound = rounds[1] || 'conceptual';

  const introMsg = generated.interviewerReply || `Welcome to your ${company.name} technical interview on ${topicName}!\n\nCan you explain the core concepts of ${topicName}?`;

  MemoryManager.recordTurn(memory, {
    interviewerReply: introMsg,
    nextQuestion: { prompt: introMsg, round: memory.currentRound }
  });

  memory.currentQuestion = { type: memory.currentRound, prompt: introMsg };

  if (userId && memory.lessonId) {
    await LMM.recordInteraction(userId, memory.lessonId, 'interview_q', {
      sessionId: memory.sessionId,
      company: company.name,
      level,
      event: 'start'
    });
  }

  console.log('[TRACE 8.1] InterviewEngineV2.createSession() complete. ID:', memory.id);
  return memory;
}

/**
 * Process candidate response dynamically.
 */
async function processUserAnswer(memory, userMessage) {
  console.log('[TRACE 9] InterviewEngineV2.processUserAnswer() invoked:', { topic: memory.topic, round: memory.currentRound, userMessage: userMessage.substring(0, 40) });
  const { lessonCtx, topic, companyId, level } = memory;
  const company = getCompanyProfile(companyId);

  // 1. Analyze candidate answer
  const analysisResult = await AnswerAnalyzer.analyzeAnswer({
    userMessage,
    currentQuestion: memory.currentQuestion,
    topic,
    companyId,
    level,
    lessonCtx
  });

  // 2. Update Knowledge Graph state
  memory.knowledgeGraph = KnowledgeGapDetector.updateKnowledgeState(memory.knowledgeGraph, analysisResult);
  const focusNode = KnowledgeGapDetector.getNextFocusNode(memory.knowledgeGraph);

  // 3. Plan next conversation step via Bloom's Taxonomy & Round Stepper
  const plannedStep = ConversationPlanner.planNextStep({
    memory,
    analysisResult,
    focusNode,
    companyProfile: company
  });

  // Handle round transitions
  if (plannedStep.nextRound !== memory.currentRound) {
    memory.currentRound = plannedStep.nextRound;
    memory.currentRoundIndex = memory.rounds.indexOf(plannedStep.nextRound);
  }

  // 4. Generate unique next question (guaranteeing no repetition)
  const generated = await QuestionGenerator.generateNextQuestion({
    memory,
    plannedStep,
    lessonCtx,
    companyProfile: company
  });

  // Check if session completed
  if (memory.currentRound === 'scorecard' || memory.currentRoundIndex >= memory.rounds.length - 1) {
    memory.status = 'completed';
    memory.scorecard = ScoreEngine.computeScorecard(memory);
    generated.interviewerReply = `### Interview Completed!\n\nOverall Score: **${memory.scorecard.overallScore}/100**\nRecommendation: **${memory.scorecard.hiringRecommendation}**\n\n${memory.scorecard.summary}`;
  }

  // Record turn in memory
  MemoryManager.recordTurn(memory, {
    userMessage,
    analysis: analysisResult,
    interviewerReply: generated.interviewerReply,
    nextQuestion: { prompt: generated.interviewerReply, round: memory.currentRound }
  });

  if (memory.currentRound === 'coding' && generated.codingProblem) {
    memory.currentQuestion = {
      type: 'coding',
      title: generated.codingProblem.title,
      prompt: generated.codingProblem.prompt,
      starterCode: generated.codingProblem.starterCode
    };
  } else {
    memory.currentQuestion = {
      type: memory.currentRound,
      prompt: generated.interviewerReply
    };
  }

  return {
    session: memory,
    reply: generated.interviewerReply,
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
