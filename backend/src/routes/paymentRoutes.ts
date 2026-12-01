import { Router } from 'express';
import * as paymentController from '../controllers/paymentController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createPaymentSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'customer'), paymentController.listPayments);
router.post('/', authorize('admin'), validateBody(createPaymentSchema), paymentController.createPayment);

export default router;
