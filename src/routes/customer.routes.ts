import { Router } from 'express';
import * as customerController from '../controllers/customer.controller.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

/**
 * Routes guarded for ADMIN and CASHIER roles
 */
router.get('/', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.getCustomers);
router.post('/reconcile', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.reconcileCustomerBalances);

// Single receipt fetch endpoint for 80mm consolidated thermal POS reprint
router.get('/receipts/:receiptId', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.getCustomerReceiptById);

// Customer 80mm statement endpoint: profile + all orders + payment methods breakdown
router.get('/:id/statement', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.getCustomerStatement);

// Customer receipts list endpoint
router.get('/:id/receipts', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.getCustomerReceipts);

router.get('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.getCustomerById);
router.post('/', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.createCustomer);
router.put('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), customerController.updateCustomer);
router.delete('/:id', verifyToken, requireRole('ADMIN'), customerController.deleteCustomer);

export default router;
