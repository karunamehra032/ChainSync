import mongoose, { Document, Schema, Types } from 'mongoose';

export type OrderStatus =
  | 'pending'
  | 'approved'
  | 'partially_approved'
  | 'rejected'
  | 'cancelled'
  | 'dispatched'
  | 'delivered';

export interface IOrderItem {
  productId: Types.ObjectId;
  productName: string;
  sku: string;
  quantity: number;
  approvedQuantity: number;
  unitPrice: number;
  taxRate: number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface IOrder extends Document {
  orderNumber: string;
  customerId: Types.ObjectId;
  salesmanId: Types.ObjectId;
  items: IOrderItem[];
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  status: OrderStatus;
  notes?: string;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  rejectionReason?: string;
  cancellationReason?: string;
  cancelledBy?: Types.ObjectId;
  cancelledAt?: Date;
  dispatchDetails?: {
    dispatchedBy: Types.ObjectId;
    dispatchedAt: Date;
    carrier: string;
    trackingNumber?: string;
    vehicleNumber?: string;
    notes?: string;
  };
  deliveryDetails?: {
    deliveredBy: Types.ObjectId;
    deliveredAt: Date;
    receivedBy: string;
    confirmationNotes?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    approvedQuantity: { type: Number, required: true, min: 0, default: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, min: 0 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineTax: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    salesmanId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [orderItemSchema], required: true, validate: [(v: IOrderItem[]) => v.length > 0, 'Order must have at least one item'] },
    subtotal: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'approved', 'partially_approved', 'rejected', 'cancelled', 'dispatched', 'delivered'],
      default: 'pending',
      index: true,
    },
    notes: { type: String, trim: true, default: '' },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    rejectionReason: { type: String, trim: true },
    cancellationReason: { type: String, trim: true },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    dispatchDetails: {
      dispatchedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      dispatchedAt: { type: Date },
      carrier: { type: String, trim: true },
      trackingNumber: { type: String, trim: true },
      vehicleNumber: { type: String, trim: true },
      notes: { type: String, trim: true },
    },
    deliveryDetails: {
      deliveredBy: { type: Schema.Types.ObjectId, ref: 'User' },
      deliveredAt: { type: Date },
      receivedBy: { type: String, trim: true },
      confirmationNotes: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
    collection: 'orders',
  }
);

orderSchema.index({ createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
