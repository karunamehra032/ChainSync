import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IInventory extends Document {
  productId: Types.ObjectId;
  warehouseId: string;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  createdAt: Date;
  updatedAt: Date;
}

const inventorySchema = new Schema<IInventory>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, unique: true },
    warehouseId: { type: String, required: true, default: 'MAIN', trim: true },
    physicalQuantity: { type: Number, required: true, min: 0, default: 0 },
    reservedQuantity: { type: Number, required: true, min: 0, default: 0 },
  },
  {
    timestamps: true,
    collection: 'inventory',
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

inventorySchema.virtual('availableQuantity').get(function (this: IInventory) {
  return Math.max(0, this.physicalQuantity - this.reservedQuantity);
});

export const Inventory = mongoose.model<IInventory>('Inventory', inventorySchema);
