import { Router } from 'express';
import authRoutes from './auth.routes.ts';
import productRoutes from './product.routes.ts';
import settingsRoutes from './settings.routes.ts';
import attributeRoutes from './attribute.routes.ts';
import brandRoutes from './brand.routes.ts';
import customerRoutes from './customer.routes.ts';
import orderRoutes from './order.routes.ts';
import customerCreditRoutes from './customerCredit.routes.ts';
import paymentRoutes from './payment.routes.ts';
import reportRoutes from './report.routes.ts';
import userRoutes from './user.routes.ts';
import syncRouter from '../gateways/sse.gateway.ts';

const router = Router();

// Standalone Retail POS API Router (8 Core Modules)
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/products', productRoutes);
router.use('/settings', settingsRoutes);
router.use('/attributes', attributeRoutes);
router.use('/brands', brandRoutes);
router.use('/customers', customerRoutes);
router.use('/orders', orderRoutes);
router.use('/invoices', orderRoutes);
router.use('/credit', customerCreditRoutes);
router.use('/payments', paymentRoutes);
router.use('/reports', reportRoutes);
router.use('/sync', syncRouter);
router.use('/sse', syncRouter);

export default router;
