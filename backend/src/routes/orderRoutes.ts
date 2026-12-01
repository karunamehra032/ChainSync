import { Router } from 'express';
import * as orderController from '../controllers/orderController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import {
  approveOrderSchema,
  cancelOrderSchema,
  createOrderSchema,
  deliverOrderSchema,
  dispatchOrderSchema,
  rejectOrderSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'salesman', 'customer'), orderController.listOrders);
router.get('/:id', authorize('admin', 'salesman', 'customer'), orderController.getOrder);
router.post('/', authorize('admin', 'salesman'), validateBody(createOrderSchema), orderController.createOrder);
router.post('/:id/approve', authorize('admin'), validateBody(approveOrderSchema), orderController.approveOrder);
router.post('/:id/reject', authorize('admin'), validateBody(rejectOrderSchema), orderController.rejectOrder);
router.post('/:id/cancel', authorize('admin', 'salesman'), validateBody(cancelOrderSchema), orderController.cancelOrder);
router.post('/:id/dispatch', authorize('admin'), validateBody(dispatchOrderSchema), orderController.dispatchOrder);
router.post('/:id/deliver', authorize('admin'), validateBody(deliverOrderSchema), orderController.deliverOrder);

export default router;
