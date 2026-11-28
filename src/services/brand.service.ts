import { prisma } from '../lib/prisma.ts';
import { HttpException } from '../middleware/error.middleware.ts';

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export class BrandService {
  /**
   * Fetch all active brands with product count
   */
  async getAll(includeInactive = false) {
    return prisma.brand.findMany({
      where: includeInactive ? {} : { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { products: true },
        },
      },
      orderBy: { name: 'asc' },
      take: 300,
    });
  }

  /**
   * Fetch single brand by ID
   */
  async getById(id: number) {
    const brand = await prisma.brand.findUnique({
      where: { id },
      include: {
        _count: { select: { products: true } },
      },
    });
    if (!brand) throw new HttpException(404, 'Brand not found');
    return brand;
  }

  /**
   * Create a new brand with unique name/slug validation
   */
  async create(data: { name: string; description?: string | null; isActive?: boolean }) {
    const cleanName = String(data.name || '').trim();
    if (!cleanName) throw new HttpException(400, 'Brand name is required');

    const slug = generateSlug(cleanName);
    if (!slug) throw new HttpException(400, 'Brand name must contain alphanumeric characters');

    const existing = await prisma.brand.findFirst({
      where: { OR: [{ name: cleanName }, { slug }] },
    });
    if (existing) {
      throw new HttpException(409, 'A brand with this name or slug already exists');
    }

    return prisma.brand.create({
      data: {
        name: cleanName,
        slug,
        description: data.description?.trim() || null,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      },
      include: {
        _count: { select: { products: true } },
      },
    });
  }

  /**
   * Update an existing brand
   */
  async update(id: number, data: { name?: string; description?: string | null; isActive?: boolean }) {
    const existing = await prisma.brand.findUnique({ where: { id } });
    if (!existing) throw new HttpException(404, 'Brand not found');

    const cleanName = data.name !== undefined ? String(data.name).trim() : existing.name;
    if (!cleanName) throw new HttpException(400, 'Brand name cannot be empty');

    let slug = existing.slug;
    if (data.name !== undefined) {
      slug = generateSlug(cleanName);
      if (!slug) throw new HttpException(400, 'Brand name must contain alphanumeric characters');

      const duplicate = await prisma.brand.findFirst({
        where: {
          id: { not: id },
          OR: [{ name: cleanName }, { slug }],
        },
      });
      if (duplicate) {
        throw new HttpException(409, 'Another brand with this name or slug already exists');
      }
    }

    return prisma.brand.update({
      where: { id },
      data: {
        name: cleanName,
        slug,
        description: data.description !== undefined ? data.description?.trim() || null : existing.description,
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : existing.isActive,
      },
      include: {
        _count: { select: { products: true } },
      },
    });
  }

  /**
   * Delete a brand (protected when linked to existing products)
   */
  async remove(id: number) {
    const brand = await prisma.brand.findUnique({
      where: { id },
      include: {
        _count: { select: { products: true } },
      },
    });

    if (!brand) throw new HttpException(404, 'Brand not found');
    if (brand._count.products > 0) {
      throw new HttpException(
        409,
        `Cannot delete brand "${brand.name}" because it is linked to ${brand._count.products} product(s). Reassign or remove those products first.`
      );
    }

    await prisma.brand.delete({ where: { id } });
    return { success: true, message: 'Brand deleted successfully.' };
  }
}

export const brandService = new BrandService();
