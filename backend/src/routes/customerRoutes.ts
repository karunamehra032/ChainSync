import { Router } from 'express';
import * as customerController from '../controllers/customerController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { assignSalesmanSchema, createCustomerSchema, updateCustomerSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'salesman', 'customer'), customerController.listCustomers);
router.get('/:id', authorize('admin', 'salesman', 'customer'), customerController.getCustomer);
router.post('/', authorize('admin', 'salesman'), validateBody(createCustomerSchema), customerController.createCustomer);
router.patch('/:id', authorize('admin'), validateBody(updateCustomerSchema), customerController.updateCustomer);
router.patch(
  '/:id/assign-salesman',
  authorize('admin'),
  validateBody(assignSalesmanSchema),
  customerController.assignSalesman
);

export default router;
