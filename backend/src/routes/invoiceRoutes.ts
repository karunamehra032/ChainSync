import { Router } from 'express';
import * as invoiceController from '../controllers/invoiceController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validateBody } from '../middleware/validate';
import { createSalesInvoiceSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'salesman', 'customer'), invoiceController.listSalesInvoices);
router.get('/:id', authorize('admin', 'salesman', 'customer'), invoiceController.getSalesInvoice);
router.post('/', authorize('admin'), validateBody(createSalesInvoiceSchema), invoiceController.createSalesInvoice);

export default router;
