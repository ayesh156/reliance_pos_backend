import { z } from 'zod';

/**
 * Product Variant Zod Schema (3-Tier Retail Pricing)
 * - costPrice: Shop acquisition/manufacturing cost (used for COGS & Net Profit)
 * - displayPrice: Marked/tag price displayed on the garment
 * - retailPrice: Default counter selling price (Sale Price)
 */
export const productVariantSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  size: z.string().optional().default('FREE'),
  color: z.string().optional().default('Default'),
  sku: z.string().optional(),
  barcode: z.string().nullable().optional(),
  costPrice: z.coerce.number().min(0).default(0),
  displayPrice: z.coerce.number().min(0).optional().default(0),
  retailPrice: z.coerce.number().min(0),
  wholesalePrice: z.coerce.number().min(0).optional().default(0),
  comparePrice: z.coerce.number().min(0).nullable().optional(),
  stock: z.coerce.number().int().min(0).default(0),
  imageUrl: z.string().optional(),
  imageUrls: z.array(z.string()).optional(),
  imageIndex: z.coerce.number().int().nullable().optional(),
  imageIndexes: z.array(z.coerce.number().int()).optional(),
});

/**
 * Zod Schema for Category ID Validation and Coercion
 */
export const categoryIdSchema = z.coerce
  .number({
    message: 'A valid positive integer categoryId is required',
  })
  .int('A valid positive integer categoryId is required')
  .positive('A valid positive integer categoryId is required');

/**
 * Zod Schema for Optional Brand ID Validation and Coercion
 */
export const brandIdSchema = z.preprocess(
  (val) => (val === '' || val === null || val === undefined || val === 'null' ? null : val),
  z.coerce.number().int().positive().nullable().optional()
);

/**
 * Product Creation Zod Schema
 */
export const createProductSchema = z.object({
  name: z
    .string({ message: 'Product title is required and cannot be blank' })
    .trim()
    .min(2, 'Product title must be between 2 and 200 characters')
    .max(200, 'Product title must be between 2 and 200 characters'),
  categoryId: categoryIdSchema,
  brandId: brandIdSchema,
  sourceType: z.enum(['IN_HOUSE', 'INDIAN', 'EXTERNAL']).optional().default('IN_HOUSE'),
  supplierName: z.string().trim().max(150).optional().nullable(),
  description: z.string().optional().nullable(),
  searchKey: z.string().optional().nullable(),
  isFeatured: z.union([z.boolean(), z.string()]).optional(),
  variants: z.union([z.string(), z.array(productVariantSchema), z.array(z.any())]).optional(),
});

/**
 * Product Update Zod Schema
 */
export const updateProductSchema = createProductSchema.partial().extend({
  categoryId: categoryIdSchema.optional(),
});

export const productQuerySchema = z.object({
  search: z.string().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  brandId: z.coerce.number().int().positive().optional(),
  sourceType: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductVariantInput = z.infer<typeof productVariantSchema>;
export type ProductQueryInput = z.infer<typeof productQuerySchema>;
