import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Product, Variant, Look, Collection, Order } from '../models/index.js';
import { optionalCustomer, requireAdmin } from '../middleware/auth.js';
import { cancelOrder, HttpError } from '../services/commerce.js';

export const uploadDirectory = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadDirectory, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: uploadDirectory, filename: (_req, file, cb) => cb(null, `${randomUUID()}${({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' })[file.mimetype]}`) }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Upload a JPEG, PNG or WebP image.')),
});
export const admin = Router();
admin.use(optionalCustomer, requireAdmin);
admin.post('/uploads', upload.single('file'), (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose an image to upload.');
  res.status(201).json({ data: { url: `/uploads/${req.file.filename}` } });
});
admin.get('/overview', async (_req, res) => {
  const [recentOrders, lowStock, publishedCollections, sales] = await Promise.all([
    Order.find().sort('-createdAt').limit(8), Variant.find({ stockQuantity: { $lte: 5 } }).populate('product').limit(20),
    Collection.countDocuments({ status: 'published' }), Order.aggregate([{ $match: { paymentStatus: 'paid', fulfillmentStatus: { $ne: 'canceled' } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
  ]);
  res.json({ data: { recentOrders, lowStock, publishedCollections, salesTotal: sales[0]?.total || 0 } });
});
admin.get('/orders', async (_req, res) => res.json({ data: await Order.find().sort('-createdAt').limit(100) }));
admin.patch('/orders/:id', async (req, res) => {
  if (!['unfulfilled', 'processing', 'shipped', 'delivered'].includes(req.body.fulfillmentStatus)) throw new HttpError(400, 'Choose a valid fulfillment status.');
  const order = await Order.findOneAndUpdate({ _id: req.params.id, fulfillmentStatus: { $ne: 'canceled' } }, { fulfillmentStatus: req.body.fulfillmentStatus }, { new: true });
  if (!order) throw new HttpError(404, 'Order not found or canceled.');
  res.json({ data: order });
});
admin.post('/orders/:id/cancel', async (req, res) => res.json({ data: await cancelOrder(req.params.id) }));

const models = { products: Product, looks: Look, collections: Collection };
function getModel(req) {
  const model = models[req.params.type];
  if (!model) throw new HttpError(404, 'Unknown resource.');
  return model;
}
async function saveVariants(productId, variants) {
  if (!Array.isArray(variants)) return;
  const retained = [];
  for (const variant of variants) {
    const { _id, sku, size, colorName, colorValue, price, stockQuantity, images, angleImages } = variant;
    const fields = { sku, size, colorName, colorValue, price, stockQuantity, images, angleImages, product: productId };
    const saved = _id ? await Variant.findOneAndUpdate({ _id, product: productId }, fields, { new: true, runValidators: true }) : await Variant.create(fields);
    if (!saved) throw new HttpError(400, 'Variant does not belong to this product.');
    retained.push(saved._id);
  }
  await Variant.deleteMany({ product: productId, _id: { $nin: retained } });
}
async function hydrate(doc, type) {
  if (type === 'products') await doc.populate('variants');
  return doc;
}
admin.get('/:type', async (req, res) => {
  const model = getModel(req);
  const query = model.find().sort('-updatedAt').limit(200);
  if (req.params.type === 'products') query.populate('variants');
  res.json({ data: await query });
});
admin.post('/:type', async (req, res) => {
  const model = getModel(req);
  const { variants, ...fields } = req.body;
  const doc = await model.create(fields);
  if (req.params.type === 'products') await saveVariants(doc._id, variants);
  res.status(201).json({ data: await hydrate(doc, req.params.type) });
});
admin.patch('/:type/:id', async (req, res) => {
  const model = getModel(req);
  const { variants, ...fields } = req.body;
  const doc = await model.findByIdAndUpdate(req.params.id, fields, { new: true, runValidators: true });
  if (!doc) throw new HttpError(404, 'Item not found.');
  if (req.params.type === 'products') await saveVariants(doc._id, variants);
  res.json({ data: await hydrate(doc, req.params.type) });
});
admin.delete('/:type/:id', async (req, res) => {
  const model = getModel(req);
  const doc = await model.findByIdAndUpdate(req.params.id, { status: 'archived' }, { new: true });
  if (!doc) throw new HttpError(404, 'Item not found.');
  res.json({ data: doc });
});
