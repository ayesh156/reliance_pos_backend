import { Router } from 'express';
import { PaymentController } from '../controllers/payment.controller.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

// Automated reconciliation route
router.post('/reconcile-matured', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.reconcileMaturedCheques);

// Generic routes
router.delete('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.deletePayment);
router.put('/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.editPayment);
router.post('/:id/cancel-replace', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.cancelAndReplacePayment);

// Explicit customer payment routes
router.delete('/customer/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.deleteCustomerPayment);
router.put('/customer/:id', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.editCustomerPayment);
router.post('/customer/:id/cancel-replace', verifyToken, requireRole('ADMIN', 'CASHIER'), PaymentController.cancelAndReplacePayment);

export default router;
