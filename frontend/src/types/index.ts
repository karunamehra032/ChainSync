export type UserRole = 'admin' | 'salesman' | 'customer';

export interface User {
  _id?: string;
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  isActive?: boolean;
  customerProfile?: Customer | null;
}

export interface Product {
  _id: string;
  name: string;
  sku: string;
  description?: string;
  category?: string;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  taxRate: number;
  lowStockThreshold: number;
  isActive: boolean;
  inventory: {
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
  };
  createdAt: string;
}

export interface InventoryRecord {
  _id: string;
  productId: string;
  warehouseId: string;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  isLowStock: boolean;
  product: Product | null;
  updatedAt: string;
}

export interface StockMovement {
  _id: string;
  productId: { _id: string; name: string; sku: string; unit: string } | string;
  movementType:
    | 'opening_stock'
    | 'order_reserved'
    | 'order_reservation_released'
    | 'order_dispatched'
    | 'purchase_received'
    | 'adjustment';
  quantity: number;
  physicalDelta: number;
  reservedDelta: number;
  previousPhysical: number;
  newPhysical: number;
  previousReserved: number;
  newReserved: number;
  referenceType: string;
  referenceNumber?: string;
  performedBy?: { name: string; email: string; role: UserRole };
  notes?: string;
  createdAt: string;
}

export interface Customer {
  _id: string;
  userId: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
  };
  taxId?: string;
  assignedSalesmanId?: { _id: string; name: string; email: string; phone?: string } | null;
  isActive: boolean;
  createdAt: string;
}

export interface Supplier {
  _id: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  taxId?: string;
  isActive: boolean;
  createdAt: string;
}

export type OrderStatus =
  | 'pending'
  | 'approved'
  | 'partially_approved'
  | 'rejected'
  | 'cancelled'
  | 'dispatched'
  | 'delivered';

export interface OrderItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  approvedQuantity: number;
  unitPrice: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
  currentStock?: {
    physicalQuantity: number;
    reservedQuantity: number;
    availableQuantity: number;
  };
}

export interface Order {
  _id: string;
  orderNumber: string;
  customerId: Customer;
  salesmanId: { _id: string; name: string; email: string; phone?: string };
  items: OrderItem[];
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  status: OrderStatus;
  notes?: string;
  approvedAt?: string;
  rejectionReason?: string;
  cancellationReason?: string;
  dispatchDetails?: {
    dispatchedAt: string;
    carrier: string;
    trackingNumber?: string;
    vehicleNumber?: string;
    notes?: string;
  };
  deliveryDetails?: {
    deliveredAt: string;
    receivedBy: string;
    confirmationNotes?: string;
  };
  createdAt: string;
}

export interface SalesInvoice {
  _id: string;
  invoiceNumber: string;
  orderId: { _id: string; orderNumber: string; status: OrderStatus };
  customerId: Customer;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    lineSubtotal: number;
    lineTax: number;
    lineTotal: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  invoiceDate: string;
  dueDate?: string;
  notes?: string;
}

export interface Payment {
  _id: string;
  invoiceId: {
    _id: string;
    invoiceNumber: string;
    totalAmount: number;
    paidAmount: number;
    outstandingAmount: number;
    paymentStatus: string;
  };
  customerId: { _id: string; businessName: string; contactName: string };
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'cheque' | 'upi' | 'card';
  paymentDate: string;
  reference: string;
  notes?: string;
  recordedBy?: { name: string; email: string };
}

export interface PurchaseOrder {
  _id: string;
  poNumber: string;
  supplierId: Supplier;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    orderedQuantity: number;
    receivedQuantity: number;
    unitCost: number;
    taxRate: number;
    lineSubtotal: number;
    lineTax: number;
    lineTotal: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  status: 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
  orderedAt?: string;
  expectedDeliveryDate?: string;
  notes?: string;
  createdAt: string;
  purchaseInvoices?: PurchaseInvoice[];
}

export interface PurchaseInvoice {
  _id: string;
  supplierInvoiceNumber: string;
  purchaseOrderId: { _id: string; poNumber: string; status: string };
  supplierId: Supplier;
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitCost: number;
    taxRate: number;
    lineSubtotal: number;
    lineTax: number;
    lineTotal: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  invoiceDate: string;
  notes?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
