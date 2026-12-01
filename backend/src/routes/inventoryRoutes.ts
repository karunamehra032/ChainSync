import { Router } from 'express';
import * as inventoryController from '../controllers/inventoryController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { adjustInventorySchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'salesman'), inventoryController.listInventory);
router.get('/movements', authorize('admin'), inventoryController.listStockMovements);
router.post('/adjust', authorize('admin'), validateBody(adjustInventorySchema), inventoryController.adjustInventory);

export default router;
