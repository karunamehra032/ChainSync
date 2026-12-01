import { Request, Response } from 'express';
import * as orderService from '../services/orderService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.createOrder(req.body, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(201).json({ success: true, data });
});

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const filters = {
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    customerId: typeof req.query.customerId === 'string' ? req.query.customerId : undefined,
  };
  const data = await orderService.listOrders(
    params,
    { id: req.user!.id, role: req.user!.role },
    filters
  );
  res.status(200).json({ success: true, data });
});

export const getOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.getOrderById(getParam(req), {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
});

export const approveOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.approveOrder(getParam(req), req.body, req.user!.id);
  res.status(200).json({ success: true, data });
});

export const rejectOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.rejectOrder(getParam(req), req.body.reason, req.user!.id);
  res.status(200).json({ success: true, data });
});

export const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.cancelOrder(getParam(req), req.body?.reason, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
});

export const dispatchOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.dispatchOrder(getParam(req), req.body, req.user!.id);
  res.status(200).json({ success: true, data });
});

export const deliverOrder = asyncHandler(async (req: Request, res: Response) => {
  const data = await orderService.deliverOrder(getParam(req), req.body, req.user!.id);
  res.status(200).json({ success: true, data });
});
