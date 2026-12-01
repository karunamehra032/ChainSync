import { Router } from 'express';
import * as productController from '../controllers/productController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createProductSchema, updateProductSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'salesman'), productController.listProducts);
router.get('/:id', authorize('admin', 'salesman'), productController.getProduct);
router.post('/', authorize('admin'), validateBody(createProductSchema), productController.createProduct);
router.patch('/:id', authorize('admin'), validateBody(updateProductSchema), productController.updateProduct);

export default router;
