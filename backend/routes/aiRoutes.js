// ============================================================
// backend/routes/aiRoutes.js
// EduNet — AI Mentor API Routes (Provider-Agnostic, Offline-First)
// ============================================================
'use strict';

const express      = require('express');
const router       = express.Router();
const aiController = require('../controllers/aiController');
const { verifyToken, optionalToken } = require('../middleware/authMiddleware');

// ── Core AI Mentor (handles all 25 AI modes, supports auth + guest) ──
router.post('/mentor',     optionalToken, aiController.aiMentor);
router.post('/flashcards', optionalToken, aiController.generateFlashcards);

// ── Chat history ────────────────────────────────────────────────
router.get('/history/:lessonId', verifyToken, aiController.getChatHistory);

// ── Lesson memory (Phase 4.1) ────────────────────────────────────
// GET  /api/ai/lesson-memory/:lessonId — fetch structured memory + analytics
// DELETE /api/ai/lesson-memory/:lessonId — reset memory on lesson switch
router.get('/lesson-memory/:lessonId',    verifyToken, aiController.getLessonMemory);
router.delete('/lesson-memory/:lessonId', verifyToken, aiController.deleteLessonMemory);

// ── User context (XP, rank, completed lessons, weak/strong topics)
router.get('/user-context', verifyToken, aiController.getUserContext);

module.exports = router;
