import { Request, Response } from 'express';
import * as productService from '../services/productService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const data = await productService.createProductWithInventory(req.body, req.user!.id);
  res.status(201).json({ success: true, data });
});

export const listProducts = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const activeOnly = req.query.activeOnly === 'true' || req.user?.role === 'salesman';
  const data = await productService.listProducts(params, { activeOnly });
  res.status(200).json({ success: true, data });
});

export const getProduct = asyncHandler(async (req: Request, res: Response) => {
  const data = await productService.getProductById(getParam(req));
  res.status(200).json({ success: true, data });
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const data = await productService.updateProduct(getParam(req), req.body);
  res.status(200).json({ success: true, data });
});
