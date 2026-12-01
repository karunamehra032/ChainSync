import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { Customer } from '../models/Customer';
import { AppError } from '../utils/AppError';

export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('Account is deactivated. Contact administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const token = jwt.sign(
    { sub: user._id.toString(), role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );

  let customerProfile = null;
  if (user.role === 'customer') {
    customerProfile = await Customer.findOne({ userId: user._id })
      .populate('assignedSalesmanId', 'name email phone')
      .lean();
  }

  return {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      customerProfile,
    },
  };
}

export async function getCurrentUserProfile(userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  let customerProfile = null;
  if (user.role === 'customer') {
    customerProfile = await Customer.findOne({ userId: user._id })
      .populate('assignedSalesmanId', 'name email phone')
      .lean();
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    isActive: user.isActive,
    customerProfile,
  };
}
