import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['admin', 'salesman', 'customer']),
  phone: z.string().trim().optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).optional(),
  phone: z.string().trim().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required'),
  sku: z.string().trim().min(2, 'SKU is required'),
  description: z.string().trim().optional(),
  category: z.string().trim().optional(),
  unit: z.string().trim().min(1).optional(),
  purchasePrice: z.coerce.number().min(0, 'Purchase price must be >= 0'),
  sellingPrice: z.coerce.number().min(0, 'Selling price must be >= 0'),
  taxRate: z.coerce.number().min(0).max(100, 'Tax rate must be 0-100'),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  initialStock: z.coerce.number().int().min(0, 'Initial stock must be >= 0'),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).optional(),
  sku: z.string().trim().min(2).optional(),
  description: z.string().trim().optional(),
  category: z.string().trim().optional(),
  unit: z.string().trim().min(1).optional(),
  purchasePrice: z.coerce.number().min(0).optional(),
  sellingPrice: z.coerce.number().min(0).optional(),
  taxRate: z.coerce.number().min(0).max(100).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const adjustInventorySchema = z.object({
  productId: objectIdString,
  delta: z.coerce.number().int().refine((n) => n !== 0, 'Adjustment delta cannot be 0'),
  notes: z.string().trim().min(2, 'Reason/notes for stock adjustment is required'),
});

export const createCustomerSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required'),
  contactName: z.string().trim().min(2, 'Contact name is required'),
  phone: z.string().trim().min(5, 'Phone is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Login password must be at least 6 characters'),
  address: z.object({
    street: z.string().trim().min(2, 'Street is required'),
    city: z.string().trim().min(2, 'City is required'),
    state: z.string().trim().min(2, 'State is required'),
    postalCode: z.string().trim().min(2, 'Postal code is required'),
  }),
  taxId: z.string().trim().optional(),
  assignedSalesmanId: objectIdString.nullable().optional(),
});

export const updateCustomerSchema = z.object({
  businessName: z.string().trim().min(2).optional(),
  contactName: z.string().trim().min(2).optional(),
  phone: z.string().trim().min(5).optional(),
  address: z
    .object({
      street: z.string().trim().min(2),
      city: z.string().trim().min(2),
      state: z.string().trim().min(2),
      postalCode: z.string().trim().min(2),
    })
    .optional(),
  taxId: z.string().trim().optional(),
  assignedSalesmanId: objectIdString.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const assignSalesmanSchema = z.object({
  salesmanId: objectIdString.nullable(),
});

export const createSupplierSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required'),
  contactName: z.string().trim().min(2, 'Contact name is required'),
  phone: z.string().trim().min(5, 'Phone is required'),
  email: z.string().trim().email('Valid email is required'),
  address: z.string().trim().min(4, 'Address is required'),
  taxId: z.string().trim().optional(),
});

export const updateSupplierSchema = createSupplierSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createOrderSchema = z.object({
  customerId: objectIdString,
  items: z
    .array(
      z.object({
        productId: objectIdString,
        quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
      })
    )
    .min(1, 'At least one item is required'),
  notes: z.string().trim().optional(),
});

export const approveOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: objectIdString,
        approvedQuantity: z.coerce.number().int().min(0, 'Approved quantity cannot be negative'),
      })
    )
    .optional(),
});

export const rejectOrderSchema = z.object({
  reason: z.string().trim().min(2, 'Rejection reason is required'),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().optional(),
});

export const dispatchOrderSchema = z.object({
  carrier: z.string().trim().min(2, 'Carrier name is required'),
  trackingNumber: z.string().trim().optional(),
  vehicleNumber: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export const deliverOrderSchema = z.object({
  receivedBy: z.string().trim().min(2, 'Receiver name is required'),
  confirmationNotes: z.string().trim().optional(),
});

export const createSalesInvoiceSchema = z.object({
  orderId: objectIdString,
  dueDate: z.string().datetime().optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  notes: z.string().trim().optional(),
});

export const createPaymentSchema = z.object({
  invoiceId: objectIdString,
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'cheque', 'upi', 'card']),
  paymentDate: z.string().optional(),
  reference: z.string().trim().min(2, 'Payment reference is required'),
  notes: z.string().trim().optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: objectIdString,
  status: z.enum(['draft', 'ordered']).optional(),
  expectedDeliveryDate: z.string().optional(),
  notes: z.string().trim().optional(),
  items: z
    .array(
      z.object({
        productId: objectIdString,
        orderedQuantity: z.coerce.number().int().min(1, 'Ordered quantity must be at least 1'),
        unitCost: z.coerce.number().min(0, 'Unit cost must be >= 0'),
        taxRate: z.coerce.number().min(0).max(100).optional(),
      })
    )
    .min(1, 'At least one item is required'),
});

export const receivePurchaseOrderSchema = z.object({
  supplierInvoiceNumber: z.string().trim().min(2, 'Supplier invoice number is required'),
  invoiceDate: z.string().optional(),
  notes: z.string().trim().optional(),
  items: z
    .array(
      z.object({
        productId: objectIdString,
        receivedQuantity: z.coerce.number().int().min(1, 'Received quantity must be at least 1'),
      })
    )
    .min(1, 'At least one received item is required'),
});
