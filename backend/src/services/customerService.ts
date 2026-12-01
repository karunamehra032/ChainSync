import bcrypt from 'bcryptjs';
import { Customer } from '../models/Customer';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, PaginationParams } from '../utils/pagination';
import { withOptionalTransaction } from '../utils/transaction';

export async function createCustomer(
  input: {
    businessName: string;
    contactName: string;
    phone: string;
    email: string;
    password: string;
    address: {
      street: string;
      city: string;
      state: string;
      postalCode: string;
    };
    taxId?: string;
    assignedSalesmanId?: string | null;
  },
  actor?: { id: string; role: 'admin' | 'salesman' | 'customer' }
) {
  const email = input.email.toLowerCase().trim();
  const existingUser = await User.findOne({ email }).lean();
  if (existingUser) {
    throw new AppError('A user with this email already exists', 409, 'DUPLICATE_EMAIL');
  }

  // Salesmen always auto-assign newly onboarded customers to themselves
  const effectiveSalesmanId =
    actor?.role === 'salesman' ? actor.id : (input.assignedSalesmanId ?? null);

  if (effectiveSalesmanId) {
    const salesman = await User.findOne({
      _id: effectiveSalesmanId,
      role: 'salesman',
      isActive: true,
    }).lean();
    if (!salesman) {
      throw new AppError('Assigned salesman not found or inactive', 400, 'INVALID_SALESMAN');
    }
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  return withOptionalTransaction(async (session) => {
    let createdUserId: string | null = null;
    try {
      const [user] = await User.create(
        [
          {
            name: input.contactName,
            email,
            passwordHash,
            role: 'customer',
            phone: input.phone,
            isActive: true,
          },
        ],
        session ? { session } : undefined
      );
      createdUserId = user._id.toString();

      const [customer] = await Customer.create(
        [
          {
            userId: user._id,
            businessName: input.businessName,
            contactName: input.contactName,
            phone: input.phone,
            email,
            address: input.address,
            taxId: input.taxId ?? '',
            assignedSalesmanId: effectiveSalesmanId,
            isActive: true,
          },
        ],
        session ? { session } : undefined
      );

      return Customer.findById(customer._id)
        .populate('assignedSalesmanId', 'name email phone')
        .lean();
    } catch (error) {
      if (!session && createdUserId) {
        await User.deleteOne({ _id: createdUserId }).catch(() => undefined);
      }
      throw error;
    }
  });
}

export async function listCustomers(
  params: PaginationParams,
  viewer: { id: string; role: 'admin' | 'salesman' | 'customer' }
) {
  const filter: Record<string, unknown> = {};

  if (viewer.role === 'salesman') {
    filter.assignedSalesmanId = viewer.id;
  } else if (viewer.role === 'customer') {
    filter.userId = viewer.id;
  }

  if (params.search) {
    filter.$or = [
      { businessName: { $regex: params.search, $options: 'i' } },
      { contactName: { $regex: params.search, $options: 'i' } },
      { email: { $regex: params.search, $options: 'i' } },
      { phone: { $regex: params.search, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    Customer.find(filter)
      .populate('assignedSalesmanId', 'name email phone')
      .sort({ createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    Customer.countDocuments(filter),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function getCustomerById(
  customerId: string,
  viewer: { id: string; role: 'admin' | 'salesman' | 'customer' }
) {
  const customer = await Customer.findById(customerId)
    .populate('assignedSalesmanId', 'name email phone')
    .lean();

  if (!customer) {
    throw new AppError('Customer not found', 404, 'NOT_FOUND');
  }

  if (
    viewer.role === 'salesman' &&
    customer.assignedSalesmanId &&
    (customer.assignedSalesmanId as unknown as { _id: { toString(): string } })._id.toString() !== viewer.id
  ) {
    throw new AppError('You are not assigned to this customer', 403, 'FORBIDDEN');
  }

  if (viewer.role === 'salesman' && !customer.assignedSalesmanId) {
    throw new AppError('You are not assigned to this customer', 403, 'FORBIDDEN');
  }

  if (viewer.role === 'customer' && customer.userId.toString() !== viewer.id) {
    throw new AppError('Access denied', 403, 'FORBIDDEN');
  }

  return customer;
}

export async function updateCustomer(
  customerId: string,
  input: Partial<{
    businessName: string;
    contactName: string;
    phone: string;
    address: {
      street: string;
      city: string;
      state: string;
      postalCode: string;
    };
    taxId: string;
    assignedSalesmanId: string | null;
    isActive: boolean;
  }>
) {
  const customer = await Customer.findById(customerId);
  if (!customer) {
    throw new AppError('Customer not found', 404, 'NOT_FOUND');
  }

  if (input.assignedSalesmanId) {
    const salesman = await User.findOne({
      _id: input.assignedSalesmanId,
      role: 'salesman',
      isActive: true,
    }).lean();
    if (!salesman) {
      throw new AppError('Assigned salesman not found or inactive', 400, 'INVALID_SALESMAN');
    }
  }

  if (input.businessName !== undefined) customer.businessName = input.businessName;
  if (input.contactName !== undefined) customer.contactName = input.contactName;
  if (input.phone !== undefined) customer.phone = input.phone;
  if (input.address !== undefined) customer.address = input.address;
  if (input.taxId !== undefined) customer.taxId = input.taxId;
  if (input.assignedSalesmanId !== undefined) {
    customer.assignedSalesmanId = input.assignedSalesmanId as unknown as typeof customer.assignedSalesmanId;
  }
  if (input.isActive !== undefined) {
    customer.isActive = input.isActive;
    await User.updateOne({ _id: customer.userId }, { isActive: input.isActive });
  }

  await customer.save();
  return Customer.findById(customer._id)
    .populate('assignedSalesmanId', 'name email phone')
    .lean();
}

export async function assignSalesmanToCustomer(customerId: string, salesmanId: string | null) {
  return updateCustomer(customerId, { assignedSalesmanId: salesmanId });
}
