const express = require('express');
const authController = require('../controllers/authController');

const router = express.Router();

router.get('/status', authController.getStatus);
router.get('/openai', authController.initiateOpenAIAuth);
router.post('/exchange', authController.exchangeCallback);
router.post('/logout', authController.logout);

module.exports = router;
