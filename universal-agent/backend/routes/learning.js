const express = require('express');
const learningController = require('../controllers/learningController');

const router = express.Router();

router.get('/strategies', learningController.getStrategies);
router.post('/transform', learningController.transformPrompt);
router.post('/enhance', learningController.enhance);
router.get('/history', learningController.getHistory);
router.post('/history', learningController.saveHistory);
router.delete('/history/:id', learningController.deleteHistory);
router.get('/settings', learningController.getSettings);
router.put('/settings', learningController.updateSettings);

module.exports = router;
