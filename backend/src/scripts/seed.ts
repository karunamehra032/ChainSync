import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { Customer } from '../models/Customer';
import { Inventory } from '../models/Inventory';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { Product } from '../models/Product';
import { PurchaseInvoice } from '../models/PurchaseInvoice';
import { PurchaseOrder } from '../models/PurchaseOrder';
import { SalesInvoice } from '../models/SalesInvoice';
import { StockMovement } from '../models/StockMovement';
import { Supplier } from '../models/Supplier';
import { User } from '../models/User';

export async function seedDatabase() {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Inventory.deleteMany({}),
    Customer.deleteMany({}),
    Supplier.deleteMany({}),
    Order.deleteMany({}),
    SalesInvoice.deleteMany({}),
    Payment.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    PurchaseInvoice.deleteMany({}),
    StockMovement.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  // 1 Admin + 2 Salesmen
  const admin = await User.create({
    name: 'System Admin',
    email: 'admin@wholesale.local',
    passwordHash,
    role: 'admin',
    phone: '+1-555-0100',
    isActive: true,
  });

  const salesman1 = await User.create({
    name: 'Rajesh Sharma',
    email: 'salesman1@wholesale.local',
    passwordHash,
    role: 'salesman',
    phone: '+1-555-0101',
    isActive: true,
  });

  const salesman2 = await User.create({
    name: 'Anita Verma',
    email: 'salesman2@wholesale.local',
    passwordHash,
    role: 'salesman',
    phone: '+1-555-0102',
    isActive: true,
  });

  // 5 Customers (with user logins)
  const customerSeeds = [
    {
      businessName: 'Sunrise Supermart',
      contactName: 'Vikram Patel',
      email: 'customer1@wholesale.local',
      phone: '+1-555-0201',
      address: { street: '12 Market Road', city: 'Austin', state: 'TX', postalCode: '78701' },
      taxId: 'TAX-CUS-001',
      assignedSalesmanId: salesman1._id,
    },
    {
      businessName: 'Metro Grocers',
      contactName: 'Priya Nair',
      email: 'customer2@wholesale.local',
      phone: '+1-555-0202',
      address: { street: '45 Central Ave', city: 'Austin', state: 'TX', postalCode: '78702' },
      taxId: 'TAX-CUS-002',
      assignedSalesmanId: salesman1._id,
    },
    {
      businessName: 'City Corner Store',
      contactName: 'Daniel Brooks',
      email: 'customer3@wholesale.local',
      phone: '+1-555-0203',
      address: { street: '89 Oak Street', city: 'Dallas', state: 'TX', postalCode: '75201' },
      taxId: 'TAX-CUS-003',
      assignedSalesmanId: salesman1._id,
    },
    {
      businessName: 'Green Valley Traders',
      contactName: 'Meera Iyer',
      email: 'customer4@wholesale.local',
      phone: '+1-555-0204',
      address: { street: '302 Elm Blvd', city: 'Houston', state: 'TX', postalCode: '77001' },
      taxId: 'TAX-CUS-004',
      assignedSalesmanId: salesman2._id,
    },
    {
      businessName: 'Harbor Retail Mart',
      contactName: 'Carlos Mendez',
      email: 'customer5@wholesale.local',
      phone: '+1-555-0205',
      address: { street: '710 Harbor Way', city: 'Houston', state: 'TX', postalCode: '77002' },
      taxId: 'TAX-CUS-005',
      assignedSalesmanId: salesman2._id,
    },
  ];

  for (const c of customerSeeds) {
    const user = await User.create({
      name: c.contactName,
      email: c.email,
      passwordHash,
      role: 'customer',
      phone: c.phone,
      isActive: true,
    });

    await Customer.create({
      userId: user._id,
      businessName: c.businessName,
      contactName: c.contactName,
      phone: c.phone,
      email: c.email,
      address: c.address,
      taxId: c.taxId,
      assignedSalesmanId: c.assignedSalesmanId,
      isActive: true,
    });
  }

  // 5 Products + Initial Inventory + Opening Stock Movements
  const productSeeds = [
    {
      name: 'Premium Basmati Rice (25kg Bag)',
      sku: 'RICE-BAS-25',
      description: 'Long-grain aged basmati rice wholesale sack',
      category: 'Grains & Staples',
      unit: 'bag',
      purchasePrice: 28,
      sellingPrice: 36,
      taxRate: 5,
      lowStockThreshold: 15,
      initialStock: 120,
    },
    {
      name: 'Refined Sunflower Oil (15L Tin)',
      sku: 'OIL-SUN-15',
      description: 'Cold-filtered cooking sunflower oil bulk tin',
      category: 'Oils & Fats',
      unit: 'tin',
      purchasePrice: 22,
      sellingPrice: 29,
      taxRate: 5,
      lowStockThreshold: 10,
      initialStock: 85,
    },
    {
      name: 'Organic Cane Sugar (50kg Sack)',
      sku: 'SUG-ORG-50',
      description: 'Unbleached wholesale cane sugar',
      category: 'Grains & Staples',
      unit: 'sack',
      purchasePrice: 34,
      sellingPrice: 44,
      taxRate: 5,
      lowStockThreshold: 12,
      initialStock: 60,
    },
    {
      name: 'Assam Black Tea Carton (24x500g)',
      sku: 'TEA-ASM-24',
      description: 'Master carton of 24 retail tea packs',
      category: 'Beverages',
      unit: 'carton',
      purchasePrice: 45,
      sellingPrice: 60,
      taxRate: 12,
      lowStockThreshold: 8,
      initialStock: 40,
    },
    {
      name: 'Whole Wheat Flour (20kg Bag)',
      sku: 'FLR-WHT-20',
      description: 'Stone-milled whole wheat flour',
      category: 'Grains & Staples',
      unit: 'bag',
      purchasePrice: 14,
      sellingPrice: 19,
      taxRate: 0,
      lowStockThreshold: 20,
      initialStock: 18, // Intentionally below threshold so admin sees low-stock alert immediately
    },
  ];

  for (const p of productSeeds) {
    const product = await Product.create({
      name: p.name,
      sku: p.sku,
      description: p.description,
      category: p.category,
      unit: p.unit,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      taxRate: p.taxRate,
      lowStockThreshold: p.lowStockThreshold,
      isActive: true,
    });

    await Inventory.create({
      productId: product._id,
      warehouseId: 'MAIN',
      physicalQuantity: p.initialStock,
      reservedQuantity: 0,
    });

    await StockMovement.create({
      productId: product._id,
      movementType: 'opening_stock',
      quantity: p.initialStock,
      physicalDelta: p.initialStock,
      reservedDelta: 0,
      previousPhysical: 0,
      newPhysical: p.initialStock,
      previousReserved: 0,
      newReserved: 0,
      referenceType: 'Product',
      referenceId: product._id,
      referenceNumber: product.sku,
      performedBy: admin._id,
      notes: 'Seed opening stock',
    });
  }

  // 2 Suppliers
  await Supplier.insertMany([
    {
      businessName: 'Golden Harvest Agro Mills',
      contactName: 'Suresh Menon',
      phone: '+1-555-0301',
      email: 'orders@goldenharvest.local',
      address: '100 Industrial Grain Park, Houston, TX 77010',
      taxId: 'SUP-TAX-101',
      isActive: true,
    },
    {
      businessName: 'Pacific Beverages & Oils Co.',
      contactName: 'Laura Chen',
      phone: '+1-555-0302',
      email: 'supply@pacificbevoil.local',
      address: '450 Port Logistics Blvd, Galveston, TX 77550',
      taxId: 'SUP-TAX-102',
      isActive: true,
    },
  ]);

  console.log('[Seed] Seeded 1 admin, 2 salesmen, 5 customers, 5 products with inventory, and 2 suppliers.');
}

async function run() {
  try {
    await connectDB();
    await seedDatabase();
  } finally {
    await disconnectDB();
  }
}

if (require.main === module) {
  run()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}
