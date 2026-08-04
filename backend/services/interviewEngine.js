// ============================================================
// backend/services/interviewEngine.js
// Visper Architecture Evolution Adapter
// ============================================================
'use strict';

const VisperInterviewEngine = require('./interview/VisperInterviewEngine');

module.exports = {
  getCompanyProfile: VisperInterviewEngine.getCompanyProfile,
  createSession: (params) => {
    console.log('[VISPER ADAPTER] Delegating createSession() to VisperInterviewEngine');
    return VisperInterviewEngine.createSession(params);
  },
  processUserAnswer: (session, message) => {
    console.log('[VISPER ADAPTER] Delegating processUserAnswer() to VisperInterviewEngine');
    return VisperInterviewEngine.processUserAnswer(session, message);
  },
  generateScorecard: (session) => session.scorecard || require('./interview/ScoreEngine').computeScorecard(session)
};
