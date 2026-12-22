import { Router } from 'express';
import { Product, Variant, Look, Collection } from '../models/index.js';
import { HttpError } from '../services/commerce.js';

export const catalog = Router();
const productPopulate = { path: 'products', match: { status: 'published' }, populate: { path: 'variants' } };
const lookQuery = (filter) => Look.find(filter).populate('collection').populate(productPopulate);
const pagination = (query) => {
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(Number(query.limit) || 12)));
  return { page, limit, skip: (page - 1) * limit };
};
async function list(res, query, count, p) {
  const [data, total] = await Promise.all([query.skip(p.skip).limit(p.limit), count]);
  res.json({ data, meta: { page: p.page, limit: p.limit, total, pages: Math.ceil(total / p.limit) } });
}
catalog.get('/collections', async (_req, res) => res.json({ data: await Collection.find({ status: 'published' }).sort({ createdAt: 1 }) }));
catalog.get('/collections/:slug', async (req, res) => {
  const collection = await Collection.findOne({ slug: req.params.slug, status: 'published' });
  if (!collection) throw new HttpError(404, 'Collection not found.');
  const looks = await lookQuery({ collection: collection._id, status: 'published' }).sort('displayOrder');
  res.json({ data: { ...collection.toObject(), looks } });
});
catalog.get('/looks', async (req, res) => {
  const filter = { status: 'published' };
  if (req.query.collection) {
    const collection = await Collection.findOne({ slug: req.query.collection, status: 'published' });
    if (!collection) throw new HttpError(404, 'Collection not found.');
    filter.collection = collection._id;
  }
  const p = pagination(req.query);
  await list(res, lookQuery(filter).sort('displayOrder'), Look.countDocuments(filter), p);
});
catalog.get('/looks/:slug', async (req, res) => {
  const look = await Look.findOne({ slug: req.params.slug, status: 'published' }).populate('collection').populate(productPopulate);
  if (!look) throw new HttpError(404, 'Look not found.');
  res.json({ data: look });
});
catalog.get('/products', async (req, res) => {
  const filter = { status: 'published' };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.search) {
    const escaped = String(req.query.search).slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.name = { $regex: escaped, $options: 'i' };
  }
  const p = pagination(req.query);
  await list(res, Product.find(filter).populate('variants').sort('name'), Product.countDocuments(filter), p);
});
catalog.get('/products/:slug', async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug, status: 'published' }).populate('variants');
  if (!product) throw new HttpError(404, 'Product not found.');
  res.json({ data: product });
});
