const express = require('express');
const categoryController = require('../controllers/categoryController');
const asyncHandler = require('../utils/asyncHandler');
const { validateBody } = require('../middleware/validate');

const router = express.Router();
const categoryRules = {
  name: { type: 'string', nonEmpty: true, max: 80 },
  description: { type: 'string', max: 300 }
};

router.get('/', asyncHandler(categoryController.listCategories));
router.post('/', validateBody(categoryRules), asyncHandler(categoryController.createCategory));
router.put('/:id', validateBody(categoryRules), asyncHandler(categoryController.updateCategory));
router.delete('/:id', asyncHandler(categoryController.deleteCategory));

module.exports = router;
