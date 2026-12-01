import { Router } from 'express';
import * as purchaseOrderController from '../controllers/purchaseOrderController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate, authorize('admin'));
router.get('/', purchaseOrderController.listPurchaseInvoices);

export default router;
