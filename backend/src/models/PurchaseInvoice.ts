import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPurchaseInvoiceItem {
  productId: Types.ObjectId;
  productName: string;
  sku: string;
  quantity: number;
  unitCost: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface IPurchaseInvoice extends Document {
  supplierInvoiceNumber: string;
  purchaseOrderId: Types.ObjectId;
  supplierId: Types.ObjectId;
  items: IPurchaseInvoiceItem[];
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  invoiceDate: Date;
  receivedBy: Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const purchaseInvoiceItemSchema = new Schema<IPurchaseInvoiceItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTax: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const purchaseInvoiceSchema = new Schema<IPurchaseInvoice>(
  {
    supplierInvoiceNumber: { type: String, required: true, trim: true },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    items: { type: [purchaseInvoiceItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    invoiceDate: { type: Date, required: true, default: Date.now },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
    collection: 'purchaseInvoices',
  }
);

purchaseInvoiceSchema.index({ supplierId: 1, supplierInvoiceNumber: 1 }, { unique: true });

export const PurchaseInvoice = mongoose.model<IPurchaseInvoice>('PurchaseInvoice', purchaseInvoiceSchema);
