// ============================================================
// backend/services/interview/VisperPromptRouter.js
// Visper Architecture Alignment: Prompt Router & Multi-Candidate Scorer
// ============================================================
'use strict';

const AIService = require('../aiService');
const { calculateSemanticSimilarity } = require('./QuestionGenerator');

function scoreVisperCandidate(candidateQuestion, { memory, reasoningAction, companyProfile }) {
  const text = candidateQuestion.interviewerReply || '';
  
  let maxSim = 0;
  for (const prev of memory.questionsAsked) {
    const sim = calculateSemanticSimilarity(text, prev.prompt || prev.title || '');
    if (sim > maxSim) maxSim = sim;
  }
  const semanticNoveltyScore = 1.0 - maxSim;
  const conceptMatches = text.toLowerCase().includes((reasoningAction.targetConcept || '').toLowerCase());
  const conceptContinuityScore = conceptMatches ? 1.0 : 0.6;
  const bloomsMatch = text.toLowerCase().includes(reasoningAction.bloomsLevel.toLowerCase());
  const learningValueScore = bloomsMatch ? 0.9 : 0.7;
  const companyName = companyProfile.name.toLowerCase();
  const companyStyleFit = text.toLowerCase().includes(companyName) || text.length > 50 ? 0.9 : 0.7;

  const totalScore = (semanticNoveltyScore * 0.4) + (conceptContinuityScore * 0.3) + (learningValueScore * 0.15) + (companyStyleFit * 0.15);

  return {
    candidate: candidateQuestion,
    totalScore,
    maxSim,
    semanticNoveltyScore
  };
}

async function routePromptAndGenerateQuestion({ memory, reasoningAction, lessonCtx, companyProfile }) {
  const previousQuestions = memory.questionsAsked.map(q => `• ${q.prompt || q.title}`).join('\n');
  const persona = companyProfile.interviewerPersona || {};

  const systemPrompt = `You are ${persona.name || 'Alex'}, a Senior Engineering Interviewer at ${companyProfile.name}.
Interviewer Tone: ${persona.tone || 'analytical, precise, supportive'}.

VISPER CONTEXT WINDOW:
- Candidate Level: ${memory.level.toUpperCase()}
- Topic: "${memory.topic}"
- Current Stage: ${memory.currentRound.toUpperCase()}
- Visper Action: ${reasoningAction.action}
- Target Concept: "${reasoningAction.targetConcept}"
- Action Reason: "${reasoningAction.reason}"

PREVIOUS QUESTIONS ASKED IN SESSION:
${previousQuestions || 'None'}

CRITICAL VISPER ROUTING INSTRUCTIONS:
1. Generate an interviewer question addressing "${reasoningAction.targetConcept}" with action "${reasoningAction.action}".
2. IF action is "TEACH": Explain the core principle in 2 short sentences, then ask an easier foundational question.
3. IF action is "CORRECT_AND_PROBE": Constructively address the mistake, then ask a clarifying question.
4. IF action is "VERIFY_CONCEPT": Ask a simple verification question testing basic understanding.
5. IF action is "APPLY_CONCEPT": Ask a practical application question using the concept.
6. IF action is "CHALLENGE_EDGE_CASE": Challenge the candidate with an edge case or boundary condition.

Return ONLY a JSON object:
{
  "interviewerReply": "Interviewer dialogue and question text...",
  "codingProblem": null
}`;

  try {
    const aiResp = await AIService.complete(
      systemPrompt,
      `Visper Prompt Router: Generate question for ${reasoningAction.targetConcept}`,
      {
        offlineFallback: () => {
          if (reasoningAction.action === 'TEACH') {
            return JSON.stringify({
              interviewerReply: `No problem at all! In short, ${reasoningAction.targetConcept} is essential for ${memory.topic}. Let's look at a foundational question: What is the primary purpose of this mechanism?`
            });
          }
          if (reasoningAction.action === 'CORRECT_AND_PROBE') {
            return JSON.stringify({
              interviewerReply: `Let's re-examine that logic. For ${reasoningAction.targetConcept}, how would you ensure boundary conditions are satisfied?`
            });
          }
          if (reasoningAction.action === 'VERIFY_CONCEPT') {
            return JSON.stringify({
              interviewerReply: `Now that we covered the core principle of ${reasoningAction.targetConcept}, can you explain a basic scenario where this applies?`
            });
          }
          if (reasoningAction.action === 'APPLY_CONCEPT') {
            return JSON.stringify({
              interviewerReply: `Good! Let me apply ${reasoningAction.targetConcept} to a practical problem: How does this behave when input size scales?`
            });
          }
          if (reasoningAction.action === 'CHALLENGE_EDGE_CASE') {
            return JSON.stringify({
              interviewerReply: `Let's challenge this solution: What edge case or null condition could break your implementation of ${reasoningAction.targetConcept}?`
            });
          }
          return JSON.stringify({
            interviewerReply: `How would you optimize ${reasoningAction.targetConcept} under ${companyProfile.name}'s production performance constraints?`
          });
        }
      }
    );

    const match = aiResp.match(/\{[\s\S]*\}/);
    const parsed = match ? JSON.parse(match[0]) : JSON.parse(aiResp);

    const scored = scoreVisperCandidate(parsed, { memory, reasoningAction, companyProfile });

    console.log(`[VISPER PROMPT ROUTER] Selected question candidate (Score: ${scored.totalScore.toFixed(2)}, Max Similarity: ${scored.maxSim.toFixed(2)})`);

    if (scored.maxSim > 0.70 && memory.questionsAsked.length > 0) {
      console.warn(`[VISPER PROMPT ROUTER] Semantic duplicate detected (${scored.maxSim.toFixed(2)}). Reframing question.`);
      parsed.interviewerReply = `Let's explore another angle of ${reasoningAction.targetConcept}: How does memory layout affect performance here?`;
    }

    return parsed;
  } catch (err) {
    console.warn('[VisperPromptRouter] Selection error:', err.message);
    return {
      interviewerReply: `Could you elaborate on how ${reasoningAction.targetConcept} is structured in ${memory.topic}?`
    };
  }
}

module.exports = {
  routePromptAndGenerateQuestion,
  scoreVisperCandidate
};
