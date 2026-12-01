import { Customer } from '../models/Customer';
import { Payment, PaymentMethod } from '../models/Payment';
import { SalesInvoice } from '../models/SalesInvoice';
import { AppError } from '../utils/AppError';
import { buildPaginatedResponse, PaginationParams, roundCurrency } from '../utils/pagination';
import { withOptionalTransaction } from '../utils/transaction';

interface Viewer {
  id: string;
  role: 'admin' | 'salesman' | 'customer';
}

export async function recordPayment(
  input: {
    invoiceId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    reference: string;
    notes?: string;
  },
  actorUserId: string
) {
  const amount = roundCurrency(input.amount);
  if (amount <= 0) {
    throw new AppError('Payment amount must be greater than 0', 400, 'INVALID_PAYMENT_AMOUNT');
  }

  return withOptionalTransaction(async (session) => {
    const invoice = await SalesInvoice.findById(
      input.invoiceId,
      null,
      session ? { session } : undefined
    );
    if (!invoice) {
      throw new AppError('Sales invoice not found', 404, 'NOT_FOUND');
    }

    if (invoice.paymentStatus === 'paid' || invoice.outstandingAmount <= 0) {
      throw new AppError('Invoice is already fully paid', 409, 'INVOICE_ALREADY_PAID');
    }

    const duplicateRef = await Payment.findOne(
      { invoiceId: invoice._id, reference: input.reference.trim() },
      null,
      session ? { session } : undefined
    ).lean();
    if (duplicateRef) {
      throw new AppError(
        `Duplicate payment reference '${input.reference}' for this invoice`,
        409,
        'DUPLICATE_PAYMENT'
      );
    }

    if (amount > roundCurrency(invoice.outstandingAmount)) {
      throw new AppError(
        `Payment amount (${amount}) exceeds outstanding balance (${invoice.outstandingAmount})`,
        400,
        'OVERPAYMENT_NOT_ALLOWED'
      );
    }

    // Create payment first so unique index (invoiceId + reference) protects against duplicate submissions
    const [payment] = await Payment.create(
      [
        {
          invoiceId: invoice._id,
          customerId: invoice.customerId,
          amount,
          paymentMethod: input.paymentMethod,
          paymentDate: input.paymentDate ? new Date(input.paymentDate) : new Date(),
          reference: input.reference.trim(),
          notes: input.notes ?? '',
          recordedBy: actorUserId,
        },
      ],
      session ? { session } : undefined
    );

    try {
      // Atomic conditional update ensures concurrent payments cannot exceed outstandingAmount
      const updatedInvoice = await SalesInvoice.findOneAndUpdate(
        {
          _id: invoice._id,
          outstandingAmount: { $gte: amount },
        },
        [
          {
            $set: {
              paidAmount: { $round: [{ $add: ['$paidAmount', amount] }, 2] },
              outstandingAmount: {
                $max: [0, { $round: [{ $subtract: ['$outstandingAmount', amount] }, 2] }],
              },
            },
          },
          {
            $set: {
              paymentStatus: {
                $cond: [
                  { $lte: ['$outstandingAmount', 0] },
                  'paid',
                  'partial',
                ],
              },
            },
          },
        ],
        { new: true, session: session || undefined }
      );

      if (!updatedInvoice) {
        throw new AppError(
          'Payment could not be applied because outstanding balance changed concurrently',
          409,
          'PAYMENT_CONFLICT'
        );
      }

      return {
        payment: payment.toObject(),
        invoice: updatedInvoice.toObject(),
      };
    } catch (error) {
      if (!session) {
        await Payment.deleteOne({ _id: payment._id }).catch(() => undefined);
      }
      throw error;
    }
  });
}

export async function listPayments(
  params: PaginationParams,
  viewer: Viewer,
  filters: { invoiceId?: string; customerId?: string } = {}
) {
  const query: Record<string, unknown> = {};

  if (viewer.role === 'customer') {
    const customer = await Customer.findOne({ userId: viewer.id }).lean();
    if (!customer) {
      return buildPaginatedResponse([], 0, params);
    }
    query.customerId = customer._id;
  }

  if (filters.invoiceId) query.invoiceId = filters.invoiceId;
  if (filters.customerId && viewer.role === 'admin') query.customerId = filters.customerId;
  if (params.search) {
    query.reference = { $regex: params.search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    Payment.find(query)
      .populate('invoiceId', 'invoiceNumber totalAmount paidAmount outstandingAmount paymentStatus')
      .populate('customerId', 'businessName contactName')
      .populate('recordedBy', 'name email role')
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip(params.skip)
      .limit(params.limit)
      .lean(),
    Payment.countDocuments(query),
  ]);

  return buildPaginatedResponse(items, total, params);
}
