const express = require('express');
const timelineController = require('../controllers/timelineController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All timeline endpoints strictly require JWT authentication
router.use(authMiddleware);

// Specific subroutes first (to prevent :id collision)
router.get('/day/:date', (req, res) => timelineController.getDailyTimeline(req, res));
router.get('/summary', (req, res) => timelineController.getTimelineSummary(req, res));
router.get('/daily', (req, res) => timelineController.getDailyActivityGrouping(req, res));
router.post('/rebuild', (req, res) => timelineController.rebuildTimeline(req, res));

// Base endpoints
router.get('/', (req, res) => timelineController.getTimeline(req, res));
router.post('/', (req, res) => timelineController.createManualEvent(req, res));

// Parameterized single event endpoints
router.get('/:id', (req, res) => timelineController.getTimelineEvent(req, res));
router.delete('/:id', (req, res) => timelineController.deleteTimelineEvent(req, res));

module.exports = router;
