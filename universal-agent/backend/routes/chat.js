const express = require('express');
const chatController = require('../controllers/chatController');

const router = express.Router();

router.get('/models', chatController.getModels);
router.post('/', chatController.sendMessage);

module.exports = router;
