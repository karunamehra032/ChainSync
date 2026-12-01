import { Request, Response } from 'express';
import * as invoiceService from '../services/invoiceService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createSalesInvoice = asyncHandler(async (req: Request, res: Response) => {
  const data = await invoiceService.generateSalesInvoice(req.body, req.user!.id);
  res.status(201).json({ success: true, data });
});

export const listSalesInvoices = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const filters = {
    paymentStatus: typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : undefined,
    customerId: typeof req.query.customerId === 'string' ? req.query.customerId : undefined,
  };
  const data = await invoiceService.listSalesInvoices(
    params,
    { id: req.user!.id, role: req.user!.role },
    filters
  );
  res.status(200).json({ success: true, data });
});

export const getSalesInvoice = asyncHandler(async (req: Request, res: Response) => {
  const data = await invoiceService.getSalesInvoiceById(getParam(req), {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
});
