import { Router } from 'express';
import * as purchaseOrderController from '../controllers/purchaseOrderController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createPurchaseOrderSchema, receivePurchaseOrderSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', purchaseOrderController.listPurchaseOrders);
router.get('/:id', purchaseOrderController.getPurchaseOrder);
router.post('/', validateBody(createPurchaseOrderSchema), purchaseOrderController.createPurchaseOrder);
router.post('/:id/submit', purchaseOrderController.submitPurchaseOrder);
router.post('/:id/cancel', purchaseOrderController.cancelPurchaseOrder);
router.post(
  '/:id/receive',
  validateBody(receivePurchaseOrderSchema),
  purchaseOrderController.receivePurchaseOrder
);

export default router;
