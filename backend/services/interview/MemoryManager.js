// ============================================================
// backend/services/interview/MemoryManager.js
// EduNet — Interview Memory & State Manager
// ============================================================
'use strict';

function createMemory({ userId, lessonId, topic, companyId, level, rounds, knowledgeGraph }) {
  const sid = 'iv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  return {
    id: sid,
    sessionId: sid,
    userId,
    lessonId,
    topic,
    companyId,
    level,
    rounds,
    currentRoundIndex: 0,
    currentRound: rounds[0] || 'intro',
    status: 'in_progress',
    history: [],
    questionsAsked: [],
    evaluations: [],
    knowledgeGraph: knowledgeGraph || [],
    performanceTrend: {
      depthScores: [],
      confidenceScores: [],
      communicationScores: []
    },
    strongConcepts: [],
    weakConcepts: [],
    startedAt: Date.now()
  };
}

function recordTurn(memory, { userMessage, analysis, interviewerReply, nextQuestion }) {
  if (userMessage) {
    memory.history.push({
      role: 'user',
      message: userMessage,
      timestamp: Date.now()
    });
  }

  if (analysis) {
    memory.evaluations.push(analysis);
    memory.performanceTrend.depthScores.push(analysis.depthScore || 70);
    memory.performanceTrend.confidenceScores.push(analysis.confidenceScore || 70);
    memory.performanceTrend.communicationScores.push(analysis.communicationScore || 70);

    if (analysis.conceptsCorrect?.length) {
      memory.strongConcepts = Array.from(new Set([...memory.strongConcepts, ...analysis.conceptsCorrect]));
    }
    if (analysis.misconceptions?.length || analysis.conceptsMissing?.length) {
      const weak = [...(analysis.misconceptions || []), ...(analysis.conceptsMissing || [])];
      memory.weakConcepts = Array.from(new Set([...memory.weakConcepts, ...weak]));
    }
  }

  if (interviewerReply) {
    memory.history.push({
      role: 'interviewer',
      message: interviewerReply,
      timestamp: Date.now(),
      round: memory.currentRound
    });
  }

  if (nextQuestion) {
    memory.questionsAsked.push(nextQuestion);
  }

  return memory;
}

module.exports = {
  createMemory,
  recordTurn
};
