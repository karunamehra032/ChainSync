import { Supplier } from '../models/Supplier';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, PaginationParams } from '../utils/pagination';

export async function createSupplier(input: {
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  taxId?: string;
}) {
  const email = input.email.toLowerCase().trim();
  const existing = await Supplier.findOne({ email }).lean();
  if (existing) {
    throw new AppError('Supplier with this email already exists', 409, 'DUPLICATE_EMAIL');
  }

  return Supplier.create({
    ...input,
    email,
  });
}

export async function listSuppliers(params: PaginationParams, activeOnly = false) {
  const filter: Record<string, unknown> = {};
  if (activeOnly) {
    filter.isActive = true;
  }
  if (params.search) {
    filter.$or = [
      { businessName: { $regex: params.search, $options: 'i' } },
      { contactName: { $regex: params.search, $options: 'i' } },
      { email: { $regex: params.search, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Supplier.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).lean(),
    Supplier.countDocuments(filter),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function updateSupplier(
  supplierId: string,
  input: Partial<{
    businessName: string;
    contactName: string;
    phone: string;
    email: string;
    address: string;
    taxId: string;
    isActive: boolean;
  }>
) {
  const supplier = await Supplier.findById(supplierId);
  if (!supplier) {
    throw new AppError('Supplier not found', 404, 'NOT_FOUND');
  }

  if (input.email && input.email.toLowerCase().trim() !== supplier.email) {
    const email = input.email.toLowerCase().trim();
    const duplicate = await Supplier.findOne({ email, _id: { $ne: supplier._id } }).lean();
    if (duplicate) {
      throw new AppError('Supplier with this email already exists', 409, 'DUPLICATE_EMAIL');
    }
    supplier.email = email;
  }

  if (input.businessName !== undefined) supplier.businessName = input.businessName;
  if (input.contactName !== undefined) supplier.contactName = input.contactName;
  if (input.phone !== undefined) supplier.phone = input.phone;
  if (input.address !== undefined) supplier.address = input.address;
  if (input.taxId !== undefined) supplier.taxId = input.taxId;
  if (input.isActive !== undefined) supplier.isActive = input.isActive;

  await supplier.save();
  return supplier.toObject();
}
