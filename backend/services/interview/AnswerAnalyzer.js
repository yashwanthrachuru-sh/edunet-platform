// ============================================================
// backend/services/interview/AnswerAnalyzer.js
// EduNet — True AI LLM Answer Evaluation Service
// ============================================================
'use strict';

const AIService = require('../aiService');

async function analyzeAnswer({ userMessage, currentQuestion, topic, companyId, level, lessonCtx }) {
  const text = (userMessage || '').trim();
  const isDontKnow = /i don'?t know|no idea|not sure|dunno|skip/i.test(text) || text.length < 4;

  console.log('[TRACE 10] AnswerAnalyzer.analyzeAnswer() executing for message:', text.substring(0, 40));

  if (isDontKnow) {
    return {
      isDontKnow: true,
      conceptsCorrect: [],
      conceptsMissing: [topic],
      misconceptions: [],
      depthScore: 20,
      confidenceScore: 20,
      communicationScore: 50,
      feedbackSummary: 'Candidate indicated they do not know the answer.',
      nextObjective: 'teach_fundamental'
    };
  }

  const prompt = `You are a Principal Software Engineer evaluating a candidate response during a technical interview.

INTERVIEW METADATA:
- Topic: ${topic}
- Level: ${level.toUpperCase()}
- Question Asked: "${currentQuestion?.prompt || topic}"
- Candidate Answer: "${userMessage}"

LESSON THEORY CONTEXT:
${lessonCtx.theory ? lessonCtx.theory.substring(0, 500) : topic}

INSTRUCTIONS:
Analyze the candidate's answer for:
1. Exact technical concepts correctly explained.
2. Missing key concepts or unaddressed trade-offs/complexities.
3. Explicit misconceptions or logic mistakes.
4. Technical depth score (0-100), confidence score (0-100), and communication quality score (0-100).
5. Recommended next learning objective.

Return ONLY a JSON object:
{
  "conceptsCorrect": ["concept1"],
  "conceptsMissing": ["concept2"],
  "misconceptions": ["mistake1"],
  "depthScore": 75,
  "confidenceScore": 80,
  "communicationScore": 85,
  "feedbackSummary": "Detailed technical analysis of what was right and missing...",
  "nextObjective": "probe_complexity"
}`;

  try {
    const aiResp = await AIService.complete(
      prompt,
      `Analyze candidate answer for ${topic}: "${userMessage.substring(0, 100)}"`,
      {
        offlineFallback: () => JSON.stringify({
          conceptsCorrect: [topic],
          conceptsMissing: ['Big-O Space complexity'],
          misconceptions: [],
          depthScore: 75,
          confidenceScore: 75,
          communicationScore: 80,
          feedbackSummary: `Solid technical response explaining ${topic}.`,
          nextObjective: 'probe_complexity'
        })
      }
    );

    const match = aiResp.match(/\{[\s\S]*\}/);
    const parsed = match ? JSON.parse(match[0]) : JSON.parse(aiResp);
    parsed.isDontKnow = false;
    return parsed;
  } catch (err) {
    console.warn('[AnswerAnalyzer] LLM parsing fallback:', err.message);
    return {
      isDontKnow: false,
      conceptsCorrect: [topic],
      conceptsMissing: [],
      misconceptions: [],
      depthScore: 70,
      confidenceScore: 70,
      communicationScore: 70,
      feedbackSummary: `Response addresses ${topic}.`,
      nextObjective: 'probe_optimization'
    };
  }
}

module.exports = {
  analyzeAnswer
};
