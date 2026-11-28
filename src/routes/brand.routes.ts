import { Router } from 'express';
import * as brandController from '../controllers/brand.controller.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

// Read access for authenticated POS users (ADMIN, CASHIER)
router.get('/', verifyToken, brandController.getBrands);
router.get('/:id', verifyToken, brandController.getBrandById);

// Write access restricted strictly to ADMIN
router.post('/', verifyToken, requireRole('ADMIN'), brandController.createBrand);
router.put('/:id', verifyToken, requireRole('ADMIN'), brandController.updateBrand);
router.delete('/:id', verifyToken, requireRole('ADMIN'), brandController.deleteBrand);

export default router;
