import { Request, Response } from 'express';
import * as dashboardService from '../services/dashboardService';
import { asyncHandler } from '../utils/asyncHandler';

export const getDashboard = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  if (user.role === 'admin') {
    const data = await dashboardService.getAdminDashboard();
    res.status(200).json({ success: true, data });
    return;
  }
  if (user.role === 'salesman') {
    const data = await dashboardService.getSalesmanDashboard(user.id);
    res.status(200).json({ success: true, data });
    return;
  }
  const data = await dashboardService.getCustomerDashboard(user.id);
  res.status(200).json({ success: true, data });
});
