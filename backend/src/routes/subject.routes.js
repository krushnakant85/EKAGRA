const express = require('express');
const subjectController = require('../controllers/subjectController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All subject routes require JWT authentication
router.use(authMiddleware);

/**
 * @route   POST /api/learning/subjects
 * @desc    Create a new subject
 * @access  Private
 */
router.post('/', (req, res, next) => subjectController.createSubject(req, res, next));

/**
 * @route   GET /api/learning/subjects
 * @desc    Get all subjects for authenticated user
 * @access  Private
 */
router.get('/', (req, res, next) => subjectController.getSubjects(req, res, next));

/**
 * @route   GET /api/learning/subjects/:id
 * @desc    Get subject by ID
 * @access  Private
 */
router.get('/:id', (req, res, next) => subjectController.getSubjectById(req, res, next));

/**
 * @route   PUT /api/learning/subjects/:id
 * @desc    Update subject by ID
 * @access  Private
 */
router.put('/:id', (req, res, next) => subjectController.updateSubject(req, res, next));

/**
 * @route   DELETE /api/learning/subjects/:id
 * @desc    Delete subject by ID
 * @access  Private
 */
router.delete('/:id', (req, res, next) => subjectController.deleteSubject(req, res, next));

module.exports = router;
