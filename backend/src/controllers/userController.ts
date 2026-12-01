import { Request, Response } from 'express';
import { UserRole } from '../models/User';
import * as userService from '../services/userService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const role = typeof req.query.role === 'string' ? (req.query.role as UserRole) : undefined;
  const data = await userService.listUsers(params, role);
  res.status(200).json({ success: true, data });
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.createUser(req.body);
  res.status(201).json({ success: true, data: user });
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateUser(getParam(req), req.body);
  res.status(200).json({ success: true, data: user });
});
