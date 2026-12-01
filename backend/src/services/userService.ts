import bcrypt from 'bcryptjs';
import { User, UserRole } from '../models/User';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, PaginationParams } from '../utils/pagination';

export async function listUsers(params: PaginationParams, role?: UserRole) {
  const filter: Record<string, unknown> = {};
  if (role) {
    filter.role = role;
  }
  if (params.search) {
    filter.$or = [
      { name: { $regex: params.search, $options: 'i' } },
      { email: { $regex: params.search, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).lean(),
    User.countDocuments(filter),
  ]);

  return buildPaginatedResponse(items, total, params);
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  phone?: string;
}) {
  const email = input.email.toLowerCase().trim();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError('A user with this email already exists', 409, 'DUPLICATE_EMAIL');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await User.create({
    name: input.name,
    email,
    passwordHash,
    role: input.role,
    phone: input.phone || '',
  });

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export async function updateUser(
  userId: string,
  input: { name?: string; phone?: string; isActive?: boolean; password?: string }
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  if (input.name !== undefined) user.name = input.name;
  if (input.phone !== undefined) user.phone = input.phone;
  if (input.isActive !== undefined) user.isActive = input.isActive;
  if (input.password !== undefined) {
    user.passwordHash = await bcrypt.hash(input.password, 10);
  }

  await user.save();

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}
