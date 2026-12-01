import mongoose, { Document, Schema } from 'mongoose';

export interface ISupplier extends Document {
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  taxId?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>(
  {
    businessName: { type: String, required: true, trim: true, index: true },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    address: { type: String, required: true, trim: true },
    taxId: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    collection: 'suppliers',
  }
);

export const Supplier = mongoose.model<ISupplier>('Supplier', supplierSchema);
