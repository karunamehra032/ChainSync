import mongoose, { Document, Schema, Types } from 'mongoose';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface ISalesInvoiceItem {
  productId: Types.ObjectId;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface ISalesInvoice extends Document {
  invoiceNumber: string;
  orderId: Types.ObjectId;
  customerId: Types.ObjectId;
  items: ISalesInvoiceItem[];
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: PaymentStatus;
  invoiceDate: Date;
  dueDate?: Date;
  issuedBy: Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const salesInvoiceItemSchema = new Schema<ISalesInvoiceItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTax: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const salesInvoiceSchema = new Schema<ISalesInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    items: { type: [salesInvoiceItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, required: true, min: 0, default: 0 },
    outstandingAmount: { type: Number, required: true, min: 0 },
    paymentStatus: { type: String, enum: ['unpaid', 'partial', 'paid'], default: 'unpaid', index: true },
    invoiceDate: { type: Date, required: true, default: Date.now },
    dueDate: { type: Date },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
    collection: 'salesInvoices',
  }
);

salesInvoiceSchema.index({ invoiceDate: -1 });

export const SalesInvoice = mongoose.model<ISalesInvoice>('SalesInvoice', salesInvoiceSchema);
