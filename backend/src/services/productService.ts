import { Product } from '../models/Product';
import { Inventory } from '../models/Inventory';
import { StockMovement } from '../models/StockMovement';
import { AppError } from '../utils/AppError';
import { withOptionalTransaction } from '../utils/transaction';
import { buildPaginatedResponse, PaginationParams } from '../utils/pagination';

export async function createProductWithInventory(
  input: {
    name: string;
    sku: string;
    description?: string;
    category?: string;
    unit?: string;
    purchasePrice: number;
    sellingPrice: number;
    taxRate: number;
    lowStockThreshold?: number;
    initialStock: number;
  },
  performedBy: string
) {
  const normalizedSku = input.sku.toUpperCase().trim();
  const existing = await Product.findOne({ sku: normalizedSku }).lean();
  if (existing) {
    throw new AppError(`SKU '${normalizedSku}' already exists`, 409, 'DUPLICATE_SKU');
  }

  return withOptionalTransaction(async (session) => {
    let createdProductId: string | null = null;
    let createdInventoryId: string | null = null;

    try {
      const [product] = await Product.create(
        [
          {
            name: input.name,
            sku: normalizedSku,
            description: input.description ?? '',
            category: input.category ?? 'General',
            unit: input.unit ?? 'pcs',
            purchasePrice: input.purchasePrice,
            sellingPrice: input.sellingPrice,
            taxRate: input.taxRate,
            lowStockThreshold: input.lowStockThreshold ?? 10,
            isActive: true,
          },
        ],
        session ? { session } : undefined
      );
      createdProductId = product._id.toString();

      const [inventory] = await Inventory.create(
        [
          {
            productId: product._id,
            warehouseId: 'MAIN',
            physicalQuantity: input.initialStock,
            reservedQuantity: 0,
          },
        ],
        session ? { session } : undefined
      );
      createdInventoryId = inventory._id.toString();

      if (input.initialStock > 0) {
        await StockMovement.create(
          [
            {
              productId: product._id,
              movementType: 'opening_stock',
              quantity: input.initialStock,
              physicalDelta: input.initialStock,
              reservedDelta: 0,
              previousPhysical: 0,
              newPhysical: input.initialStock,
              previousReserved: 0,
              newReserved: 0,
              referenceType: 'Product',
              referenceId: product._id,
              referenceNumber: product.sku,
              performedBy,
              notes: 'Opening stock on product creation',
            },
          ],
          session ? { session } : undefined
        );
      }

      return {
        product: product.toObject(),
        inventory: inventory.toJSON(),
      };
    } catch (error) {
      // Compensation cleanup when running without multi-document transactions
      if (!session) {
        if (createdInventoryId) {
          await Inventory.deleteOne({ _id: createdInventoryId }).catch(() => undefined);
        }
        if (createdProductId) {
          await Product.deleteOne({ _id: createdProductId }).catch(() => undefined);
        }
      }
      throw error;
    }
  });
}

export async function listProducts(
  params: PaginationParams,
  options: { activeOnly?: boolean } = {}
) {
  const filter: Record<string, unknown> = {};
  if (options.activeOnly) {
    filter.isActive = true;
  }
  if (params.search) {
    filter.$or = [
      { name: { $regex: params.search, $options: 'i' } },
      { sku: { $regex: params.search, $options: 'i' } },
      { category: { $regex: params.search, $options: 'i' } },
    ];
  }

  const [products, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).lean(),
    Product.countDocuments(filter),
  ]);

  const productIds = products.map((p) => p._id);
  const inventories = await Inventory.find({ productId: { $in: productIds } }).lean();
  const invMap = new Map(inventories.map((inv) => [inv.productId.toString(), inv]));

  const enriched = products.map((p) => {
    const inv = invMap.get(p._id.toString());
    const physicalQuantity = inv?.physicalQuantity ?? 0;
    const reservedQuantity = inv?.reservedQuantity ?? 0;
    return {
      ...p,
      inventory: {
        physicalQuantity,
        reservedQuantity,
        availableQuantity: Math.max(0, physicalQuantity - reservedQuantity),
      },
    };
  });

  return buildPaginatedResponse(enriched, total, params);
}

export async function getProductById(productId: string) {
  const product = await Product.findById(productId).lean();
  if (!product) {
    throw new AppError('Product not found', 404, 'NOT_FOUND');
  }

  const inv = await Inventory.findOne({ productId: product._id }).lean();
  const physicalQuantity = inv?.physicalQuantity ?? 0;
  const reservedQuantity = inv?.reservedQuantity ?? 0;

  return {
    ...product,
    inventory: {
      physicalQuantity,
      reservedQuantity,
      availableQuantity: Math.max(0, physicalQuantity - reservedQuantity),
    },
  };
}

export async function updateProduct(
  productId: string,
  input: Partial<{
    name: string;
    sku: string;
    description: string;
    category: string;
    unit: string;
    purchasePrice: number;
    sellingPrice: number;
    taxRate: number;
    lowStockThreshold: number;
    isActive: boolean;
  }>
) {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', 404, 'NOT_FOUND');
  }

  if (input.sku && input.sku.toUpperCase().trim() !== product.sku) {
    const normalizedSku = input.sku.toUpperCase().trim();
    const duplicate = await Product.findOne({ sku: normalizedSku, _id: { $ne: product._id } }).lean();
    if (duplicate) {
      throw new AppError(`SKU '${normalizedSku}' already exists`, 409, 'DUPLICATE_SKU');
    }
    product.sku = normalizedSku;
  }

  if (input.name !== undefined) product.name = input.name;
  if (input.description !== undefined) product.description = input.description;
  if (input.category !== undefined) product.category = input.category;
  if (input.unit !== undefined) product.unit = input.unit;
  if (input.purchasePrice !== undefined) product.purchasePrice = input.purchasePrice;
  if (input.sellingPrice !== undefined) product.sellingPrice = input.sellingPrice;
  if (input.taxRate !== undefined) product.taxRate = input.taxRate;
  if (input.lowStockThreshold !== undefined) product.lowStockThreshold = input.lowStockThreshold;
  if (input.isActive !== undefined) product.isActive = input.isActive;

  await product.save();
  return getProductById(product._id.toString());
}
