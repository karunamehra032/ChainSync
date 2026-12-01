import { Request, Response } from 'express';
import * as supplierService from '../services/supplierService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createSupplier = asyncHandler(async (req: Request, res: Response) => {
  const data = await supplierService.createSupplier(req.body);
  res.status(201).json({ success: true, data });
});

export const listSuppliers = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const activeOnly = req.query.activeOnly === 'true';
  const data = await supplierService.listSuppliers(params, activeOnly);
  res.status(200).json({ success: true, data });
});

export const updateSupplier = asyncHandler(async (req: Request, res: Response) => {
  const data = await supplierService.updateSupplier(getParam(req), req.body);
  res.status(200).json({ success: true, data });
});
