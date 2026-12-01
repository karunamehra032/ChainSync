import mongoose, { Document, Schema, Types } from 'mongoose';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'upi' | 'card';

export interface IPayment extends Document {
  invoiceId: Types.ObjectId;
  customerId: Types.ObjectId;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: Date;
  reference: string;
  notes?: string;
  recordedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    invoiceId: { type: Schema.Types.ObjectId, ref: 'SalesInvoice', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'cheque', 'upi', 'card'],
      required: true,
    },
    paymentDate: { type: Date, required: true, default: Date.now },
    reference: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, default: '' },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    collection: 'payments',
  }
);

// Prevent duplicate payment submissions with the same reference on the same invoice
paymentSchema.index({ invoiceId: 1, reference: 1 }, { unique: true });

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
