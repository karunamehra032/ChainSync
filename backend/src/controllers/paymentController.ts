import { Request, Response } from 'express';
import * as paymentService from '../services/paymentService';
import { asyncHandler } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createPayment = asyncHandler(async (req: Request, res: Response) => {
  const data = await paymentService.recordPayment(req.body, req.user!.id);
  res.status(201).json({ success: true, data });
});

export const listPayments = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const filters = {
    invoiceId: typeof req.query.invoiceId === 'string' ? req.query.invoiceId : undefined,
    customerId: typeof req.query.customerId === 'string' ? req.query.customerId : undefined,
  };
  const data = await paymentService.listPayments(
    params,
    { id: req.user!.id, role: req.user!.role },
    filters
  );
  res.status(200).json({ success: true, data });
});
