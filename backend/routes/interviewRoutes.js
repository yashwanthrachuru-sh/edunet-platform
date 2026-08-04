// ============================================================
// routes/interviewRoutes.js — Interview Prep API Routing
// Phase 4.3: Uses optionalToken to support auth + guest sessions
// ============================================================
'use strict';

const express = require('express');
const router  = express.Router();
const interviewController = require('../controllers/interviewController');
const { optionalToken }    = require('../middleware/authMiddleware');

// Public & Session Endpoints
router.get('/questions', interviewController.getQuestions);
router.post('/feedback', interviewController.getFeedback);

// Phase 4.3: Stateful Mock Interview Session endpoints (auth or guest)
router.get('/context', optionalToken, interviewController.getInterviewContext);
router.post('/session', optionalToken, interviewController.startSession);
router.post('/message', optionalToken, interviewController.sendMessage);
router.get('/company/:companyId', optionalToken, interviewController.getCompany);

module.exports = router;


