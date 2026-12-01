import mongoose, { Document, Schema, Types } from 'mongoose';

export type StockMovementType =
  | 'opening_stock'
  | 'order_reserved'
  | 'order_reservation_released'
  | 'order_dispatched'
  | 'purchase_received'
  | 'adjustment';

export interface IStockMovement extends Document {
  productId: Types.ObjectId;
  movementType: StockMovementType;
  quantity: number;
  physicalDelta: number;
  reservedDelta: number;
  previousPhysical: number;
  newPhysical: number;
  previousReserved: number;
  newReserved: number;
  referenceType: 'Product' | 'Order' | 'PurchaseOrder' | 'Manual';
  referenceId: Types.ObjectId;
  referenceNumber?: string;
  performedBy: Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const stockMovementSchema = new Schema<IStockMovement>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    movementType: {
      type: String,
      enum: [
        'opening_stock',
        'order_reserved',
        'order_reservation_released',
        'order_dispatched',
        'purchase_received',
        'adjustment',
      ],
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true, min: 0 },
    physicalDelta: { type: Number, required: true },
    reservedDelta: { type: Number, required: true },
    previousPhysical: { type: Number, required: true, min: 0 },
    newPhysical: { type: Number, required: true, min: 0 },
    previousReserved: { type: Number, required: true, min: 0 },
    newReserved: { type: Number, required: true, min: 0 },
    referenceType: {
      type: String,
      enum: ['Product', 'Order', 'PurchaseOrder', 'Manual'],
      required: true,
    },
    referenceId: { type: Schema.Types.ObjectId, required: true, index: true },
    referenceNumber: { type: String, trim: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notes: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
    collection: 'stockMovements',
  }
);

stockMovementSchema.index({ createdAt: -1 });

export const StockMovement = mongoose.model<IStockMovement>('StockMovement', stockMovementSchema);
