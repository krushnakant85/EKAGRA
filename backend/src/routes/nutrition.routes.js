const express = require('express');
const router = express.Router();
const nutritionController = require('../controllers/nutritionController');
const authMiddleware = require('../middlewares/authMiddleware');

// Protect all nutrition routes
router.use(authMiddleware);

// --- FOOD CATALOG & CUSTOM FOODS ---
router.get('/foods', (req, res) => nutritionController.getFoods(req, res));
router.get('/foods/categories', (req, res) => nutritionController.getCategories(req, res));
router.post('/foods', (req, res) => nutritionController.createCustomFood(req, res));
router.get('/foods/:id', (req, res) => nutritionController.getFoodById(req, res));

// --- ANALYTICS, DAILY & HISTORY (Must precede /meals/:id) ---
router.get('/daily', (req, res) => nutritionController.getDailyNutrition(req, res));
router.get('/history', (req, res) => nutritionController.getNutritionHistory(req, res));
router.get('/summary', (req, res) => nutritionController.getNutritionSummary(req, res));

// --- MEALS CRUD ---
router.post('/meals', (req, res) => nutritionController.createMeal(req, res));
router.get('/meals', (req, res) => nutritionController.getMeals(req, res));
router.get('/meals/:id', (req, res) => nutritionController.getMealById(req, res));
router.put('/meals/:id', (req, res) => nutritionController.updateMeal(req, res));
router.delete('/meals/:id', (req, res) => nutritionController.deleteMeal(req, res));

// --- MEAL ITEMS (NESTED CRUD) ---
router.post('/meals/:id/items', (req, res) => nutritionController.addMealItem(req, res));
router.put('/meals/:mealId/items/:itemId', (req, res) => nutritionController.updateMealItem(req, res));
router.delete('/meals/:mealId/items/:itemId', (req, res) => nutritionController.deleteMealItem(req, res));

module.exports = router;
