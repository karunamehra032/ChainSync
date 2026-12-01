import { Request, Response } from 'express';
import * as customerService from '../services/customerService';
import { asyncHandler, getParam } from '../utils/asyncHandler';
import { parsePagination } from '../utils/pagination';

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const data = await customerService.createCustomer(req.body, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(201).json({ success: true, data });
});

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const params = parsePagination(req.query as Record<string, unknown>);
  const data = await customerService.listCustomers(params, {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
});

export const getCustomer = asyncHandler(async (req: Request, res: Response) => {
  const data = await customerService.getCustomerById(getParam(req), {
    id: req.user!.id,
    role: req.user!.role,
  });
  res.status(200).json({ success: true, data });
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const data = await customerService.updateCustomer(getParam(req), req.body);
  res.status(200).json({ success: true, data });
});

export const assignSalesman = asyncHandler(async (req: Request, res: Response) => {
  const data = await customerService.assignSalesmanToCustomer(
    getParam(req),
    req.body.salesmanId
  );
  res.status(200).json({ success: true, data });
});
