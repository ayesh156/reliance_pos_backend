import type { Request, Response } from 'express';
import productService from '../services/product.service.ts';
import { sendErrorFrom } from '../utils/response.ts';
import { createProductSchema, categoryIdSchema, brandIdSchema } from '../schemas/product.schema.ts';

function stripCostPriceForCashier<T>(data: T, role?: string): T {
  const userRole = String(role || '').toUpperCase();
  if (userRole === 'ADMIN' || userRole === 'SUPER_ADMIN') {
    return data;
  }
  const redact = (prod: any) => {
    if (!prod || !Array.isArray(prod.variants)) return prod;
    return {
      ...prod,
      variants: prod.variants.map((v: any) => {
        const { costPrice: _hidden, ...rest } = v;
        return rest;
      }),
    };
  };
  if (Array.isArray(data)) {
    return data.map(redact) as unknown as T;
  }
  return redact(data) as T;
}

export class ProductController {
  /** GET /api/products — Fetch with sanitized search, category, brand & source filters */
  async getAll(req: Request, res: Response): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : undefined;
      const rawCat = req.query.categoryId;
      const categoryId = rawCat && !isNaN(Number(rawCat)) && Number(rawCat) > 0 ? Number(rawCat) : undefined;
      const rawBrand = req.query.brandId;
      const brandId = rawBrand && !isNaN(Number(rawBrand)) && Number(rawBrand) > 0 ? Number(rawBrand) : undefined;
      const sourceType = typeof req.query.sourceType === 'string' && req.query.sourceType.trim()
        ? req.query.sourceType.trim().toUpperCase()
        : undefined;
      const products = await productService.getAllProducts(search, categoryId, brandId, sourceType);
      res.json(stripCostPriceForCashier(products, (req as any).user?.role));
    } catch (error) {
      console.error('[ProductController] Error fetching products:', error);
      sendErrorFrom(res, error, 'Failed to fetch products');
    }
  }

  /** GET /api/products/:id — Fetch single product by ID or Slug */
  async getById(req: Request, res: Response): Promise<void> {
    try {
      const idOrSlug = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const product = await productService.getProductById(idOrSlug);
      res.json(stripCostPriceForCashier(product, (req as any).user?.role));
    } catch (error) {
      console.error('[ProductController] Error fetching product:', error);
      sendErrorFrom(res, error, 'Failed to fetch product');
    }
  }

  /** POST /api/products — Create product with variants & images (ADMIN only) */
  async create(req: Request, res: Response): Promise<void> {
    try {
      if (req.body.variants) {
        try {
          const raw = typeof req.body.variants === 'string' ? JSON.parse(req.body.variants) : req.body.variants;
          if (Array.isArray(raw)) {
            const normalized = raw.map((v: any) => ({
              ...v,
              stock: v.stock !== undefined && v.stock !== null && String(v.stock).trim() !== ''
                ? Math.max(0, parseInt(String(v.stock), 10) || 0)
                : 0,
            }));
            req.body.variants = typeof req.body.variants === 'string' ? JSON.stringify(normalized) : normalized;
          }
        } catch { /* proceed to service parser */ }
      }
      const parsedPayload = createProductSchema.safeParse(req.body);
      if (!parsedPayload.success) {
        res.status(400).json({ error: parsedPayload.error.issues[0]?.message || 'Invalid product data' });
        return;
      }
      req.body.categoryId = parsedPayload.data.categoryId;
      req.body.brandId = parsedPayload.data.brandId ?? null;
      req.body.sourceType = parsedPayload.data.sourceType;
      req.body.supplierName = parsedPayload.data.supplierName ?? null;
      const product = await productService.createProduct(req);
      res.status(201).json(product);
    } catch (error) {
      console.error('[ProductController] Create error:', error);
      sendErrorFrom(res, error, 'Failed to create product');
    }
  }

  /** PUT /api/products/:id — Update product with strict ID checks (ADMIN only) */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      if (!id || isNaN(id) || id <= 0) {
        res.status(400).json({ error: 'Valid positive integer product ID is required' });
        return;
      }
      if (req.body.categoryId !== undefined) {
        const parsedCat = categoryIdSchema.safeParse(req.body.categoryId);
        if (!parsedCat.success) {
          res.status(400).json({ error: 'A valid positive integer categoryId is required' });
          return;
        }
        req.body.categoryId = parsedCat.data;
      }
      if (req.body.brandId !== undefined) {
        const parsedBrand = brandIdSchema.safeParse(req.body.brandId);
        if (!parsedBrand.success) {
          res.status(400).json({ error: 'brandId must be a valid positive integer or null' });
          return;
        }
        req.body.brandId = parsedBrand.data ?? null;
      }
      // Ensure variant stock defaults to 0 if omitted or blank, allowing stock of 0
      if (req.body.variants) {
        try {
          const raw = typeof req.body.variants === 'string' ? JSON.parse(req.body.variants) : req.body.variants;
          if (Array.isArray(raw)) {
            const normalized = raw.map((v: any) => ({
              ...v,
              stock: v.stock !== undefined && v.stock !== null && String(v.stock).trim() !== ''
                ? Math.max(0, parseInt(String(v.stock), 10) || 0)
                : 0,
            }));
            req.body.variants = typeof req.body.variants === 'string' ? JSON.stringify(normalized) : normalized;
          }
        } catch { /* proceed to service parser */ }
      }
      const product = await productService.updateProduct(id, req);
      res.json(product);
    } catch (error) {
      console.error('[ProductController] Error updating product:', error);
      sendErrorFrom(res, error, 'Failed to update product');
    }
  }

  /** DELETE /api/products/:productId/images/:imageId — Delete image with param validation */
  
  /** POST /api/products/:productId/images — Upload image for product (WEB) or variant */
  async uploadImage(req: Request, res: Response): Promise<void> {
    try {
      const rawProductId = req.params.productId || req.params.id || req.body.productId;
      const productId = Number(Array.isArray(rawProductId) ? rawProductId[0] : rawProductId);
      if (!productId || isNaN(productId) || productId <= 0) {
        res.status(400).json({ error: 'Valid positive integer product ID is required' });
        return;
      }

      const rawVariantId = req.body.variantId || req.query.variantId;
      const variantId = rawVariantId !== undefined && rawVariantId !== null && String(rawVariantId).trim() !== ''
        ? Number(rawVariantId)
        : null;

      if (variantId !== null && (isNaN(variantId) || variantId <= 0)) {
        res.status(400).json({ error: 'variantId must be a valid positive integer if provided' });
        return;
      }

      const rawScope = String(req.body.scope || '').toUpperCase();
      const isExplicitWeb = rawScope === 'WEB' || req.body.isWebImage === true || req.body.isWebImage === 'true';
      const isExplicitVariant = rawScope === 'VARIANT' || (!isExplicitWeb && variantId !== null);

      const result = await productService.uploadProductImage({
        productId,
        variantId: isExplicitVariant ? variantId : null,
        isWebImage: isExplicitWeb || !isExplicitVariant,
        tag: isExplicitWeb ? 'WEB' : (req.body.tag || 'VARIANT'),
        req,
      });

      res.status(201).json(result);
    } catch (error) {
      console.error('[ProductController] Upload image error:', error);
      sendErrorFrom(res, error, 'Failed to upload image');
    }
  }

  async deleteImage(req: Request, res: Response): Promise<void> {
    try {
      const productId = Number(Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId);
      const imageId = Number(Array.isArray(req.params.imageId) ? req.params.imageId[0] : req.params.imageId);
      if (!productId || isNaN(productId) || productId <= 0 || !imageId || isNaN(imageId) || imageId <= 0) {
        res.status(400).json({ error: 'Valid positive integer product ID and image ID are required' });
        return;
      }
      const result = await productService.deleteProductImage(productId, imageId);
      res.json(result);
    } catch (error) {
      console.error('[ProductController] Error deleting product image:', error);
      sendErrorFrom(res, error, 'Failed to delete image');
    }
  }

  /** DELETE /api/products/:id — Delete or archive product safely */
  async remove(req: Request, res: Response): Promise<void> {
    try {
      const id = Number(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      if (!id || isNaN(id) || id <= 0) {
        res.status(400).json({ error: 'Valid positive integer product ID is required' });
        return;
      }
      const result = await productService.deleteProduct(id);
      res.json(result);
    } catch (error) {
      console.error('[ProductController] Error deleting product:', error);
      sendErrorFrom(res, error, 'Failed to delete product');
    }
  }
}

export default new ProductController();