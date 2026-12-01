import { Router } from 'express';
import * as userController from '../controllers/userController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createUserSchema, updateUserSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', userController.listUsers);
router.post('/', validateBody(createUserSchema), userController.createUser);
router.patch('/:id', validateBody(updateUserSchema), userController.updateUser);

export default router;
