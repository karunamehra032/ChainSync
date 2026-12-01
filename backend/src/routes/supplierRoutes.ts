import { Router } from 'express';
import * as supplierController from '../controllers/supplierController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createSupplierSchema, updateSupplierSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', supplierController.listSuppliers);
router.post('/', validateBody(createSupplierSchema), supplierController.createSupplier);
router.patch('/:id', validateBody(updateSupplierSchema), supplierController.updateSupplier);

export default router;
