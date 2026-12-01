import { Request, Response } from 'express';
import * as inventoryService from '../services/inventoryService';
import { asyncHandler } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const listInventory = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const data = await inventoryService.listInventory(params);
  res.status(200).json({ success: true, data });
});

export const listStockMovements = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined;
  const data = await inventoryService.listStockMovements(params, productId);
  res.status(200).json({ success: true, data });
});

export const adjustInventory = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.adjustInventory(req.body, req.user!.id);
  res.status(200).json({ success: true, data });
});
