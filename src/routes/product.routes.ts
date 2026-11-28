import { Router } from 'express';
import path from 'path';
import multer from 'multer';
import productController from '../controllers/product.controller.ts';
import { ensureUploadDir } from '../utils/fileHandler.ts';
import { MAX_IMAGE_UPLOAD_BYTES, MAX_PRODUCT_IMAGES } from '../config/constants.ts';
import { verifyToken, requireRole } from '../middleware/auth.middleware.ts';

const router = Router();

// Multer storage
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ensureUploadDir('products')),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`);
  },
});
// Strict image filter blocking executable uploads (Prevent RCE and Malicious Scripts)
const fileFilter = (
  _req: any,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedMimes.includes(file.mimetype) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only secure image formats (.jpg, .jpeg, .png, .webp) are allowed'));
  }
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_UPLOAD_BYTES },
  fileFilter,
});

// ── Authenticated Catalog Reads (ADMIN & CASHIER) ──
router.get('/', verifyToken, productController.getAll);
router.get('/:id', verifyToken, productController.getById);

// ── Protected Routes (Admin Management Only — Cashiers have read-only catalog access) ──
router.post(
  '/',
  verifyToken,
  requireRole('ADMIN'),
  upload.array('imageFiles', MAX_PRODUCT_IMAGES),
  productController.create
);

router.put(
  '/:id',
  verifyToken,
  requireRole('ADMIN'),
  upload.array('imageFiles', MAX_PRODUCT_IMAGES),
  productController.update
);


// ── Dedicated Product & Variant Image Upload ──
router.post(
  '/:id/images',
  verifyToken,
  requireRole('ADMIN'),
  upload.any(),
  productController.uploadImage
);

router.post(
  '/:productId/images',
  verifyToken,
  requireRole('ADMIN'),
  upload.any(),
  productController.uploadImage
);

router.post(
  '/upload-image',
  verifyToken,
  requireRole('ADMIN'),
  upload.any(),
  productController.uploadImage
);

router.delete(
  '/:productId/images/:imageId',
  verifyToken,
  requireRole('ADMIN'),
  productController.deleteImage
);

router.delete(
  '/:id',
  verifyToken,
  requireRole('ADMIN'),
  productController.remove
);

export default router;