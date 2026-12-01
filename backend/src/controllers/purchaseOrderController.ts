import { Request, Response } from 'express';
import * as purchaseOrderService from '../services/purchaseOrderService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await purchaseOrderService.createPurchaseOrder(req.body, req.user!.id);
  res.status(201).json({ success: true, data });
});

export const listPurchaseOrders = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const filters = {
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    supplierId: typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  };
  const data = await purchaseOrderService.listPurchaseOrders(params, filters);
  res.status(200).json({ success: true, data });
});

export const getPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await purchaseOrderService.getPurchaseOrderById(getParam(req));
  res.status(200).json({ success: true, data });
});

export const submitPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await purchaseOrderService.submitPurchaseOrder(getParam(req));
  res.status(200).json({ success: true, data });
});

export const cancelPurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await purchaseOrderService.cancelPurchaseOrder(getParam(req));
  res.status(200).json({ success: true, data });
});

export const receivePurchaseOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await purchaseOrderService.receivePurchaseOrderGoods(
    getParam(req),
    req.body,
    req.user!.id
  );
  res.status(200).json({ success: true, data });
});

export const listPurchaseInvoices = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const data = await purchaseOrderService.listPurchaseInvoices(params);
  res.status(200).json({ success: true, data });
});
