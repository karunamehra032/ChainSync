import { Inventory } from '../models/Inventory';
import { Product } from '../models/Product';
import { StockMovement } from '../models/StockMovement';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, PaginationParams } from '../utils/pagination';
import { withOptionalTransaction } from '../utils/transaction';

export async function listInventory(params: PaginationParams) {
  let productFilter: Record<string, unknown> = {};
  if (params.search) {
    productFilter = {
      $or: [
        { name: { $regex: params.search, $options: 'i' } },
        { sku: { $regex: params.search, $options: 'i' } },
      ],
    };
  }

  const matchingProducts = await Product.find(productFilter).lean();
  const productMap = new Map(matchingProducts.map((p) => [p._id.toString(), p]));
  const productIds = matchingProducts.map((p) => p._id);

  const invFilter = params.search ? { productId: { $in: productIds } } : {};

  const [inventories, total] = await Promise.all([
    Inventory.find(invFilter).sort({ updatedAt: -1 }).skip(params.skip).limit(params.limit).lean(),
    Inventory.countDocuments(invFilter),
  ]);

  // Ensure products map covers all fetched inventories when search wasn't set
  const missingIds = inventories
    .map((i) => i.productId.toString())
    .filter((id) => !productMap.has(id));
  if (missingIds.length > 0) {
    const extraProducts = await Product.find({ _id: { $in: missingIds } }).lean();
    extraProducts.forEach((p) => productMap.set(p._id.toString(), p));
  }

  const items = inventories.map((inv) => {
    const product = productMap.get(inv.productId.toString());
    const availableQuantity = Math.max(0, inv.physicalQuantity - inv.reservedQuantity);
    const lowStockThreshold = product?.lowStockThreshold ?? 10;
    return {
      ...inv,
      availableQuantity,
      isLowStock: availableQuantity <= lowStockThreshold,
      product: product || null,
    };
  });

  return buildPaginatedResponse(items, total, params);
}

export async function listStockMovements(params: PaginationParams, productId?: string) {
  const filter: Record<string, unknown> = {};
  if (productId) {
    filter.productId = productId;
  }

  const [items, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('productId', 'name sku unit')
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function adjustInventory(
  input: { productId: string; delta: number; notes: string },
  performedBy: string
) {
  return withOptionalTransaction(async (session) => {
    const current = await Inventory.findOne({ productId: input.productId }, null, session ? { session } : undefined);
    if (!current) {
      throw new AppError('Inventory record not found for product', 404, 'NOT_FOUND');
    }

    const filter: Record<string, unknown> = { productId: input.productId };
    if (input.delta < 0) {
      const decrease = Math.abs(input.delta);
      // Never allow physical stock to fall below reserved stock
      filter.$expr = {
        $gte: [{ $subtract: ['$physicalQuantity', '$reservedQuantity'] }, decrease],
      };
    }

    const updated = await Inventory.findOneAndUpdate(
      filter,
      { $inc: { physicalQuantity: input.delta } },
      { new: true, session: session || undefined }
    );

    if (!updated) {
      throw new AppError(
        'Cannot reduce stock below currently reserved quantity',
        409,
        'INSUFFICIENT_AVAILABLE_STOCK'
      );
    }

    const previousPhysical = updated.physicalQuantity - input.delta;

    await StockMovement.create(
      [
        {
          productId: updated.productId,
          movementType: 'adjustment',
          quantity: Math.abs(input.delta),
          physicalDelta: input.delta,
          reservedDelta: 0,
          previousPhysical,
          newPhysical: updated.physicalQuantity,
          previousReserved: updated.reservedQuantity,
          newReserved: updated.reservedQuantity,
          referenceType: 'Manual',
          referenceId: updated._id,
          referenceNumber: `ADJ-${Date.now()}`,
          performedBy,
          notes: input.notes,
        },
      ],
      session ? { session } : undefined
    );

    return updated.toJSON();
  });
}
