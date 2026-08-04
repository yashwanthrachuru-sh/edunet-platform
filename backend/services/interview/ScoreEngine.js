// ============================================================
// backend/services/interview/ScoreEngine.js
// EduNet — Multi-Dimensional Score Engine
// ============================================================
'use strict';

function computeScorecard(memory) {
  const evals = memory.evaluations || [];
  
  const avgDepth = evals.length ? Math.round(evals.reduce((a, b) => a + (b.depthScore || 70), 0) / evals.length) : 75;
  const avgConf = evals.length ? Math.round(evals.reduce((a, b) => a + (b.confidenceScore || 70), 0) / evals.length) : 75;
  const avgComm = evals.length ? Math.round(evals.reduce((a, b) => a + (b.communicationScore || 70), 0) / evals.length) : 75;

  const overallScore = Math.round((avgDepth * 0.4) + (avgConf * 0.3) + (avgComm * 0.3));

  const hiringRecommendation = overallScore >= 85 ? 'Strong Hire'
    : overallScore >= 70 ? 'Interview Ready'
    : overallScore >= 50 ? 'Needs Practice'
    : 'Not Ready';

  return {
    sessionId: memory.sessionId,
    overallScore,
    hiringRecommendation,
    metrics: {
      technical: avgDepth,
      confidence: avgConf,
      communication: avgComm,
      problemSolving: Math.min(100, Math.round(avgDepth * 1.03)),
      coding: Math.min(100, Math.round(avgDepth * 0.97))
    },
    strongAreas: memory.strongConcepts.length > 0 ? memory.strongConcepts.slice(0, 4) : ['Core Logical Reasoning', memory.topic],
    weakAreas: memory.weakConcepts.length > 0 ? memory.weakConcepts.slice(0, 4) : ['Big-O Space Analysis', 'Boundary Edge Cases'],
    recommendations: [
      `Review core theory and memory models for ${memory.topic}`,
      'Practice code implementation under time constraints in Coding Lab',
      `Take another mock interview using the ${memory.companyId.toUpperCase()} interviewer persona`
    ],
    summary: `Candidate completed the ${memory.companyId.toUpperCase()} mock interview for ${memory.topic} with an overall evaluation score of ${overallScore}/100.`
  };
}

module.exports = {
  computeScorecard
};
