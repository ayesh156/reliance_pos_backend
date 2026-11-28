import 'dotenv/config';
import { PrismaClient, Role, CustomerType, OrderSource, OrderStatus, ChequeStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/**
 * Returns a Date anchored in Asia/Colombo (+05:30) offset by `daysAgo` at a given HH:mm:ss.
 */
function colomboDate(daysAgo: number, timeStr = '11:30:00'): Date {
  const nowColombo = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const target = new Date(nowColombo.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  const yyyy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(target.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T${timeStr}+05:30`);
}

async function main() {
  console.log('🌱 Seeding Reliance Retail POS Database (Idempotent Mode)...');

  // ----------------------------------------------------
  // 1. SEED USERS (SUPER_ADMIN, ADMIN, CASHIER)
  // ----------------------------------------------------
  const superAdminPass = await bcrypt.hash('Admin@123', 10);
  const adminPass = await bcrypt.hash('12345678', 10);
  const cashierPass = await bcrypt.hash('Cashier@12345', 10);

  const superAdmin = await prisma.user.upsert({
    where: { email: 'ayesh@gmail.com' },
    update: {
      name: 'Ayesh Chathuranga',
      role: Role.SUPER_ADMIN,
      password: superAdminPass,
      active: true,
    },
    create: {
      name: 'Ayesh Chathuranga',
      email: 'ayesh@gmail.com',
      phone: '0711350123',
      password: superAdminPass,
      role: Role.SUPER_ADMIN,
      active: true,
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'ravindra@gmail.com' },
    update: {
      name: 'Ravindra',
      role: Role.ADMIN,
      password: adminPass,
      active: true,
    },
    create: {
      name: 'Ravindra',
      email: 'ravindra@gmail.com',
      phone: '0412268739',
      password: adminPass,
      role: Role.ADMIN,
      active: true,
    },
  });

  const cashierUser = await prisma.user.upsert({
    where: { email: 'cashier@reliance.lk' },
    update: {
      name: 'POS Cashier',
      role: Role.CASHIER,
      password: cashierPass,
      active: true,
      permissions: JSON.stringify(['pos', 'invoices', 'products', 'categories', 'brands', 'customers', 'reports']),
    },
    create: {
      name: 'POS Cashier',
      email: 'cashier@reliance.lk',
      phone: '0770000111',
      password: cashierPass,
      role: Role.CASHIER,
      active: true,
      permissions: JSON.stringify(['pos', 'invoices', 'products', 'categories', 'brands', 'customers', 'reports']),
    },
  });
  console.log(`✅ Users Ready: ${superAdmin.email}, ${adminUser.email}, ${cashierUser.email}`);

  // ----------------------------------------------------
  // 2. SEED 5 CATEGORIES
  // ----------------------------------------------------
  const categoryDefs = [
    { name: "Men's Wear", slug: 'mens-wear', description: 'Shirts, trousers, and casual wear for men' },
    { name: 'Denim Collection', slug: 'denim-collection', description: 'Stretch jeans, cargo denim, and joggers' },
    { name: 'Casual T-Shirts', slug: 'casual-tshirts', description: 'Heavyweight cotton crew-neck and polo tees' },
    { name: 'Indian Fashion', slug: 'indian-fashion', description: 'Imported Indian kurtas, ethnic shirts, and tops' },
    { name: 'Accessories', slug: 'accessories', description: 'Belts, caps, and retail garment accessories' },
  ];

  const categoriesBySlug: Record<string, { id: number; name: string }> = {};
  for (const cat of categoryDefs) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, status: 'active', isActive: true },
      create: { ...cat, status: 'active', isActive: true },
    });
    categoriesBySlug[cat.slug] = saved;
  }
  console.log('✅ 5 Categories Seeded');

  // ----------------------------------------------------
  // 3. SEED 5 BRANDS
  // ----------------------------------------------------
  const brandDefs = [
    { name: 'Reliance', slug: 'reliance', description: 'Reliance in-house signature collection' },
    { name: 'Indian Heritage', slug: 'indian-heritage', description: 'Curated Indian supplier garment line' },
    { name: 'Urban Denim', slug: 'urban-denim', description: 'Modern stretch & cargo denim brand' },
    { name: 'Classic Cotton', slug: 'classic-cotton', description: 'Essential everyday cotton tees & shirts' },
    { name: 'Vogue External', slug: 'vogue-external', description: 'External fashion & accessories supplier' },
  ];

  const brandsBySlug: Record<string, { id: number; name: string }> = {};
  for (const br of brandDefs) {
    const saved = await prisma.brand.upsert({
      where: { slug: br.slug },
      update: { name: br.name, description: br.description, isActive: true },
      create: { ...br, isActive: true },
    });
    brandsBySlug[br.slug] = saved;
  }
  console.log('✅ 5 Brands Seeded');

  // ----------------------------------------------------
  // 4. SEED STANDARD SIZES & COLORS
  // ----------------------------------------------------
  const standardSizes = [
    { name: 'FREE', order: 1 },
    { name: 'S', order: 2 },
    { name: 'M', order: 3 },
    { name: 'L', order: 4 },
    { name: 'XL', order: 5 },
    { name: '2XL', order: 6 },
    { name: '28', order: 7 },
    { name: '30', order: 8 },
    { name: '32', order: 9 },
    { name: '34', order: 10 },
    { name: '36', order: 11 },
  ];
  for (const size of standardSizes) {
    await prisma.size.upsert({
      where: { name: size.name },
      update: { order: size.order },
      create: size,
    });
  }

  const standardColors = [
    { name: 'Black', hexCode: '#000000' },
    { name: 'White', hexCode: '#FFFFFF' },
    { name: 'Navy Blue', hexCode: '#0f172a' },
    { name: 'Denim Blue', hexCode: '#1e40af' },
    { name: 'Sky Blue', hexCode: '#38bdf8' },
    { name: 'Dark Grey', hexCode: '#334155' },
    { name: 'Olive Green', hexCode: '#3f6212' },
    { name: 'Maroon', hexCode: '#881337' },
  ];
  for (const color of standardColors) {
    await prisma.color.upsert({
      where: { name: color.name },
      update: { hexCode: color.hexCode },
      create: color,
    });
  }
  console.log('✅ Sizes & Colors Seeded');

  // ----------------------------------------------------
  // 5. SEED 5 PRODUCTS (10 VARIANTS + 3-TIER PRICING + IMAGES)
  // ----------------------------------------------------
  const productDefs = [
    {
      name: 'Reliance Slim Fit Stretch Denim',
      slug: 'reliance-slim-fit-stretch-denim',
      searchKey: 'denim, jeans, stretch, slim, reliance',
      description: 'In-house manufactured slim-fit stretch denim jeans with reinforced stitching.',
      categoryId: categoriesBySlug['denim-collection'].id,
      brandId: brandsBySlug['reliance'].id,
      sourceType: 'IN_HOUSE',
      supplierName: 'Reliance In-House Workshop',
      imageUrl: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800&auto=format&fit=crop',
      variants: [
        { size: '32', color: 'Black', sku: 'RL-DNM-32-BLK', barcode: '890100000101', costPrice: 2200, displayPrice: 4500, retailPrice: 3950, stock: 35 },
        { size: '34', color: 'Denim Blue', sku: 'RL-DNM-34-BLU', barcode: '890100000102', costPrice: 2200, displayPrice: 4500, retailPrice: 3950, stock: 28 },
      ],
    },
    {
      name: 'Indian Printed Cotton Kurta Shirt',
      slug: 'indian-printed-cotton-kurta-shirt',
      searchKey: 'kurta, indian, cotton, shirt, ethnic',
      description: 'Breathable hand-printed Indian cotton kurta shirt for casual & festive wear.',
      categoryId: categoriesBySlug['indian-fashion'].id,
      brandId: brandsBySlug['indian-heritage'].id,
      sourceType: 'INDIAN',
      supplierName: 'Mumbai Apparel Exports',
      imageUrl: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800&auto=format&fit=crop',
      variants: [
        { size: 'M', color: 'White', sku: 'IH-KRT-M-WHT', barcode: '890100000201', costPrice: 1850, displayPrice: 3800, retailPrice: 3400, stock: 40 },
        { size: 'L', color: 'Maroon', sku: 'IH-KRT-L-MRN', barcode: '890100000202', costPrice: 1850, displayPrice: 3800, retailPrice: 3400, stock: 30 },
      ],
    },
    {
      name: 'Heavyweight Crew-Neck Cotton Tee',
      slug: 'heavyweight-crew-neck-cotton-tee',
      searchKey: 'tshirt, tee, crew, cotton, casual',
      description: '220 GSM combed cotton crew-neck t-shirt with pre-shrunk finish.',
      categoryId: categoriesBySlug['casual-tshirts'].id,
      brandId: brandsBySlug['classic-cotton'].id,
      sourceType: 'IN_HOUSE',
      supplierName: 'Reliance In-House Workshop',
      imageUrl: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800&auto=format&fit=crop',
      variants: [
        { size: 'M', color: 'Navy Blue', sku: 'CC-TEE-M-NVY', barcode: '890100000301', costPrice: 950, displayPrice: 2200, retailPrice: 1850, stock: 55 },
        { size: 'L', color: 'Black', sku: 'CC-TEE-L-BLK', barcode: '890100000302', costPrice: 950, displayPrice: 2200, retailPrice: 1850, stock: 48 },
      ],
    },
    {
      name: 'Urban Cargo Denim Jogger',
      slug: 'urban-cargo-denim-jogger',
      searchKey: 'cargo, jogger, denim, mens, trouser',
      description: 'Utility multi-pocket cargo denim jogger with elastic ankle cuffs.',
      categoryId: categoriesBySlug['mens-wear'].id,
      brandId: brandsBySlug['urban-denim'].id,
      sourceType: 'IN_HOUSE',
      supplierName: 'Reliance In-House Workshop',
      imageUrl: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=800&auto=format&fit=crop',
      variants: [
        { size: '30', color: 'Olive Green', sku: 'UD-CRG-30-OLV', barcode: '890100000401', costPrice: 2500, displayPrice: 4950, retailPrice: 4450, stock: 25 },
        { size: '32', color: 'Dark Grey', sku: 'UD-CRG-32-GRY', barcode: '890100000402', costPrice: 2500, displayPrice: 4950, retailPrice: 4450, stock: 22 },
      ],
    },
    {
      name: 'Premium Leather Belt & Buckle Set',
      slug: 'premium-leather-belt-buckle-set',
      searchKey: 'belt, leather, accessory, buckle',
      description: 'Genuine grain leather belt with brushed steel reversible buckle.',
      categoryId: categoriesBySlug['accessories'].id,
      brandId: brandsBySlug['vogue-external'].id,
      sourceType: 'EXTERNAL',
      supplierName: 'Colombo Fashion Traders',
      imageUrl: 'https://images.unsplash.com/photo-1624222247344-550fb60583dc?w=800&auto=format&fit=crop',
      variants: [
        { size: 'FREE', color: 'Black', sku: 'VG-BLT-FR-BLK', barcode: '890100000501', costPrice: 800, displayPrice: 1950, retailPrice: 1650, stock: 60 },
        { size: 'FREE', color: 'Dark Grey', sku: 'VG-BLT-FR-GRY', barcode: '890100000502', costPrice: 800, displayPrice: 1950, retailPrice: 1650, stock: 45 },
      ],
    },
  ];

  const variantsBySku: Record<string, { id: number; productId: number; costPrice: number; displayPrice: number; retailPrice: number }> = {};

  for (const prod of productDefs) {
    const savedProd = await prisma.product.upsert({
      where: { slug: prod.slug },
      update: {
        name: prod.name,
        searchKey: prod.searchKey,
        description: prod.description,
        categoryId: prod.categoryId,
        brandId: prod.brandId,
        sourceType: prod.sourceType,
        supplierName: prod.supplierName,
        isActive: true,
      },
      create: {
        name: prod.name,
        slug: prod.slug,
        searchKey: prod.searchKey,
        description: prod.description,
        categoryId: prod.categoryId,
        brandId: prod.brandId,
        sourceType: prod.sourceType,
        supplierName: prod.supplierName,
        isActive: true,
      },
    });

    // Ensure at least 1 primary WEB image exists for this product
    const existingImg = await prisma.productImage.findFirst({
      where: { productId: savedProd.id },
    });
    if (!existingImg) {
      await prisma.productImage.create({
        data: {
          productId: savedProd.id,
          imageUrl: prod.imageUrl,
          order: 0,
          isWebImage: true,
          tag: 'WEB',
        },
      });
    }

    for (const v of prod.variants) {
      const savedVar = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {
          productId: savedProd.id,
          size: v.size,
          color: v.color,
          barcode: v.barcode,
          costPrice: v.costPrice,
          displayPrice: v.displayPrice,
          retailPrice: v.retailPrice,
          wholesalePrice: v.retailPrice,
          comparePrice: v.displayPrice,
          stock: v.stock,
        },
        create: {
          productId: savedProd.id,
          size: v.size,
          color: v.color,
          sku: v.sku,
          barcode: v.barcode,
          costPrice: v.costPrice,
          displayPrice: v.displayPrice,
          retailPrice: v.retailPrice,
          wholesalePrice: v.retailPrice,
          comparePrice: v.displayPrice,
          stock: v.stock,
        },
      });
      variantsBySku[v.sku] = {
        id: savedVar.id,
        productId: savedProd.id,
        costPrice: v.costPrice,
        displayPrice: v.displayPrice,
        retailPrice: v.retailPrice,
      };
    }
  }
  console.log('✅ 5 Products (10 Variants + Sample Images) Seeded');

  // ----------------------------------------------------
  // 6. SEED 5 CUSTOMERS
  // ----------------------------------------------------
  // Clean up legacy dummy walk-in customer (0000000000) non-destructively
  await prisma.order.updateMany({
    where: {
      OR: [
        { customerPhone: '0000000000' },
        { customerName: { contains: 'Walk-in Customer (' } },
      ],
    },
    data: {
      customerId: null,
      customerName: 'Walk-in Customer',
      customerPhone: null,
    },
  });
  await prisma.customer.deleteMany({
    where: { phone: '0000000000' },
  });

  const customerDefs = [
    {
      phone: '0746789012',
      name: 'Ruwan Bandara',
      email: 'ruwan.bandara@gmail.com',
      address: 'No. 12, Peradeniya Road',
      city: 'Kandy',
      nic: '199134567890',
      creditLimit: 30000,
      outstandingBalance: 0,
      notes: 'Regular retail customer',
    },
    {
      phone: '0772345678',
      name: 'Kasun Perera',
      email: 'kasun.perera@gmail.com',
      address: 'No. 45, Beach Road',
      city: 'Matara',
      nic: '199212345678',
      creditLimit: 50000,
      outstandingBalance: 0,
      notes: 'Regular retail customer',
    },
    {
      phone: '0713456789',
      name: 'Nimal Jayawardena',
      email: 'nimal.j@gmail.com',
      address: 'No. 18, Fort Street',
      city: 'Galle',
      nic: '881234567V',
      creditLimit: 40000,
      outstandingBalance: 5300, // Matches INV-POS-1003 unpaid due (8300 - 3000)
      notes: 'Approved retail credit customer',
    },
    {
      phone: '0764567890',
      name: 'Dilshan Fernando',
      email: 'dilshan.f@gmail.com',
      address: 'No. 102, Galle Road',
      city: 'Colombo',
      nic: '199523456789',
      creditLimit: 35000,
      outstandingBalance: 0,
      notes: 'Cheque & split payment retail customer',
    },
    {
      phone: '0755678901',
      name: 'Saman Kumara',
      email: 'saman.k@gmail.com',
      address: 'Main Street, Hakmana',
      city: 'Hakmana',
      nic: '902345678V',
      creditLimit: 25000,
      outstandingBalance: 0,
      notes: 'Retail customer with return exchange history',
    },
  ];

  const customersByPhone: Record<string, { id: number; name: string; phone: string }> = {};
  for (const cust of customerDefs) {
    const saved = await prisma.customer.upsert({
      where: { phone: cust.phone },
      update: {
        name: cust.name,
        email: cust.email,
        address: cust.address,
        city: cust.city,
        nic: cust.nic,
        creditLimit: cust.creditLimit,
        outstandingBalance: cust.outstandingBalance,
        notes: cust.notes,
        isActive: true,
      },
      create: {
        type: CustomerType.RETAIL,
        ...cust,
        isActive: true,
      },
    });
    customersByPhone[cust.phone] = saved;
  }
  console.log('✅ 5 Retail Customers Seeded');

  // ----------------------------------------------------
  // 7. SEED 5 INVOICES + 1 RECEIPT + 1 RETURN INVENTORY ENTRY
  // ----------------------------------------------------
  const todayAt10 = colomboDate(0, '10:15:00');
  const todayAt14 = colomboDate(0, '14:10:00');
  const yesterday = colomboDate(1, '16:20:00');
  const threeDaysAgo = colomboDate(3, '11:45:00');
  const fiveDaysAgo = colomboDate(5, '15:05:00');
  const chequeMaturity = colomboDate(-7, '09:00:00'); // +7 days in future

  // Invoice 1 (Today - Full Cash + Normal Item Discount)
  // Items: 1x RL-DNM-32-BLK (Disp 4500, Sale 3950) + 1x CC-TEE-M-NVY (Disp 2200, Sale 1850)
  // GrossDisplay = 6700, NormalDisc = 550 + 350 = 900, Subtotal = 5800, BillDisc = 0, Total = 5800
  if (!(await prisma.order.findUnique({ where: { invoiceNumber: 'INV-POS-1001' } }))) {
    const v1 = variantsBySku['RL-DNM-32-BLK'];
    const v2 = variantsBySku['CC-TEE-M-NVY'];
    await prisma.order.create({
      data: {
        invoiceNumber: 'INV-POS-1001',
        source: OrderSource.POS_RETAIL,
        userId: cashierUser.id,
        customerId: null,
        customerName: 'Walk-in Customer',
        customerPhone: null,
        grossDisplayTotal: 6700,
        totalNormalDiscount: 900,
        subtotal: 5800,
        billDiscount: 0,
        discount: 0,
        discountType: 'AMOUNT',
        discountValue: 0,
        totalAmount: 5800,
        paidAmount: 5800,
        status: OrderStatus.PAID,
        paymentMethod: 'CASH',
        createdAt: todayAt10,
        updatedAt: todayAt10,
        items: {
          create: [
            {
              variantId: v1.id,
              quantity: 1,
              displayPrice: 4500,
              salePrice: 3950,
              normalDiscount: 550,
              unitPrice: 3950,
              price: 3950,
            },
            {
              variantId: v2.id,
              quantity: 1,
              displayPrice: 2200,
              salePrice: 1850,
              normalDiscount: 350,
              unitPrice: 1850,
              price: 1850,
            },
          ],
        },
        payments: {
          create: [{ amount: 5800, method: 'CASH', reference: 'Counter Cash', createdAt: todayAt10 }],
        },
      },
    });
  }

  // Invoice 2 (Today - Card + Normal Item Discount + 5% Extra Bill Discount + CustomerReceipt)
  // Items: 2x IH-KRT-M-WHT (Disp 3800, Sale 3400) -> GrossDisplay 7600, NormalDisc 800, Subtotal 6800
  // Extra Bill Discount: 5% of 6800 = 340 -> Net Total = 6460, Paid = 6460 via CARD
  if (!(await prisma.order.findUnique({ where: { invoiceNumber: 'INV-POS-1002' } }))) {
    const v1 = variantsBySku['IH-KRT-M-WHT'];
    const kasun = customersByPhone['0772345678'];
    const receipt = await prisma.customerReceipt.upsert({
      where: { receiptNumber: 'REC-POS-0001' },
      update: {},
      create: {
        receiptNumber: 'REC-POS-0001',
        customerId: kasun.id,
        totalAmount: 6460,
        paymentMethod: 'CARD',
        reference: 'VISA POS #8842',
        receiptDate: todayAt14,
        notes: 'Instant Card Settlement for INV-POS-1002',
      },
    });

    await prisma.order.create({
      data: {
        invoiceNumber: 'INV-POS-1002',
        source: OrderSource.POS_RETAIL,
        userId: adminUser.id,
        customerId: kasun.id,
        customerName: kasun.name,
        customerPhone: kasun.phone,
        grossDisplayTotal: 7600,
        totalNormalDiscount: 800,
        subtotal: 6800,
        billDiscount: 340,
        discount: 340,
        discountType: 'PERCENT',
        discountValue: 5,
        totalAmount: 6460,
        paidAmount: 6460,
        status: OrderStatus.PAID,
        paymentMethod: 'CARD',
        createdAt: todayAt14,
        updatedAt: todayAt14,
        items: {
          create: [
            {
              variantId: v1.id,
              quantity: 2,
              displayPrice: 3800,
              salePrice: 3400,
              normalDiscount: 400,
              unitPrice: 3400,
              price: 6800,
            },
          ],
        },
        payments: {
          create: [
            {
              amount: 6460,
              method: 'CARD',
              reference: 'VISA POS #8842',
              customerReceiptId: receipt.id,
              createdAt: todayAt14,
            },
          ],
        },
      },
    });
  }

  // Invoice 3 (Yesterday - Partial Cash + Customer Credit Due)
  // Items: 1x UD-CRG-30-OLV (Disp 4950, Sale 4450) + 1x RL-DNM-34-BLU (Disp 4500, Sale 3950)
  // GrossDisplay = 9450, NormalDisc = 900, Subtotal = 8400, BillDisc = 100 (Rs.), Total = 8300
  // Paid = 3000 (CASH), Credit Due = 5300 (synced to Nimal Jayawardena)
  if (!(await prisma.order.findUnique({ where: { invoiceNumber: 'INV-POS-1003' } }))) {
    const v1 = variantsBySku['UD-CRG-30-OLV'];
    const v2 = variantsBySku['RL-DNM-34-BLU'];
    const nimal = customersByPhone['0713456789'];
    await prisma.order.create({
      data: {
        invoiceNumber: 'INV-POS-1003',
        source: OrderSource.POS_RETAIL,
        userId: cashierUser.id,
        customerId: nimal.id,
        customerName: nimal.name,
        customerPhone: nimal.phone,
        grossDisplayTotal: 9450,
        totalNormalDiscount: 1050,
        subtotal: 8400,
        billDiscount: 100,
        discount: 100,
        discountType: 'AMOUNT',
        discountValue: 100,
        totalAmount: 8300,
        paidAmount: 3000,
        status: OrderStatus.PROCESSING,
        paymentMethod: 'CREDIT',
        createdAt: yesterday,
        updatedAt: yesterday,
        items: {
          create: [
            {
              variantId: v1.id,
              quantity: 1,
              displayPrice: 4950,
              salePrice: 4450,
              normalDiscount: 500,
              unitPrice: 4450,
              price: 4450,
            },
            {
              variantId: v2.id,
              quantity: 1,
              displayPrice: 4500,
              salePrice: 3950,
              normalDiscount: 550,
              unitPrice: 3950,
              price: 3950,
            },
          ],
        },
        payments: {
          create: [{ amount: 3000, method: 'CASH', reference: 'Partial Cash Deposit', createdAt: yesterday }],
        },
      },
    });
  }

  // Invoice 4 (3 Days Ago - Split Payment: Cash + Post-Dated Pending Cheque)
  // Items: 2x UD-CRG-32-GRY (Disp 4950, Sale 4450) + 1x VG-BLT-FR-BLK (Disp 1950, Sale 1650)
  // GrossDisplay = 11850, NormalDisc = 1300, Subtotal = 10550, BillDisc = 0, Total = 10550
  // Paid = 10550 (2550 CASH + 8000 PENDING CHEQUE maturing in 7 days)
  if (!(await prisma.order.findUnique({ where: { invoiceNumber: 'INV-POS-1004' } }))) {
    const v1 = variantsBySku['UD-CRG-32-GRY'];
    const v2 = variantsBySku['VG-BLT-FR-BLK'];
    const dilshan = customersByPhone['0764567890'];
    await prisma.order.create({
      data: {
        invoiceNumber: 'INV-POS-1004',
        source: OrderSource.POS_RETAIL,
        userId: superAdmin.id,
        customerId: dilshan.id,
        customerName: dilshan.name,
        customerPhone: dilshan.phone,
        grossDisplayTotal: 11850,
        totalNormalDiscount: 1300,
        subtotal: 10550,
        billDiscount: 0,
        discount: 0,
        discountType: 'AMOUNT',
        discountValue: 0,
        totalAmount: 10550,
        paidAmount: 10550,
        status: OrderStatus.PAID,
        paymentMethod: 'CHEQUE',
        notes: JSON.stringify({
          userNotes: 'Split Cash + Post-Dated Cheque',
          splitPayments: [
            { method: 'CASH', amount: 2550 },
            { method: 'CHEQUE', amount: 8000, chequeNumber: '445890', bankName: 'Commercial Bank - Matara', chequeDate: chequeMaturity.toISOString().split('T')[0] },
          ],
          cheques: [
            { chequeNumber: '445890', bankName: 'Commercial Bank - Matara', chequeDate: chequeMaturity.toISOString().split('T')[0], amount: 8000 },
          ],
        }),
        createdAt: threeDaysAgo,
        updatedAt: threeDaysAgo,
        items: {
          create: [
            {
              variantId: v1.id,
              quantity: 2,
              displayPrice: 4950,
              salePrice: 4450,
              normalDiscount: 500,
              unitPrice: 4450,
              price: 8900,
            },
            {
              variantId: v2.id,
              quantity: 1,
              displayPrice: 1950,
              salePrice: 1650,
              normalDiscount: 300,
              unitPrice: 1650,
              price: 1650,
            },
          ],
        },
        payments: {
          create: [
            { amount: 2550, method: 'CASH', reference: 'Split Cash', createdAt: threeDaysAgo },
            {
              amount: 8000,
              method: 'CHEQUE',
              reference: 'Cheque #445890 (Commercial Bank - Matara)',
              chequeDate: chequeMaturity,
              chequeStatus: ChequeStatus.PENDING,
              createdAt: threeDaysAgo,
            },
          ],
        },
      },
    });
  }

  // Invoice 5 (5 Days Ago - Sale + 1 Returned Line Item + ReturnInventoryItem)
  // Sale: 2x CC-TEE-L-BLK (Disp 2200, Sale 1850 = 3700)
  // Return: 1x VG-BLT-FR-GRY (Sale 1650, isReturn: true -> -1650)
  // Net Total = 2050, Paid = 2050 (CASH)
  if (!(await prisma.order.findUnique({ where: { invoiceNumber: 'INV-POS-1005' } }))) {
    const vSale = variantsBySku['CC-TEE-L-BLK'];
    const vRet = variantsBySku['VG-BLT-FR-GRY'];
    const saman = customersByPhone['0755678901'];
    const inv5 = await prisma.order.create({
      data: {
        invoiceNumber: 'INV-POS-1005',
        source: OrderSource.POS_RETAIL,
        userId: adminUser.id,
        customerId: saman.id,
        customerName: saman.name,
        customerPhone: saman.phone,
        grossDisplayTotal: 4400,
        totalNormalDiscount: 700,
        subtotal: 3700,
        billDiscount: 0,
        discount: 0,
        discountType: 'AMOUNT',
        discountValue: 0,
        totalAmount: 2050,
        paidAmount: 2050,
        status: OrderStatus.PAID,
        paymentMethod: 'CASH',
        notes: JSON.stringify({
          userNotes: 'Exchange with 1 belt return',
          returns: [
            {
              returnId: 'RET-POS-1005-1',
              returnDate: fiveDaysAgo.toISOString(),
              returnedItems: [
                {
                  variantId: vRet.id,
                  productId: vRet.productId,
                  productName: 'Premium Leather Belt & Buckle Set',
                  variantName: 'FREE / Dark Grey',
                  sku: 'VG-BLT-FR-GRY',
                  returnQty: 1,
                  unitPrice: 1650,
                  amount: 1650,
                },
              ],
              totalReturnRefund: 1650,
              reason: 'UNSOLD',
              recordedBy: 'Ravindra',
            },
          ],
        }),
        createdAt: fiveDaysAgo,
        updatedAt: fiveDaysAgo,
        items: {
          create: [
            {
              variantId: vSale.id,
              quantity: 2,
              displayPrice: 2200,
              salePrice: 1850,
              normalDiscount: 350,
              unitPrice: 1850,
              price: 3700,
            },
            {
              variantId: vRet.id,
              quantity: 1,
              displayPrice: 1950,
              salePrice: 1650,
              normalDiscount: 300,
              unitPrice: 1650,
              price: -1650,
              isReturn: true,
              returnReason: 'UNSOLD',
              restockedToMain: false,
            },
          ],
        },
        payments: {
          create: [{ amount: 2050, method: 'CASH', reference: 'Exchange Balance Cash', createdAt: fiveDaysAgo }],
        },
      },
      include: { items: true },
    });

    const retOrderItem = inv5.items.find((i) => i.isReturn);
    if (retOrderItem) {
      await prisma.returnInventoryItem.create({
        data: {
          orderId: inv5.id,
          orderItemId: retOrderItem.id,
          productId: vRet.productId,
          variantId: vRet.id,
          quantity: 1,
          restockedQty: 0,
          reason: 'UNSOLD',
          status: 'IN_RETURN_STOCK',
          notes: 'Seeded retail counter return from INV-POS-1005',
          createdAt: fiveDaysAgo,
        },
      });
    }
  }
  console.log('✅ 5 Invoices, 1 CustomerReceipt & 1 ReturnInventoryItem Seeded');

  // ----------------------------------------------------
  // 8. SEED SHOP SETTINGS
  // ----------------------------------------------------
  const settings = [
    { key: 'STORE_NAME', value: 'Reliance Retail POS' },
    { key: 'STORE_PHONE', value: '041-2268739 / 071-1350123' },
    { key: 'STORE_ADDRESS', value: 'Mawarala Road, Makandura, Matara, Sri Lanka' },
    { key: 'STORE_WEBSITE', value: 'pos.relianceapparel.lk' },
    { key: 'CURRENCY_SYMBOL', value: 'Rs.' },
    { key: 'RECEIPT_HEADER', value: 'RELIANCE RETAIL POS' },
    { key: 'RECEIPT_FOOTER', value: 'Thank you for shopping with Reliance!' },
    { key: 'THERMAL_PAPER_WIDTH', value: '80mm' },
  ];

  for (const s of settings) {
    await prisma.storefrontSetting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
  }
  console.log('✅ Shop Settings Seeded');
  console.log('🎉 Reliance Retail POS Seeding Completed Successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding Fatal Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
