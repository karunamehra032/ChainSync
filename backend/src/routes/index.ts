import { Router } from 'express';
import authRoutes from './authRoutes';
import userRoutes from './userRoutes';
import productRoutes from './productRoutes';
import inventoryRoutes from './inventoryRoutes';
import customerRoutes from './customerRoutes';
import supplierRoutes from './supplierRoutes';
import orderRoutes from './orderRoutes';
import invoiceRoutes from './invoiceRoutes';
import paymentRoutes from './paymentRoutes';
import purchaseOrderRoutes from './purchaseOrderRoutes';
import purchaseInvoiceRoutes from './purchaseInvoiceRoutes';
import dashboardRoutes from './dashboardRoutes';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/products', productRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/customers', customerRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/orders', orderRoutes);
router.use('/sales-invoices', invoiceRoutes);
router.use('/payments', paymentRoutes);
router.use('/purchase-orders', purchaseOrderRoutes);
router.use('/purchase-invoices', purchaseInvoiceRoutes);
router.use('/dashboard', dashboardRoutes);

export default router;
