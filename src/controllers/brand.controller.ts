import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { brandService } from '../services/brand.service.ts';
import { sendSuccess, sendCreated } from '../utils/response.ts';

const createBrandSchema = z.object({
  name: z.string().trim().min(1, 'Brand name is required').max(120, 'Brand name is too long'),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

const updateBrandSchema = createBrandSchema.partial();

export const getBrands = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const brands = await brandService.getAll(includeInactive);
    sendSuccess(res, brands);
  } catch (err) {
    next(err);
  }
};

export const getBrandById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id) || id <= 0) {
      return res.status(400).json({ error: 'Valid positive integer brand ID is required' });
    }
    const brand = await brandService.getById(id);
    sendSuccess(res, brand);
  } catch (err) {
    next(err);
  }
};

export const createBrand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createBrandSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid brand payload' });
    }
    const brand = await brandService.create(parsed.data);
    sendCreated(res, brand);
  } catch (err) {
    next(err);
  }
};

export const updateBrand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id) || id <= 0) {
      return res.status(400).json({ error: 'Valid positive integer brand ID is required' });
    }
    const parsed = updateBrandSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid brand payload' });
    }
    const brand = await brandService.update(id, parsed.data);
    sendSuccess(res, brand);
  } catch (err) {
    next(err);
  }
};

export const deleteBrand = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = Number(req.params.id);
    if (!id || isNaN(id) || id <= 0) {
      return res.status(400).json({ error: 'Valid positive integer brand ID is required' });
    }
    const result = await brandService.remove(id);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};
