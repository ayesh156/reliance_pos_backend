import { prisma } from '../lib/prisma.ts';
import { HttpException } from '../middleware/error.middleware.ts';
import { parseOrderStructuredNotes } from './order.service.ts';
import { PaymentService } from './payment.service.ts';
import { OrderStatus } from '@prisma/client';

export type ReportPreset = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'next_year' | 'custom';
export type ReportModule =
  | 'sales'
  | 'returns'
  | 'inventory'
  | 'products'
  | 'audit'
  | 'cheques';

export interface DateFilterResult {
  startDate: Date;
  endDate: Date;
  preset: ReportPreset;
  presetLabel: string;
}

/**
 * Safely parses input date strings supporting YYYY-MM-DD, UTC ISO, and Local ISO formats.
 * Normalizes start to 00:00:00.000 and end to 23:59:59.999.
 */
function parseBoundaryDate(raw?: string | null, isEnd: boolean = false): Date | null {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  const str = raw.trim();

  // 1. Check for pure calendar date YYYY-MM-DD in Sri Lanka timezone (+05:30) to avoid timezone shifts
  const ymdMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (ymdMatch) {
    const yr = ymdMatch[1];
    const mo = ymdMatch[2].padStart(2, '0');
    const dy = ymdMatch[3].padStart(2, '0');
    const time = isEnd ? '23:59:59.999' : '00:00:00.000';
    const d = new Date(`${yr}-${mo}-${dy}T${time}+05:30`);
    return isNaN(d.getTime()) ? null : d;
  }

  // 2. Parse general ISO or timestamp strings
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;

  if (isEnd) {
    parsed.setHours(23, 59, 59, 999);
  } else {
    parsed.setHours(0, 0, 0, 0);
  }
  return parsed;
}

/**
 * Defensive Date Boundary Normalization & Security Safeguard:
 * - Parses startDate and endDate query parameters safely (handling UTC and Local ISO strings).
 * - Normalizes start to 00:00:00.000 beginning of day and end to 23:59:59.999 end of day.
 * - Auto-swaps if startDate > endDate or clamps if needed without throwing 400/500 errors.
 * - Defaults safely to the current calendar month if dates are missing, undefined, or invalid without crashing.
 * - Clamps excessive custom date ranges to 366 days defensively instead of throwing errors.
 */
export function resolveDateFilter(params: {
  preset?: string;
  startDate?: string;
  endDate?: string;
  from?: string;
  to?: string;
}): DateFilterResult {
  const now = new Date();
  const rawPreset = (params.preset || '').toLowerCase();
  const rawStartDate = params.startDate || params.from;
  const rawEndDate = params.endDate || params.to;

  if (rawPreset === 'daily') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const startStr = start.toISOString().split('T')[0];
    return {
      startDate: start,
      endDate: end,
      preset: 'daily',
      presetLabel: `Today (${startStr})`,
    };
  }

  if (rawPreset === 'weekly') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const start = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];
    return {
      startDate: start,
      endDate: end,
      preset: 'weekly',
      presetLabel: `This Week (${startStr} to ${endStr})`,
    };
  }

  if (rawPreset === 'yearly') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];
    return {
      startDate: start,
      endDate: end,
      preset: 'yearly',
      presetLabel: `Year ${now.getFullYear()} (${startStr} to ${endStr})`,
    };
  }

  if (rawPreset === 'next_year') {
    const nextYear = now.getFullYear() + 1;
    const start = new Date(nextYear, 0, 1, 0, 0, 0, 0);
    const end = new Date(nextYear, 11, 31, 23, 59, 59, 999);
    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];
    return {
      startDate: start,
      endDate: end,
      preset: 'next_year',
      presetLabel: `Next Year ${nextYear} (${startStr} to ${endStr})`,
    };
  }

  if (rawPreset === 'custom' || rawStartDate || rawEndDate) {
    let parsedStart = parseBoundaryDate(rawStartDate, false);
    let parsedEnd = parseBoundaryDate(rawEndDate, true);

    // Single-date selection handling: if only one boundary provided, set end = start or start = end
    if (parsedStart && !parsedEnd) {
      parsedEnd = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 23, 59, 59, 999);
    } else if (!parsedStart && parsedEnd) {
      parsedStart = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 0, 0, 0, 0);
    }

    // Fallback: If both dates missing or invalid, default safely to current calendar month
    if (!parsedStart || !parsedEnd || isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
      const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      const startStr = defaultStart.toISOString().split('T')[0];
      const endStr = defaultEnd.toISOString().split('T')[0];
      return {
        startDate: defaultStart,
        endDate: defaultEnd,
        preset: 'monthly',
        presetLabel: `${startStr} to ${endStr}`,
      };
    }

    // Safe Guard: If start > end, swap them instead of throwing 400/500 errors
    if (parsedStart.getTime() > parsedEnd.getTime()) {
      const tempTime = parsedStart.getTime();
      parsedStart = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 0, 0, 0, 0);
      const tempDate = new Date(tempTime);
      parsedEnd = new Date(tempDate.getFullYear(), tempDate.getMonth(), tempDate.getDate(), 23, 59, 59, 999);
    }

    // DoS Safeguard: Clamping max range to 366 days defensively without crashing
    const MAX_DAYS = 366;
    const diffDays = (parsedEnd.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > MAX_DAYS) {
      parsedEnd = new Date(parsedStart.getTime() + MAX_DAYS * 24 * 60 * 60 * 1000);
      parsedEnd.setHours(23, 59, 59, 999);
    }

    const startStr = parsedStart.toISOString().split('T')[0];
    const endStr = parsedEnd.toISOString().split('T')[0];
    return {
      startDate: parsedStart,
      endDate: parsedEnd,
      preset: 'custom',
      presetLabel: `${startStr} to ${endStr}`,
    };
  }

  // Default: 'monthly' (1st of month to end of current month)
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const startStr = start.toISOString().split('T')[0];
  const endStr = end.toISOString().split('T')[0];
  const monthName = start.toLocaleString('default', { month: 'long' });
  return {
    startDate: start,
    endDate: end,
    preset: 'monthly',
    presetLabel: `${monthName} ${now.getFullYear()} (${startStr} to ${endStr})`,
  };
}

export class ReportService {
  /**
   * 1. SALES & INVOICES REPORT
   * Aggregates gross revenue, discounts, net sales, paid amounts, credit/debt accumulation,
   * and payment method splits across POS retail, wholesale, and ecommerce orders.
   */
  async getSalesReport(dateFilter: DateFilterResult, repUserId?: number) {
    const { startDate, endDate } = dateFilter;

    // Trigger automated reconciliation of matured post-dated cheques before calculating sales & collections
    try {
      await PaymentService.reconcileMaturedCheques();
    } catch (err) {
      console.error('[ReportService.getSalesReport] Warning: reconcileMaturedCheques failed:', err);
    }

    // Use strictly indexed createdAt & status filters (with standardized repUserId filter matching created/assigned rep)
    // Accrual Revenue Standard: Includes ALL non-cancelled invoices regardless of payment method (CASH, CHEQUE, CREDIT, CARD, BANK_TRANSFER).
    const whereClause: any = {
      createdAt: { gte: startDate, lte: endDate },
      status: { not: OrderStatus.CANCELLED },
    };
    if (repUserId && !isNaN(Number(repUserId)) && Number(repUserId) > 0) {
      whereClause.userId = Number(repUserId);
    }

    const orders = await prisma.order.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true, address: true, city: true } },
        items: {
          select: {
            id: true,
            variantId: true,
            quantity: true,
            price: true,
            isReturn: true,
            variant: {
              select: {
                id: true,
                size: true,
                color: true,
                sku: true,
                costPrice: true,
                retailPrice: true,
                wholesalePrice: true,
                product: { select: { id: true, name: true } },
              },
            },
          },
        },
        payments: {
          select: { id: true, method: true, amount: true },
        },
        user: { select: { id: true, name: true, role: true } },
      },
    });

    // ── 1. Accrual Returns & Adjustments Pre-scan ──
    // Query orders that logged return activity during this date range (including returns against prior-period invoices)
    const returnWhereClause: any = {
      notes: { contains: 'returns' },
      updatedAt: { gte: startDate, lte: endDate },
      status: { not: OrderStatus.CANCELLED },
    };
    if (repUserId && !isNaN(Number(repUserId)) && Number(repUserId) > 0) {
      returnWhereClause.userId = Number(repUserId);
    }
    const returnActivityOrders = await prisma.order.findMany({
      where: returnWhereClause,
      select: {
        id: true,
        notes: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    // Track processed return events by ID to avoid duplicate counting across queries
    const seenReturnIds = new Set<string>();
    let periodReturnsTotal = 0;
    const returnedUnitsByVariant: Record<number, number> = {};

    const processReturnNotes = (orderId: number, notes?: string | null, fallbackDate?: Date) => {
      if (!notes || !notes.includes('returns')) return;
      const parsed = parseOrderStructuredNotes(notes);
      if (Array.isArray(parsed.returns)) {
        for (const ret of parsed.returns) {
          const retId = ret.returnId || `${orderId}-${ret.returnDate}`;
          if (seenReturnIds.has(retId)) continue;
          const retDate = new Date(ret.returnDate || fallbackDate || new Date());
          if (!isNaN(retDate.getTime()) && retDate >= startDate && retDate <= endDate) {
            seenReturnIds.add(retId);
            periodReturnsTotal += Number(ret.totalReturnRefund || 0);
            for (const rit of (ret.returnedItems || [])) {
              const vId = Number(rit.variantId);
              const q = Number(rit.returnQty || 0);
              if (vId && q > 0) {
                returnedUnitsByVariant[vId] = (returnedUnitsByVariant[vId] || 0) + q;
              }
            }
          }
        }
      }
    };

    // Scan returns from return activity orders and current period orders
    for (const rOrder of returnActivityOrders) {
      processReturnNotes(rOrder.id, rOrder.notes, rOrder.updatedAt || rOrder.createdAt);
    }
    for (const order of orders) {
      processReturnNotes(order.id, order.notes, order.updatedAt || order.createdAt);
    }

    let grossRevenue = 0;
    let totalDiscount = 0;
    let grossBilledSales = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let periodReturnBillsTotal = 0;

    const variantGrossSoldUnits: Record<number, number> = {};
    const variantUnitCostMap: Record<number, number> = {};

    const paymentSplit: Record<string, { count: number; amount: number }> = {
      CASH: { count: 0, amount: 0 },
      CARD: { count: 0, amount: 0 },
      CHEQUE: { count: 0, amount: 0 },
      CREDIT: { count: 0, amount: 0 },
      OTHER: { count: 0, amount: 0 },
    };

    const tableItems = orders.map((order) => {
      const isReturnBill = Boolean(order.isReturnBill || Number(order.totalAmount || 0) < 0);
      const sub = Number(order.subtotal || order.totalAmount + (order.discount || 0));
      const disc = Number(order.discount || 0);
      const total = Number(order.totalAmount || 0);
      const paid = Number(order.paidAmount || 0);
      const due = Math.max(0, Math.round((total - paid) * 100) / 100);

      grossRevenue += sub;
      totalDiscount += disc;
      totalPaid += paid;
      totalDue += due;

      if (isReturnBill) {
        // Dedicated Return Bill / Credit Note created in this period
        const returnVal = Math.abs(total);
        periodReturnBillsTotal += returnVal;
        for (const it of (order.items || [])) {
          const vId = Number(it.variantId || it.variant?.id);
          const q = Math.abs(Number(it.quantity || 0));
          if (vId && q > 0) {
            returnedUnitsByVariant[vId] = (returnedUnitsByVariant[vId] || 0) + q;
          }
        }
      } else {
        // Standard Billed Sales Order (Wholesale or Retail)
        const parsed = parseOrderStructuredNotes(order.notes);
        const originalBilled = parsed.originalTotalAmount !== undefined ? Number(parsed.originalTotalAmount) : total;
        grossBilledSales += originalBilled;

        // Tally sold units for COGS (excluding line items flagged as isReturn or negative qty; strictly uses costPrice, never selling price)
        for (const it of (order.items || [])) {
          const vId = Number(it.variantId || it.variant?.id);
          const qty = Number(it.quantity || 0);
          if (it.isReturn || qty < 0) {
            if (vId && qty !== 0) {
              returnedUnitsByVariant[vId] = (returnedUnitsByVariant[vId] || 0) + Math.abs(qty);
            }
          } else if (vId && qty > 0) {
            variantGrossSoldUnits[vId] = (variantGrossSoldUnits[vId] || 0) + qty;
            // Strictly resolve unit cost from costPrice (never fallback to retailPrice/wholesalePrice/price)
            variantUnitCostMap[vId] = Number(it.variant?.costPrice ?? 0);
          }
        }
      }

      const rawMethod = (order.paymentMethod || (due > 0 ? 'CREDIT' : 'CASH')).toUpperCase();
      let normalizedMethod = 'OTHER';
      if (rawMethod.includes('CASH')) normalizedMethod = 'CASH';
      else if (rawMethod.includes('CARD')) normalizedMethod = 'CARD';
      else if (rawMethod.includes('CHEQUE')) normalizedMethod = 'CHEQUE';
      else if (rawMethod.includes('CREDIT') || due > 0) normalizedMethod = 'CREDIT';

      if (!paymentSplit[normalizedMethod]) {
        paymentSplit[normalizedMethod] = { count: 0, amount: 0 };
      }
      paymentSplit[normalizedMethod].count += 1;
      paymentSplit[normalizedMethod].amount += total;

      const itemCount = (order.items || []).reduce((s, it) => s + it.quantity, 0);

      const customerAddr = order.customer?.address || (order as any).shippingAddress || [order.customer?.address, order.customer?.city].filter(Boolean).join(', ') || '-';

      let orderReturns = 0;
      if (order.notes && order.notes.includes('returns')) {
        const parsed = parseOrderStructuredNotes(order.notes);
        if (Array.isArray(parsed.returns)) {
          for (const ret of parsed.returns) {
            orderReturns += Number(ret.totalReturnRefund || 0);
          }
        }
      }

      const itemsDetail = (order.items || [])
        .map((it: any) => {
          const prodName = it.variant?.product?.name || 'Item';
          const specs = [it.variant?.size, it.variant?.color].filter(Boolean).join('/');
          const specLabel = specs ? ` (${specs})` : '';
          return `${prodName}${specLabel} x ${it.quantity}`;
        })
        .join('; ');

      const paymentMethodsList = (order.payments && order.payments.length > 0)
        ? Array.from(new Set(order.payments.map((p: any) => p.method))).join(', ')
        : rawMethod;

      const orderType = order.source
        ? (order.source.toUpperCase().includes('WHOLESALE') ? 'Wholesale' : order.source.toUpperCase().includes('RETAIL') ? 'Retail' : order.source)
        : 'Retail';

      return {
        id: order.id,
        invoiceNumber: order.invoiceNumber || `INV${order.id}`,
        createdAt: order.createdAt.toISOString(),
        customerName: order.customer?.name || order.customerName || 'Walk-in Customer',
        customerPhone: order.customer?.phone || order.customerPhone || '-',
        customerAddress: customerAddr,
        customerCity: order.customer?.city || '-',
        customer: order.customer,
        source: order.source,
        orderType,
        itemsDetail: itemsDetail || `${itemCount} items`,
        subtotal: Math.round(sub * 100) / 100,
        discount: Math.round(disc * 100) / 100,
        discountType: (order as any).discountType || 'FIXED',
        returnedAmount: Math.round(orderReturns * 100) / 100,
        totalAmount: Math.round(total * 100) / 100,
        paidAmount: Math.round(paid * 100) / 100,
        dueAmount: due,
        paymentMethod: rawMethod,
        paymentMethods: paymentMethodsList,
        salesRep: order.user?.name || '-',
        userRole: order.user?.role || 'SYSTEM',
        role: order.user?.role || 'SYSTEM',
        status: order.status,
        itemCount,
      };
    });

    const orderCount = orders.length;

    // ── 2. Net Sales & Accrual Returns Reconciliation ──
    // Invariant: Net Sales = Sum of Billed Invoices (Wholesale + Retail) - Sum of Customer Returns / Credit Notes
    const totalReturns = Math.round((periodReturnsTotal + periodReturnBillsTotal) * 100) / 100;
    const netSales = Math.max(0, Math.round((grossBilledSales - totalReturns) * 100) / 100);
    const averageOrderValue = orderCount > 0 ? Math.round((netSales / orderCount) * 100) / 100 : 0;

    // ── 3. Accrual Cost of Goods Sold (COGS) Calculation ──
    // Invariant: COGS = Sum of (Sold Qty * Unit Cost) - Sum of (Returned Qty * Unit Cost)
    // Direct production cost of actual goods sold, subtracting cost of returned goods recovered to stock
    // Absolutely NO GRN or raw material bulk purchases leak into this calculation (Unsold inventory remains an asset)
    const missingCostVariantIds = Object.keys(returnedUnitsByVariant)
      .map(Number)
      .filter((id) => id && variantUnitCostMap[id] === undefined);

    if (missingCostVariantIds.length > 0) {
      const missingVariants = await prisma.productVariant.findMany({
        where: { id: { in: missingCostVariantIds } },
        select: { id: true, costPrice: true },
      });
      for (const mv of missingVariants) {
        variantUnitCostMap[mv.id] = Number(mv.costPrice || 0);
      }
    }

    let grossSoldCost = 0;
    for (const [vIdStr, soldQty] of Object.entries(variantGrossSoldUnits)) {
      const vId = Number(vIdStr);
      const unitCost = variantUnitCostMap[vId] || 0;
      grossSoldCost += soldQty * unitCost;
    }

    let returnedCost = 0;
    for (const [vIdStr, retQty] of Object.entries(returnedUnitsByVariant)) {
      const vId = Number(vIdStr);
      const unitCost = variantUnitCostMap[vId] || 0;
      returnedCost += retQty * unitCost;
    }

    const totalCostOfGoodsSold = Math.max(0, Math.round((grossSoldCost - returnedCost) * 100) / 100);

    // Dual-level discount totals from billed orders
    let grossDisplaySales = 0;
    let totalNormalDiscount = 0;
    let totalBillDiscount = 0;
    for (const o of orders) {
      const isRet = Boolean(o.isReturnBill || Number(o.totalAmount || 0) < 0);
      if (isRet) continue;
      const gDisp = Number((o as any).grossDisplayTotal || 0);
      const normDisc = Number((o as any).totalNormalDiscount || 0);
      const billDisc = Number((o as any).billDiscount ?? o.discount ?? 0);
      grossDisplaySales += gDisp > 0 ? gDisp : Number(o.subtotal || 0);
      totalNormalDiscount += normDisc;
      totalBillDiscount += billDisc;
    }

    // ══════════════════════════════════════════════════════════════════════
    // CORE RETAIL P&L ENGINE:
    // 1. Net Sales = Sum of Billed Invoices - Sum of Returns
    // 2. COGS = Sum of (Sold Qty * Cost Price) - Sum of (Returned Qty * Cost Price)
    // 3. Net Profit = Net Sales - COGS
    // ══════════════════════════════════════════════════════════════════════
    const grossProfit = Math.round((netSales - totalCostOfGoodsSold) * 100) / 100;
    const grossProfitMargin =
      netSales > 0 ? Math.round(((netSales - totalCostOfGoodsSold) / netSales) * 10000) / 100 : 0;
    const netProfit = grossProfit;
    const netProfitMargin = grossProfitMargin;
    const netOperationalRevenue = netProfit;
    const netOperationalProfit = netProfit;

    return {
      module: 'sales',
      dateFilter,
      summary: {
        orderCount,
        grossRevenue: Math.round(grossRevenue * 100) / 100,
        grossDisplaySales: Math.round(grossDisplaySales * 100) / 100,
        totalNormalDiscount: Math.round(totalNormalDiscount * 100) / 100,
        totalBillDiscount: Math.round(totalBillDiscount * 100) / 100,
        totalDiscount: Math.round((totalNormalDiscount + totalBillDiscount || totalDiscount) * 100) / 100,
        totalReturns: Math.round(totalReturns * 100) / 100,
        netSales: Math.round(netSales * 100) / 100,
        totalPaid: Math.round(totalPaid * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        averageOrderValue,
        paymentSplit,
        totalCostOfGoodsSold: Math.round(totalCostOfGoodsSold * 100) / 100,
        costOfGoodsSold: Math.round(totalCostOfGoodsSold * 100) / 100,
        costOfSale: Math.round(totalCostOfGoodsSold * 100) / 100,
        cogs: Math.round(totalCostOfGoodsSold * 100) / 100,
        grossProfit,
        grossProfitMargin,
        totalExpenses: 0,
        netProfit,
        netProfitMargin,
        expensesByCategory: [],
        totalProductionCost: 0,
        totalGrnPurchases: 0,
        totalGrnExpenses: 0,
        totalGrnPaid: 0,
        totalGrnLiabilities: 0,
        netOperationalRevenue,
        netOperationalProfit,
      },
      tableItems,
    };
  }

  /**
   * 2. RETURNS & ADJUSTMENTS REPORT
   * Extracts return records from Order notes JSON and aggregates restocked garment quantities,
   * refund reasons, cash refunds, and customer credit adjustments.
   */
  async getReturnsReport(dateFilter: DateFilterResult) {
    const { startDate, endDate } = dateFilter;

    // Fetch orders containing return records within clamped date window
    const orders = await prisma.order.findMany({
      where: {
        notes: { contains: 'returns' },
        OR: [
          { createdAt: { gte: startDate, lte: endDate } },
          { updatedAt: { gte: startDate, lte: endDate } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
      },
    });

    let totalReturnEvents = 0;
    let totalItemsReturned = 0;
    let totalReturnValue = 0;
    let totalCashRefund = 0;
    let totalCreditAdjustment = 0;
    const reasonsBreakdown: Record<string, { count: number; refund: number; qty: number }> = {};

    interface ReturnReportItem {
      returnId: string;
      invoiceId: number;
      invoiceNumber: string;
      returnDate: string;
      customerName: string;
      reason: string;
      recordedBy: string;
      itemsCount: number;
      itemsSummary: string;
      totalRefund: number;
      cashRefund: number;
      creditAdjustment: number;
    }

    const tableItems: ReturnReportItem[] = [];

    for (const order of orders) {
      const parsed = parseOrderStructuredNotes(order.notes);
      const returns = parsed.returns || [];

      for (const ret of returns) {
        const retDate = new Date(ret.returnDate || order.updatedAt || order.createdAt);
        // Date window check for this return event
        if (isNaN(retDate.getTime()) || retDate < startDate || retDate > endDate) {
          continue;
        }

        totalReturnEvents += 1;
        const refundAmount = Number(ret.totalReturnRefund || 0);
        const cashRefund = Number(ret.cashRefundAmount || 0);
        const creditAdj = Number(ret.creditDueAdjustment || (refundAmount - cashRefund));

        totalReturnValue += refundAmount;
        totalCashRefund += cashRefund;
        totalCreditAdjustment += creditAdj;

        const reason = (ret.reason || 'General Return').trim();
        if (!reasonsBreakdown[reason]) {
          reasonsBreakdown[reason] = { count: 0, refund: 0, qty: 0 };
        }
        reasonsBreakdown[reason].count += 1;
        reasonsBreakdown[reason].refund += refundAmount;

        let itemsCount = 0;
        const itemDescriptions: string[] = [];

        (ret.returnedItems || []).forEach((rit: any) => {
          const qty = Number(rit.returnQty || 0);
          itemsCount += qty;
          totalItemsReturned += qty;
          reasonsBreakdown[reason].qty += qty;
          const label = rit.productName
            ? `${rit.productName}${rit.variantName ? ` (${rit.variantName})` : ''} x${qty}`
            : `Variant #${rit.variantId} x${qty}`;
          itemDescriptions.push(label);
        });

        tableItems.push({
          returnId: ret.returnId || `RET-${order.id}-${tableItems.length + 1}`,
          invoiceId: order.id,
          invoiceNumber: order.invoiceNumber || `INV${order.id}`,
          returnDate: retDate.toISOString(),
          customerName: order.customer?.name || order.customerName || 'Walk-in Customer',
          reason,
          recordedBy: ret.recordedBy || 'Cashier',
          itemsCount,
          itemsSummary: itemDescriptions.join(', ') || 'Returned Items',
          totalRefund: Math.round(refundAmount * 100) / 100,
          cashRefund: Math.round(cashRefund * 100) / 100,
          creditAdjustment: Math.round(creditAdj * 100) / 100,
        });
      }
    }

    // Sort descending by returnDate
    tableItems.sort((a, b) => new Date(b.returnDate).getTime() - new Date(a.returnDate).getTime());

    return {
      module: 'returns',
      dateFilter,
      summary: {
        totalReturnEvents,
        totalItemsReturned,
        totalReturnValue: Math.round(totalReturnValue * 100) / 100,
        totalCashRefund: Math.round(totalCashRefund * 100) / 100,
        totalCreditAdjustment: Math.round(totalCreditAdjustment * 100) / 100,
        reasonsBreakdown,
      },
      tableItems,
    };
  }

  /**
   * 3. INVENTORY & STOCK VALUATION REPORT
   * Real-time warehouse inventory valuation (Cost vs Retail), low-stock warning detection,
   * and potential gross profit margin calculation.
   */
  async getInventoryReport(dateFilter: DateFilterResult) {
    const { startDate, endDate } = dateFilter;
    const variants = await prisma.productVariant.findMany({
      where: {
        OR: [
          { createdAt: { gte: startDate, lte: endDate } },
          { updatedAt: { gte: startDate, lte: endDate } },
        ],
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
            isActive: true,
          },
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { stock: 'asc' }, { id: 'asc' }],
    });

    let totalSkus = 0;
    let totalStockUnits = 0;
    let totalCostValuation = 0;
    let totalRetailValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const tableItems = variants.map((v) => {
      totalSkus += 1;
      const stock = Number(v.stock || 0);
      const cost = Number(v.costPrice || 0);
      const retail = Number(v.retailPrice || 0);

      totalStockUnits += stock;
      const costVal = stock * cost;
      const retailVal = stock * retail;
      totalCostValuation += costVal;
      totalRetailValuation += retailVal;

      let status: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
      if (stock <= 0) {
        status = 'Out of Stock';
        outOfStockCount += 1;
      } else if (stock <= 5) {
        status = 'Low Stock';
        lowStockCount += 1;
      }

      const variantName = [v.size, v.color].filter(Boolean).join(' / ') || 'Standard';

      return {
        id: v.id,
        sku: v.sku || `SKU-${v.id}`,
        barcode: v.barcode || '-',
        productName: v.product?.name || 'Unnamed Product',
        categoryName: v.product?.category?.name || 'Uncategorized',
        variant: variantName,
        stock,
        costPrice: cost,
        retailPrice: retail,
        costValuation: Math.round(costVal * 100) / 100,
        retailValuation: Math.round(retailVal * 100) / 100,
        status,
      };
    });

    const potentialGrossProfit = totalRetailValuation - totalCostValuation;

    return {
      module: 'inventory',
      dateFilter,
      summary: {
        totalSkus,
        totalStockUnits,
        totalCostValuation: Math.round(totalCostValuation * 100) / 100,
        totalRetailValuation: Math.round(totalRetailValuation * 100) / 100,
        potentialGrossProfit: Math.round(potentialGrossProfit * 100) / 100,
        lowStockCount,
        outOfStockCount,
      },
      tableItems,
    };
  }

  /**
   * 4. PRODUCTS, BRANDS & VARIANTS SALES VELOCITY REPORT
   * Evaluates velocity (fast/slow moving SKUs), units sold, and revenue generated per category and brand.
   */
  async getProductsReport(dateFilter: DateFilterResult, categoryId?: number, brandId?: number) {
    const { startDate, endDate } = dateFilter;

    const productFilter: any = {};
    if (categoryId && !isNaN(Number(categoryId))) {
      productFilter.categoryId = Number(categoryId);
    }
    if (brandId && !isNaN(Number(brandId))) {
      productFilter.brandId = Number(brandId);
    }

    // Fetch order items sold during the period
    const orderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: { gte: startDate, lte: endDate },
          status: { not: OrderStatus.CANCELLED },
        },
        ...(Object.keys(productFilter).length > 0
          ? { variant: { product: productFilter } }
          : {}),
      },
      include: {
        variant: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sourceType: true,
                category: { select: { id: true, name: true } },
                brand: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    // Aggregate by variantId
    const aggregatedMap = new Map<number, {
      variantId: number;
      sku: string;
      productName: string;
      categoryName: string;
      brandName: string;
      sourceType: string;
      variantName: string;
      soldQty: number;
      totalRevenue: number;
      currentStock: number;
    }>();

    const categoryRevenueMap: Record<string, { revenue: number; qty: number }> = {};
    const brandRevenueMap: Record<string, { revenue: number; qty: number }> = {};
    let totalProductsSold = 0;
    let totalRevenue = 0;

    for (const item of orderItems) {
      const v = item.variant;
      if (!v) continue;

      const variantId = v.id;
      const qty = item.quantity || 0;
      const rev = item.price || 0;

      totalProductsSold += qty;
      totalRevenue += rev;

      const catName = v.product?.category?.name || 'General';
      if (!categoryRevenueMap[catName]) {
        categoryRevenueMap[catName] = { revenue: 0, qty: 0 };
      }
      categoryRevenueMap[catName].revenue += rev;
      categoryRevenueMap[catName].qty += qty;

      const brandName = v.product?.brand?.name || 'Unbranded';
      if (!brandRevenueMap[brandName]) {
        brandRevenueMap[brandName] = { revenue: 0, qty: 0 };
      }
      brandRevenueMap[brandName].revenue += rev;
      brandRevenueMap[brandName].qty += qty;

      const existing = aggregatedMap.get(variantId);
      if (existing) {
        existing.soldQty += qty;
        existing.totalRevenue += rev;
      } else {
        const vDesc = [v.size, v.color].filter(Boolean).join(' / ') || 'Standard';
        aggregatedMap.set(variantId, {
          variantId,
          sku: v.sku || `SKU-${v.id}`,
          productName: v.product?.name || 'Garment Product',
          categoryName: catName,
          brandName,
          sourceType: v.product?.sourceType || 'IN_HOUSE',
          variantName: vDesc,
          soldQty: qty,
          totalRevenue: rev,
          currentStock: v.stock || 0,
        });
      }
    }

    const tableItems = Array.from(aggregatedMap.values()).map((row) => {
      let velocity: 'Fast' | 'Moderate' | 'Slow' = 'Moderate';
      if (row.soldQty >= 20) velocity = 'Fast';
      else if (row.soldQty <= 3) velocity = 'Slow';

      return {
        ...row,
        totalRevenue: Math.round(row.totalRevenue * 100) / 100,
        velocity,
      };
    });

    tableItems.sort((a, b) => b.soldQty - a.soldQty);

    const categoryBreakdown = Object.entries(categoryRevenueMap).map(([category, val]) => ({
      category,
      revenue: Math.round(val.revenue * 100) / 100,
      quantity: val.qty,
    }));

    const brandBreakdown = Object.entries(brandRevenueMap).map(([brand, val]) => ({
      brand,
      revenue: Math.round(val.revenue * 100) / 100,
      quantity: val.qty,
    })).sort((a, b) => b.revenue - a.revenue);

    const topProduct = tableItems.length > 0 ? tableItems[0].productName : 'None';
    const topCategory = categoryBreakdown.length > 0
      ? [...categoryBreakdown].sort((a, b) => b.revenue - a.revenue)[0].category
      : 'None';
    const topBrand = brandBreakdown.length > 0 ? brandBreakdown[0].brand : 'None';

    return {
      module: 'products',
      dateFilter,
      summary: {
        totalProductsSold,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        topProduct,
        topCategory,
        topBrand,
        categoryBreakdown,
        brandBreakdown,
      },
      tableItems,
    };
  }

  /**
   * 5. RAW MATERIALS & FABRIC LEDGER REPORT
  /**
   * 5. RAW MATERIALS & PRODUCTION FABRIC TRACKING REPORT
   * Aggregates warehouse inventory, total cut amount vs remaining balance,
   * weighted average cost valuation, and scrap/wastage logs dynamically filtered by date range.
   */
  /**
   * 8. AUDIT & INVOICE EDITS REPORT
   * Modifications audit trail, cashier revision frequency, and financial reconciliations.
   */
  async getAuditReport(dateFilter: DateFilterResult) {
    const { startDate, endDate } = dateFilter;

    // Fetch invoices within the window (filtering revisions by updatedAt with fallback to createdAt)
    const orders = await prisma.order.findMany({
      where: {
        OR: [
          { updatedAt: { gte: startDate, lte: endDate } },
          { createdAt: { gte: startDate, lte: endDate } },
        ],
      },
      include: {
        user: { select: { id: true, name: true, role: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    let totalInvoicesInPeriod = orders.length;
    let modifiedInvoicesCount = 0;
    const cashierEditsMap: Record<string, number> = {};

    const tableItems = orders
      .filter((order) => {
        // Condition for modified invoice:
        // updatedAt differs from createdAt by > 30 seconds, or notes indicate history
        const diffSeconds = Math.abs(order.updatedAt.getTime() - order.createdAt.getTime()) / 1000;
        const parsed = parseOrderStructuredNotes(order.notes);
        const hasReturns = parsed.returns.length > 0;
        const isModified = diffSeconds > 30 || hasReturns;
        return isModified;
      })
      .map((order) => {
        modifiedInvoicesCount += 1;
        const cashierName = order.user?.name || 'Cashier Terminal';
        cashierEditsMap[cashierName] = (cashierEditsMap[cashierName] || 0) + 1;

        const diffMinutes = Math.round(
          (Math.abs(order.updatedAt.getTime() - order.createdAt.getTime()) / (1000 * 60)) * 10
        ) / 10;

        const parsed = parseOrderStructuredNotes(order.notes);

        return {
          id: order.id,
          invoiceNumber: order.invoiceNumber || `INV${order.id}`,
          customerName: order.customer?.name || order.customerName || 'Walk-in Customer',
          cashier: cashierName,
          createdAt: order.createdAt.toISOString(),
          updatedAt: order.updatedAt.toISOString(),
          timeDeltaMinutes: diffMinutes,
          totalAmount: Number(order.totalAmount || 0),
          paidAmount: Number(order.paidAmount || 0),
          status: order.status,
          hasReturn: parsed.returns.length > 0,
          returnCount: parsed.returns.length,
          userNotes: parsed.userNotes || '-',
        };
      });

    const modificationRate =
      totalInvoicesInPeriod > 0
        ? Math.round((modifiedInvoicesCount / totalInvoicesInPeriod) * 1000) / 10
        : 0;

    const topCashierEntry = Object.entries(cashierEditsMap).sort((a, b) => b[1] - a[1])[0];
    const topCashierWithEdits = topCashierEntry ? `${topCashierEntry[0]} (${topCashierEntry[1]} revisions)` : 'None';

    return {
      module: 'audit',
      dateFilter,
      summary: {
        totalInvoicesInPeriod,
        modifiedInvoicesCount,
        modificationRate,
        topCashierWithEdits,
        cashierEditsBreakdown: cashierEditsMap,
      },
      tableItems,
    };
  }

  /**
   * 9. CHEQUE LEDGER & REALIZATION FORECAST REPORT
   * Aggregates received and realized cheques, pending post-dated maturities,
   * realization alerts (Overdue, Due This Week, Upcoming), and bounce rates.
   */
  async getChequesReport(dateFilter: DateFilterResult, repUserId?: number) {
    const { startDate, endDate } = dateFilter;

    // 1. Trigger automated reconciliation of matured post-dated cheques before compiling report
    try {
      await PaymentService.reconcileMaturedCheques();
    } catch (err) {
      console.error('[ReportService.getChequesReport] Warning: reconcileMaturedCheques failed:', err);
    }

    // Fetch all cheque payments linked to non-cancelled orders
    const repCondition = repUserId && !isNaN(Number(repUserId)) && Number(repUserId) > 0
      ? { userId: Number(repUserId) }
      : {};

    const whereClause: any = {
      method: 'CHEQUE',
      order: {
        status: { not: OrderStatus.CANCELLED },
        ...repCondition,
      },
      OR: [
        { chequeDate: { gte: startDate, lte: endDate } },
        { createdAt: { gte: startDate, lte: endDate } },
      ],
    };

    const chequePayments = await prisma.orderPayment.findMany({
      where: whereClause,
      include: {
        order: {
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            paidAmount: true,
            status: true,
            createdAt: true,
            notes: true,
            customer: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
          },
        },
      },
      orderBy: [
        { chequeDate: 'asc' },
        { createdAt: 'desc' },
      ],
    });

    const now = new Date();
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    let totalChequesCount = 0;
    let totalPendingAmount = 0;
    let pendingCount = 0;
    let totalRealizedAmount = 0;
    let realizedCount = 0;
    let totalBouncedAmount = 0;
    let bounceCount = 0;

    let overdueCount = 0;
    let overdueAmount = 0;
    let dueThisWeekCount = 0;
    let dueThisWeekAmount = 0;
    let upcomingCount = 0;
    let upcomingAmount = 0;

    const realizedCheques: any[] = [];
    const pendingCheques: any[] = [];
    const bouncedCheques: any[] = [];
    const tableItems: any[] = [];

    for (const cp of chequePayments) {
      totalChequesCount += 1;
      const amt = Number(cp.amount) || 0;
      const chqDate = cp.chequeDate ? new Date(cp.chequeDate) : new Date(cp.createdAt);
      const chqDateStr = chqDate.toISOString().split('T')[0];

      // Extract Bank Name and Cheque Number from reference if formatted
      let chequeNumber = '-';
      let bankName = '-';
      if (cp.reference) {
        const chqMatch = /Cheque\s*#?([^\s(]+)/i.exec(cp.reference);
        if (chqMatch) {
          chequeNumber = chqMatch[1];
        } else {
          chequeNumber = cp.reference.slice(0, 30);
        }
        const bankMatch = /\(([^)]+)\)/.exec(cp.reference);
        if (bankMatch) {
          bankName = bankMatch[1];
        }
      }

      const rawStatus = cp.chequeStatus || 'PENDING';
      // Automated Matured Cheque Inflow Determination:
      // Any cheque whose maturity date is on or before today is treated as CLEARED / REALIZED (unless BOUNCED)
      const isPastMaturity = chqDate.getTime() <= todayEnd.getTime();
      const status = (rawStatus === 'PENDING' && isPastMaturity) ? 'CLEARED' : rawStatus;
      const isRealized = status === 'CLEARED';
      const isBounced = status === 'BOUNCED';
      const isPending = status === 'PENDING';

      // Compute maturity status for genuine upcoming pending cheques
      let maturityAlert: 'OVERDUE' | 'DUE_THIS_WEEK' | 'UPCOMING' | 'N/A' = 'N/A';
      let daysToMaturity = 0;

      if (isPending) {
        const diffMs = chqDate.getTime() - todayEnd.getTime();
        daysToMaturity = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        if (daysToMaturity < 0) {
          maturityAlert = 'OVERDUE';
          overdueCount += 1;
          overdueAmount += amt;
        } else if (daysToMaturity <= 7) {
          maturityAlert = 'DUE_THIS_WEEK';
          dueThisWeekCount += 1;
          dueThisWeekAmount += amt;
        } else {
          maturityAlert = 'UPCOMING';
          upcomingCount += 1;
          upcomingAmount += amt;
        }
        totalPendingAmount += amt;
        pendingCount += 1;
      } else if (isRealized) {
        totalRealizedAmount += amt;
        realizedCount += 1;
      } else if (isBounced) {
        totalBouncedAmount += amt;
        bounceCount += 1;
      }

      const chequeEntry = {
        id: cp.id,
        orderId: cp.orderId,
        invoiceNumber: cp.order?.invoiceNumber || `INV${cp.orderId}`,
        customerName: cp.order?.customer?.name || 'Walk-in Customer',
        customerPhone: cp.order?.customer?.phone || '-',
        amount: Math.round(amt * 100) / 100,
        chequeNumber,
        bankName,
        chequeDate: chqDateStr,
        createdAt: cp.createdAt.toISOString(),
        status, // 'PENDING' | 'CLEARED' | 'BOUNCED'
        statusLabel: isRealized ? 'REALIZED' : status,
        maturityAlert,
        daysToMaturity,
        reference: cp.reference || '-',
      };

      tableItems.push(chequeEntry);
      if (isRealized) {
        realizedCheques.push(chequeEntry);
      } else if (isBounced) {
        bouncedCheques.push(chequeEntry);
      } else {
        pendingCheques.push(chequeEntry);
      }
    }

    return {
      module: 'cheques',
      dateFilter,
      summary: {
        totalChequesCount,
        totalPendingAmount: Math.round(totalPendingAmount * 100) / 100,
        pendingCount,
        totalRealizedAmount: Math.round(totalRealizedAmount * 100) / 100,
        realizedCount,
        totalBouncedAmount: Math.round(totalBouncedAmount * 100) / 100,
        bounceCount,
        overdueCount,
        overdueAmount: Math.round(overdueAmount * 100) / 100,
        dueThisWeekCount,
        dueThisWeekAmount: Math.round(dueThisWeekAmount * 100) / 100,
        upcomingCount,
        upcomingAmount: Math.round(upcomingAmount * 100) / 100,
      },
      realizedCheques,
      pendingCheques,
      bouncedCheques,
      tableItems,
    };
  }

  /**
   * Master Consolidated Audit Compiler (Standalone Retail POS):
   * Aggregates Retail POS domain modules (Sales, Returns, Inventory, Products & Brands, Audit Edits).
   */
  async getConsolidatedReportData(dateFilter: DateFilterResult) {
    const [sales, returns, inventory, products, audit] = await Promise.all([
      this.getSalesReport(dateFilter),
      this.getReturnsReport(dateFilter),
      this.getInventoryReport(dateFilter),
      this.getProductsReport(dateFilter),
      this.getAuditReport(dateFilter),
    ]);

    const masterSummary = {
      grossRevenue: sales.summary?.grossRevenue || 0,
      grossDisplaySales: sales.summary?.grossDisplaySales || 0,
      totalNormalDiscount: sales.summary?.totalNormalDiscount || 0,
      totalBillDiscount: sales.summary?.totalBillDiscount || 0,
      netSales: sales.summary?.netSales || 0,
      totalPaid: sales.summary?.totalPaid || 0,
      totalDue: sales.summary?.totalDue || 0,
      totalReturnValue: returns.summary?.totalReturnValue || 0,
      totalItemsReturned: returns.summary?.totalItemsReturned || 0,
      totalSkus: inventory.summary?.totalSkus || 0,
      totalStockUnits: inventory.summary?.totalStockUnits || 0,
      inventoryCostValuation: inventory.summary?.totalCostValuation || 0,
      inventoryRetailValuation: inventory.summary?.totalRetailValuation || 0,
      auditedInvoices: audit.summary?.totalInvoicesInPeriod || 0,
      modifiedInvoices: audit.summary?.modifiedInvoicesCount || 0,

      // Core Retail P&L (Net Sales - COGS = Net Profit)
      costOfGoodsSold: sales.summary?.totalCostOfGoodsSold || 0,
      grossProfit: sales.summary?.grossProfit || 0,
      grossProfitMargin: sales.summary?.grossProfitMargin || 0,
      totalExpenses: 0,
      netProfit: sales.summary?.netProfit || 0,
      netProfitMargin: sales.summary?.netProfitMargin || 0,
      appliedDiscounts: sales.summary?.totalDiscount || 0,
      customerCredits: sales.summary?.totalDue || 0,
      netOperationalRevenue: sales.summary?.netProfit || 0,
      netOperationalProfit: sales.summary?.netProfit || 0,
    };

    return {
      module: 'consolidated' as const,
      dateFilter,
      masterSummary,
      sections: {
        sales,
        returns,
        inventory,
        products,
        audit,
      },
    };
  }

  /**
   * Router Dispatcher: Delegates to domain-specific analytical aggregation service
   */
  async getReportData(
    module: ReportModule,
    filter: DateFilterResult,
    userId?: number,
    categoryId?: number,
    brandId?: number
  ) {
    switch (module) {
      case 'sales':
        return this.getSalesReport(filter, userId);
      case 'returns':
        return this.getReturnsReport(filter);
      case 'inventory':
        return this.getInventoryReport(filter);
      case 'products':
        return this.getProductsReport(filter, categoryId, brandId);
      case 'audit':
        return this.getAuditReport(filter);
      case 'cheques':
        return this.getChequesReport(filter, userId);
      default:
        throw new HttpException(400, `Unsupported report domain module: ${module}`);
    }
  }
}

export const reportService = new ReportService();
