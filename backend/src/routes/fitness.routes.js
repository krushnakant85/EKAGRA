const express = require('express');
const fitnessController = require('../controllers/fitnessController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// All fitness routes require authentication
router.use(authMiddleware);

// 1. High-level Summary & Analytics (must precede /:id)
router.get('/analytics', (req, res, next) => fitnessController.getAnalytics(req, res, next));
router.get('/summary', (req, res, next) => fitnessController.getSummary(req, res, next));
router.get('/personal-records', (req, res, next) => fitnessController.getPersonalRecords(req, res, next));
router.get('/trends', (req, res, next) => fitnessController.getTrends(req, res, next));
router.get('/muscle-groups/analytics', (req, res, next) => fitnessController.getMuscleGroupAnalytics(req, res, next));
router.get('/muscle-groups', (req, res, next) => fitnessController.getMuscleGroups(req, res, next));

// 2. Exercise Catalog & Exercise Progression
router.get('/exercises', (req, res, next) => fitnessController.getExercises(req, res, next));
router.get('/exercises/:id/progress', (req, res, next) => fitnessController.getExerciseProgression(req, res, next));
router.get('/exercises/:id', (req, res, next) => fitnessController.getExerciseById(req, res, next));

// 3. Workouts Collection & Single Workout
router.post('/workouts', (req, res, next) => fitnessController.createWorkout(req, res, next));
router.get('/workouts', (req, res, next) => fitnessController.getWorkouts(req, res, next));
router.get('/workouts/:id', (req, res, next) => fitnessController.getWorkoutById(req, res, next));
router.put('/workouts/:id', (req, res, next) => fitnessController.updateWorkout(req, res, next));
router.delete('/workouts/:id', (req, res, next) => fitnessController.deleteWorkout(req, res, next));
router.post('/workouts/:id/finish', (req, res, next) => fitnessController.finishWorkout(req, res, next));
// 4. Workout Templates
router.post('/templates', (req, res, next) => fitnessController.createTemplate(req, res, next));
router.get('/templates', (req, res, next) => fitnessController.getTemplates(req, res, next));
router.get('/templates/:id', (req, res, next) => fitnessController.getTemplateById(req, res, next));
router.put('/templates/:id', (req, res, next) => fitnessController.updateTemplate(req, res, next));
router.delete('/templates/:id', (req, res, next) => fitnessController.deleteTemplate(req, res, next));
router.post('/templates/:id/start', (req, res, next) => fitnessController.startWorkoutFromTemplate(req, res, next));

// 5. Progressive Overload
router.get('/exercises/:id/next-target', (req, res, next) => fitnessController.getExerciseNextTarget(req, res, next));

module.exports = router;
