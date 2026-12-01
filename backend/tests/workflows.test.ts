import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';
import { connectDB, disconnectDB, resetTransactionCache } from '../src/config/db';
import { seedDatabase } from '../src/scripts/seed';

const app = createApp();
let mongoServer: MongoMemoryServer;

async function loginAs(email: string, password = 'Demo@1234') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

describe('Wholesale Distribution Complete Workflows & Edge Cases', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
  });

  afterAll(async () => {
    await disconnectDB();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    resetTransactionCache();
    await seedDatabase();
  });

  it('executes the complete end-to-end wholesale workflow (product -> customer -> order -> approve -> dispatch -> invoice -> partial/full payment -> PO receive)', async () => {
    // 1. Admin logs in
    const adminToken = await loginAs('admin@wholesale.local');

    // 2. Admin creates a product and initial stock
    const productRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Extra Virgin Olive Oil (5L)',
        sku: 'OLV-EXV-05',
        category: 'Oils & Fats',
        unit: 'can',
        purchasePrice: 30,
        sellingPrice: 45,
        taxRate: 10,
        lowStockThreshold: 5,
        initialStock: 20,
      });
    expect(productRes.status).toBe(201);
    const createdProductId = productRes.body.data.product._id;
    expect(productRes.body.data.inventory.physicalQuantity).toBe(20);
    expect(productRes.body.data.inventory.availableQuantity).toBe(20);

    // 3. Admin creates a customer and assigns salesman1
    const salesmenRes = await request(app)
      .get('/api/users?role=salesman')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(salesmenRes.status).toBe(200);
    const salesman1 = salesmenRes.body.data.items.find(
      (u: { email: string }) => u.email === 'salesman1@wholesale.local'
    );
    expect(salesman1).toBeTruthy();

    const customerRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessName: 'Starlight Bazaar',
        contactName: 'Nikhil Rao',
        phone: '+1-555-0999',
        email: 'starlight@wholesale.local',
        password: 'Password@123',
        address: { street: '99 Star Rd', city: 'Austin', state: 'TX', postalCode: '78705' },
        assignedSalesmanId: salesman1._id,
      });
    expect(customerRes.status).toBe(201);
    const newCustomerId = customerRes.body.data._id;

    // 4. Salesman logs in and books an order (qty 6, price 45, tax 10% -> subtotal 270, tax 27, total 297)
    const salesman1Token = await loginAs('salesman1@wholesale.local');
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({
        customerId: newCustomerId,
        items: [{ productId: createdProductId, quantity: 6 }],
        notes: 'Urgent delivery requested',
      });
    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data._id;
    expect(orderRes.body.data.status).toBe('pending');
    expect(orderRes.body.data.totalAmount).toBe(297);

    // Confirm physical stock NOT reduced on booking
    const invBeforeApprove = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invBeforeApprove.body.data.inventory.physicalQuantity).toBe(20);
    expect(invBeforeApprove.body.data.inventory.reservedQuantity).toBe(0);

    // 5. Admin sees the pending order
    const adminOrdersRes = await request(app)
      .get('/api/orders?status=pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOrdersRes.status).toBe(200);
    expect(adminOrdersRes.body.data.items.some((o: { _id: string }) => o._id === orderId)).toBe(true);

    // 6. Admin approves the order & 7. Inventory stock gets reserved
    const approveRes = await request(app)
      .post(`/api/orders/${orderId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('approved');

    const invAfterApprove = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invAfterApprove.body.data.inventory.physicalQuantity).toBe(20);
    expect(invAfterApprove.body.data.inventory.reservedQuantity).toBe(6);
    expect(invAfterApprove.body.data.inventory.availableQuantity).toBe(14);

    // 8. Admin dispatches the order & 9. Physical inventory updates correctly
    const dispatchRes = await request(app)
      .post(`/api/orders/${orderId}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ carrier: 'FastFreight', trackingNumber: 'FF-10023', vehicleNumber: 'TX-4421' });
    expect(dispatchRes.status).toBe(200);
    expect(dispatchRes.body.data.status).toBe('dispatched');

    const invAfterDispatch = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invAfterDispatch.body.data.inventory.physicalQuantity).toBe(14);
    expect(invAfterDispatch.body.data.inventory.reservedQuantity).toBe(0);
    expect(invAfterDispatch.body.data.inventory.availableQuantity).toBe(14);

    // Mark delivered
    const deliverRes = await request(app)
      .post(`/api/orders/${orderId}/deliver`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ receivedBy: 'Nikhil Rao' });
    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.status).toBe('delivered');

    // 10. Sales invoice is generated
    const invoiceRes = await request(app)
      .post('/api/sales-invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId });
    expect(invoiceRes.status).toBe(201);
    const invoiceId = invoiceRes.body.data._id;
    expect(invoiceRes.body.data.totalAmount).toBe(297);
    expect(invoiceRes.body.data.outstandingAmount).toBe(297);
    expect(invoiceRes.body.data.paymentStatus).toBe('unpaid');

    // 11. Partial payment recorded & 12. Invoice shows remaining balance
    const pay1Res = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceId,
        amount: 100,
        paymentMethod: 'bank_transfer',
        reference: 'TXN-PART-01',
      });
    expect(pay1Res.status).toBe(201);
    expect(pay1Res.body.data.invoice.paidAmount).toBe(100);
    expect(pay1Res.body.data.invoice.outstandingAmount).toBe(197);
    expect(pay1Res.body.data.invoice.paymentStatus).toBe('partial');

    // 13. Customer logs in and sees their order, invoice, payment history, and balance
    const customerToken = await loginAs('starlight@wholesale.local', 'Password@123');
    const custDashRes = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custDashRes.status).toBe(200);
    expect(custDashRes.body.data.myOrders.length).toBe(1);
    expect(custDashRes.body.data.myInvoices.length).toBe(1);
    expect(custDashRes.body.data.paymentHistory.length).toBe(1);
    expect(custDashRes.body.data.outstandingBalance).toBe(197);

    // 14. Admin creates a purchase order
    const suppliersRes = await request(app)
      .get('/api/suppliers')
      .set('Authorization', `Bearer ${adminToken}`);
    const supplierId = suppliersRes.body.data.items[0]._id;

    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierId,
        status: 'ordered',
        items: [{ productId: createdProductId, orderedQuantity: 25, unitCost: 30, taxRate: 10 }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data._id;

    // 15. Goods are received and inventory increases + PurchaseInvoice created
    const receiveRes = await request(app)
      .post(`/api/purchase-orders/${poId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        supplierInvoiceNumber: 'SUP-INV-2026-01',
        items: [{ productId: createdProductId, receivedQuantity: 25 }],
      });
    expect(receiveRes.status).toBe(200);
    expect(receiveRes.body.data.purchaseOrder.status).toBe('received');
    expect(receiveRes.body.data.purchaseInvoice.supplierInvoiceNumber).toBe('SUP-INV-2026-01');

    const invAfterReceive = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invAfterReceive.body.data.inventory.physicalQuantity).toBe(39); // 14 + 25
  });

  it('rejects duplicate SKU, invalid quantity, unauthorized access, insufficient stock, duplicate dispatch, duplicate payment, and releases stock on cancel', async () => {
    const adminToken = await loginAs('admin@wholesale.local');
    const salesman1Token = await loginAs('salesman1@wholesale.local');
    const customer1Token = await loginAs('customer1@wholesale.local');

    // Duplicate SKU
    const dupSkuRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Duplicate Rice',
        sku: 'RICE-BAS-25',
        purchasePrice: 20,
        sellingPrice: 30,
        taxRate: 5,
        initialStock: 10,
      });
    expect(dupSkuRes.status).toBe(409);

    // Unauthorized access: customer cannot create products or approve orders
    const unauthProd = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        name: 'Hack Product',
        sku: 'HACK-01',
        purchasePrice: 1,
        sellingPrice: 2,
        taxRate: 0,
        initialStock: 1,
      });
    expect(unauthProd.status).toBe(403);

    // Salesman1 cannot see or order for customer4 (assigned to salesman2)
    const allCustomersRes = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${adminToken}`);
    const cust4 = allCustomersRes.body.data.items.find(
      (c: { email: string }) => c.email === 'customer4@wholesale.local'
    );
    const cust1 = allCustomersRes.body.data.items.find(
      (c: { email: string }) => c.email === 'customer1@wholesale.local'
    );

    const productsRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${adminToken}`);
    const flour = productsRes.body.data.items.find(
      (p: { sku: string }) => p.sku === 'FLR-WHT-20'
    ); // initialStock = 18

    const unauthOrderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({
        customerId: cust4._id,
        items: [{ productId: flour._id, quantity: 2 }],
      });
    expect(unauthOrderRes.status).toBe(403);

    // Invalid quantity (0)
    const badQtyRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({
        customerId: cust1._id,
        items: [{ productId: flour._id, quantity: 0 }],
      });
    expect(badQtyRes.status).toBe(400);

    // Insufficient stock on approval + preventing double reservation
    const order1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({ customerId: cust1._id, items: [{ productId: flour._id, quantity: 12 }] });
    const order2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({ customerId: cust1._id, items: [{ productId: flour._id, quantity: 10 }] });

    const approve1 = await request(app)
      .post(`/api/orders/${order1.body.data._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approve1.status).toBe(200);

    // Only 6 available left; approving 10 must fail with 409 INSUFFICIENT_STOCK
    const approve2 = await request(app)
      .post(`/api/orders/${order2.body.data._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approve2.status).toBe(409);

    // Cancel approved order1 -> reserved stock (12) must be released back to 0
    const cancel1 = await request(app)
      .post(`/api/orders/${order1.body.data._id}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer requested cancellation' });
    expect(cancel1.status).toBe(200);
    expect(cancel1.body.data.status).toBe('cancelled');

    const flourAfterCancel = await request(app)
      .get(`/api/products/${flour._id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(flourAfterCancel.body.data.inventory.reservedQuantity).toBe(0);
    expect(flourAfterCancel.body.data.inventory.availableQuantity).toBe(18);

    // Now order2 (qty 10) can be approved and dispatched
    const approve2Retry = await request(app)
      .post(`/api/orders/${order2.body.data._id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(approve2Retry.status).toBe(200);

    const dispatch2 = await request(app)
      .post(`/api/orders/${order2.body.data._id}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ carrier: 'LocalVan' });
    expect(dispatch2.status).toBe(200);

    // Duplicate dispatch prevention
    const dupDispatch = await request(app)
      .post(`/api/orders/${order2.body.data._id}/dispatch`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ carrier: 'LocalVan' });
    expect(dupDispatch.status).toBe(409);

    // Invoice + Duplicate payment & Overpayment prevention
    const invRes = await request(app)
      .post('/api/sales-invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderId: order2.body.data._id });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.data._id;

    const overpay = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceId,
        amount: 99999,
        paymentMethod: 'cash',
        reference: 'CASH-OVER',
      });
    expect(overpay.status).toBe(400);

    const payOk = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceId,
        amount: 50,
        paymentMethod: 'cash',
        reference: 'CASH-UNIQUE-1',
      });
    expect(payOk.status).toBe(201);

    const dupPay = await request(app)
      .post('/api/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        invoiceId,
        amount: 50,
        paymentMethod: 'cash',
        reference: 'CASH-UNIQUE-1',
      });
    expect(dupPay.status).toBe(409);
  });

  it('allows a salesman to onboard a new customer auto-assigned to themselves and immediately book an order', async () => {
    const adminToken = await loginAs('admin@wholesale.local');
    const salesman1Token = await loginAs('salesman1@wholesale.local');
    const salesman2Token = await loginAs('salesman2@wholesale.local');

    // Find salesman2 id to verify salesman1 cannot spoof assignedSalesmanId
    const usersRes = await request(app)
      .get('/api/users?role=salesman')
      .set('Authorization', `Bearer ${adminToken}`);
    const salesman1 = usersRes.body.data.items.find(
      (u: { email: string }) => u.email === 'salesman1@wholesale.local'
    );
    const salesman2 = usersRes.body.data.items.find(
      (u: { email: string }) => u.email === 'salesman2@wholesale.local'
    );

    const createCustRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({
        businessName: 'Field Onboarded Mart',
        contactName: 'Rohan Mehta',
        phone: '+1-555-0888',
        email: 'fieldmart@wholesale.local',
        password: 'Password@123',
        address: { street: '55 Market Ln', city: 'Austin', state: 'TX', postalCode: '78704' },
        assignedSalesmanId: salesman2._id, // Attempted spoof must be ignored
      });
    expect(createCustRes.status).toBe(201);
    expect(createCustRes.body.data.assignedSalesmanId._id).toBe(salesman1._id);

    const productsRes = await request(app)
      .get('/api/products')
      .set('Authorization', `Bearer ${salesman1Token}`);
    const rice = productsRes.body.data.items[0];

    // Salesman1 can immediately book an order for the newly onboarded customer
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman1Token}`)
      .send({
        customerId: createCustRes.body.data._id,
        items: [{ productId: rice._id, quantity: 3 }],
      });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.status).toBe('pending');

    // Salesman2 cannot view or book orders for salesman1's new customer
    const forbiddenOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${salesman2Token}`)
      .send({
        customerId: createCustRes.body.data._id,
        items: [{ productId: rice._id, quantity: 1 }],
      });
    expect(forbiddenOrder.status).toBe(403);
  });
});
