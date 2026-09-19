const express = require('express');
const subjectRoutes = require('./subject.routes');
const studySessionRoutes = require('./studySession.routes');

const router = express.Router();

/**
 * Learning Tracker Module Routes
 * /api/learning/subjects
 * /api/learning/study-sessions
 */
router.use('/subjects', subjectRoutes);
router.use('/study-sessions', studySessionRoutes);

module.exports = router;
