const express = require('express');
const {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
} = require('../controllers/projectController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(getProjects)
  .post(authorize('Admin', 'Project Manager'), createProject);

router
  .route('/:id')
  .get(getProjectById)
  .put(authorize('Admin', 'Project Manager'), updateProject)
  .delete(authorize('Admin', 'Project Manager'), deleteProject);

module.exports = router;
