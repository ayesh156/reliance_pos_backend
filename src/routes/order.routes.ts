import { Router } from 'express';
import * as orderController from '../controllers/order.controller.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

/**
 * POS cashier & Invoices endpoints guarded for ADMIN and CASHIER roles
 */
router.get('/catalog', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getPosCatalog);
router.post('/pos', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.createPosOrder);

// Customer Debt Settlement & Reconciliation Routes
router.get('/customers/:customerId/pending-invoices', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getCustomerPendingInvoices);
router.post('/customers/:customerId/settle-debt', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.settleCustomerDebt);

// Dedicated Invoice PDF Preview & Download Routes (Must precede /invoices/:id)
router.get('/invoices/:id/pdf', orderController.downloadInvoicePdf);
router.get('/:id/pdf', orderController.downloadInvoicePdf);
router.get('/orders/:id/pdf', orderController.downloadInvoicePdf);

// Invoices & Orders Ledger Retrieval Routes
router.get('/', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoices);
router.get('/invoices', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoices);
router.get('/orders', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoices);

// Dedicated Return Inventory Pipeline Routes (strictly ABOVE /:id)
router.get('/return-inventory', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getReturnInventory);
router.get('/orders/return-inventory', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getReturnInventory);
router.get('/invoices/return-inventory', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getReturnInventory);
router.post('/return-inventory/:id/restock', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.restockReturnItem);
router.post('/orders/return-inventory/:id/restock', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.restockReturnItem);
router.post('/invoices/return-inventory/:id/restock', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.restockReturnItem);

router.get('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoiceById);
router.get('/invoices/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoiceById);
router.get('/orders/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.getInvoiceById);

// Invoice Order Creation & Modification Routes
router.post('/', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.createPosOrder);
router.put('/invoices/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);
router.post('/invoices/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);
router.put('/orders/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);
router.post('/orders/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);
router.put('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);
router.post('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.updateInvoiceOrder);

// In-Store Invoice Item Return & Stock Restoration Endpoint
router.post('/orders/:id/returns', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.processInvoiceReturn);
router.post('/invoices/:id/returns', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.processInvoiceReturn);
router.post('/:id/returns', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.processInvoiceReturn);

// Toggle Dispatch Tracking status
router.patch('/invoices/:id/dispatch', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.toggleInvoiceDispatch);
router.patch('/orders/:id/dispatch', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.toggleInvoiceDispatch);
router.patch('/:id/dispatch', verifyToken, requireRole('ADMIN', 'CASHIER'), orderController.toggleInvoiceDispatch);

// Strictly ADMIN-only atomic invoice deletion
router.delete('/invoices/:id', verifyToken, requireRole('ADMIN'), orderController.deleteInvoiceOrder);
router.delete('/orders/:id', verifyToken, requireRole('ADMIN'), orderController.deleteInvoiceOrder);
router.delete('/:id', verifyToken, requireRole('ADMIN'), orderController.deleteInvoiceOrder);

export default router;
