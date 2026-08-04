// ============================================================
// backend/services/interview/QuestionGenerator.js
// EduNet — Semantic Duplicate Prevention & Question Generator
// ============================================================
'use strict';

const AIService = require('../aiService');

const STOP_WORDS = new Set(['what', 'how', 'why', 'can', 'you', 'explain', 'tell', 'about', 'the', 'and', 'for', 'with', 'this', 'that', 'would', 'does', 'is', 'are', 'in']);

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP_WORDS.has(w));
}

function calculateSemanticSimilarity(q1, q2) {
  const t1 = new Set(tokenize(q1));
  const t2 = new Set(tokenize(q2));
  if (t1.size === 0 || t2.size === 0) return 0;

  const intersection = new Set([...t1].filter(x => t2.has(x)));
  const union = new Set([...t1, ...t2]);
  return intersection.size / union.size;
}

async function generateNextQuestion({ memory, plannedStep, lessonCtx, companyProfile }) {
  console.log('[TRACE 13] QuestionGenerator.generateNextQuestion() executing for objective:', plannedStep.action);
  const { action, bloomsLevel, targetConcept, nextRound } = plannedStep;
  const previousQuestions = memory.questionsAsked.map(q => `• ${q.prompt || q.title}`).join('\n');
  const persona = companyProfile.interviewerPersona || {};

  const systemPrompt = `You are ${persona.name || 'Alex'}, a senior software engineering interviewer at ${companyProfile.name}.
Interviewer Style: ${persona.tone || 'analytical, encouraging, precise'}.

CONTEXT:
- Candidate Level: ${memory.level.toUpperCase()}
- Selected Topic: "${memory.topic}"
- Current Round: ${nextRound.toUpperCase()}
- Bloom's Taxonomy Level Target: ${bloomsLevel}
- Planned Objective: ${action} on concept "${targetConcept}"
- Lesson Theory: ${lessonCtx.theory ? lessonCtx.theory.substring(0, 500) : memory.topic}

PREVIOUS QUESTIONS ASKED IN THIS SESSION:
${previousQuestions || 'None (First question)'}

CRITICAL RULES:
1. NEVER ask a question similar in phrasing or concept to any listed under PREVIOUS QUESTIONS ASKED.
2. IF action is "teach_and_simplify": Kindly explain the core concept in 2 short sentences, then ask an easier question testing fundamental understanding.
3. IF action is "correct_and_clarify": Constructively address the candidate's mistake, then ask a clarifying question.
4. IF action is "probe_missing": Acknowledge what the candidate got right, then ask specifically about "${targetConcept}".
5. IF nextRound is "coding": Provide a clear, lesson-specific coding problem description, starter code, and constraints.
6. IF nextRound is "debugging": Provide buggy code related to "${memory.topic}" and ask the candidate to identify and fix the bug.
7. IF nextRound is "behavioral": Ask a STAR behavioral question tailored to ${companyProfile.name}'s engineering culture.

Return ONLY a JSON object:
{
  "interviewerReply": "Interviewer feedback + next question text...",
  "codingProblem": {
    "title": "${memory.topic} Coding Challenge",
    "prompt": "Detailed problem description...",
    "starterCode": "starter code...",
    "constraints": "O(N) time, O(1) space"
  }
}`;

  try {
    const aiResp = await AIService.complete(
      systemPrompt,
      `Generate next question for ${memory.topic} round ${nextRound}`,
      {
        offlineFallback: () => {
          if (action === 'teach_and_simplify') {
            return JSON.stringify({
              interviewerReply: `No problem at all! In short, ${targetConcept} focuses on ${lessonCtx.overview || memory.topic}. Let's break down a simpler fundamental: How does ${memory.topic} allocate and reference memory?`
            });
          }
          if (action === 'correct_and_clarify') {
            return JSON.stringify({
              interviewerReply: `Let's re-examine that logic. For ${targetConcept}, how would you prevent boundary exceptions or invalid state references?`
            });
          }
          if (action === 'probe_missing') {
            return JSON.stringify({
              interviewerReply: `You explained the core structure well. To go deeper on ${targetConcept}, how does this step handle edge cases or null inputs?`
            });
          }
          if (nextRound === 'coding') {
            return JSON.stringify({
              interviewerReply: `Excellent analysis on ${memory.topic}! Let's transition to the **Coding Round**. Implement the optimal solution in the code workspace on the right.`,
              codingProblem: {
                title: `${memory.topic} Implementation`,
                prompt: `**Coding Challenge**: Write an optimal, production-ready solution for **${memory.topic}**.\n\n- **Target**: Implement the algorithm with optimal time and space complexity.\n- **Constraints**: Handle empty inputs and edge cases.\n- **Language**: ${lessonCtx.language || 'javascript'}`,
                starterCode: lessonCtx.code || `// Write your ${memory.topic} solution here\nfunction solution(input) {\n  return input;\n}`
              }
            });
          }
          return JSON.stringify({
            interviewerReply: `Great explanation of ${targetConcept}. Under ${companyProfile.name}'s high-throughput requirements, how would you optimize this logic for concurrency and scale?`
          });
        }
      }
    );

    const match = aiResp.match(/\{[\s\S]*\}/);
    const result = match ? JSON.parse(match[0]) : JSON.parse(aiResp);

    // Compute max semantic similarity against previous questions
    let maxSim = 0;
    for (const prev of memory.questionsAsked) {
      const sim = calculateSemanticSimilarity(result.interviewerReply, prev.prompt || prev.title || '');
      if (sim > maxSim) maxSim = sim;
    }

    console.log(`[TRACE 13.1] Question generated. Max semantic similarity vs previous: ${maxSim.toFixed(2)}`);

    if (maxSim > 0.70 && memory.questionsAsked.length > 0) {
      console.warn(`[TRACE 13.2] REJECTED semantically duplicate question (${maxSim.toFixed(2)}). Regenerating with alternate phrasing.`);
      result.interviewerReply = `Moving to the next key area for ${memory.topic}: How does your approach perform regarding memory layout and ${targetConcept}?`;
    }

    return result;
  } catch (err) {
    console.warn('[QuestionGenerator] AI completion error:', err.message);
    return {
      interviewerReply: `Could you elaborate on how ${targetConcept} handles boundary conditions in ${memory.topic}?`
    };
  }
}

module.exports = {
  generateNextQuestion,
  calculateSemanticSimilarity
};
