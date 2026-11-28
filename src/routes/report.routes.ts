import { Router } from 'express';
import * as reportController from '../controllers/report.controller.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

/**
 * Standalone Retail POS Reports & Analytics Endpoints
 * Protected by JWT authentication and role authorization (ADMIN, CASHIER)
 */
router.get(
  '/consolidated/data',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.getConsolidatedReportData
);

router.get(
  '/consolidated/pdf',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.downloadConsolidatedReportPdf
);

router.get(
  '/financial-audit/data',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.getFinancialAuditData
);

router.get(
  '/financial-audit/pdf',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.downloadFinancialAuditPdf
);

router.get(
  '/:module/data',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.getReportData
);

router.get(
  '/:module/pdf',
  verifyToken,
  requireRole('ADMIN', 'CASHIER'),
  reportController.downloadReportPdf
);

export default router;
