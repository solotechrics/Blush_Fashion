import mongoose from 'mongoose';
import { Product, Variant, Order, Bag } from '../models/index.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const money = (n) => Math.round(n * 100) / 100;
export function normalizeItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 100) fail(400, 'Add at least one item to your bag.');
  const merged = new Map();
  for (const item of items) {
    if (!mongoose.isValidObjectId(item.variantId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) fail(400, 'Each item needs a valid variant and quantity from 1 to 99.');
    const id = String(item.variantId);
    merged.set(id, (merged.get(id) || 0) + item.quantity);
    if (merged.get(id) > 99) fail(400, 'Maximum quantity per variant is 99.');
  }
  return [...merged].map(([variantId, quantity]) => ({ variantId, quantity }));
}
export async function quoteBag(items, session = null) {
  const normalized = normalizeItems(items);
  const variants = await Variant.find({ _id: { $in: normalized.map(i => i.variantId) } }).session(session).lean();
  const products = await Product.find({ _id: { $in: variants.map(v => v.product) }, status: 'published' }).session(session).lean();
  const lines = normalized.map(({ variantId, quantity }) => {
    const variant = variants.find(v => String(v._id) === variantId);
    const product = variant && products.find(p => String(p._id) === String(variant.product));
    if (!product) fail(409, 'An item is no longer available. Please update your bag.');
    if (variant.stockQuantity < quantity) fail(409, `${product.name} has only ${variant.stockQuantity} available in ${variant.size} / ${variant.colorName}.`);
    return { product, variant, quantity, subtotal: money(variant.price * quantity) };
  });
  return { items: lines, total: money(lines.reduce((sum, line) => sum + line.subtotal, 0)) };
}
// Payment adapters must return confirmation before an order can be marked paid.
export const paymentProviders = {
  simulated: { async confirm({ total }) { return { confirmed: true, reference: `simulated-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, total }; } },
};
export async function createOrder({ items, contact, shipping, paymentMethod, customer, expectedTotal }) {
  if (!contact?.name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact?.email || '') || !shipping?.address?.trim() || !shipping?.city?.trim() || !shipping?.country?.trim() || !shipping?.postalCode?.trim()) fail(400, 'Provide contact details and a complete shipping address.');
  const provider = paymentProviders[paymentMethod];
  if (!provider || paymentMethod !== 'simulated') fail(400, 'Choose the available simulated payment method.');
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      const quote = await quoteBag(items, session);
      if (expectedTotal !== undefined && (typeof expectedTotal !== 'number' || money(expectedTotal) !== quote.total)) fail(409, 'Prices have changed. Please review your bag before checking out.');
      for (const line of quote.items) {
        const result = await Variant.updateOne({ _id: line.variant._id, stockQuantity: { $gte: line.quantity } }, { $inc: { stockQuantity: -line.quantity } }, { session });
        if (!result.modifiedCount) fail(409, 'Stock changed. Please review your bag.');
      }
      const payment = await provider.confirm({ total: quote.total });
      const [created] = await Order.create([{
        customer, contact, shipping, paymentMethod, total: quote.total,
        paymentStatus: payment.confirmed ? 'paid' : 'pending', paymentReference: payment.reference,
        items: quote.items.map(({ product, variant, quantity }) => ({ product: product._id, variant: variant._id, name: product.name, sku: variant.sku, size: variant.size, colorName: variant.colorName, image: variant.images?.[0] || product.images?.[0], price: variant.price, quantity })),
      }], { session });
      order = created;
      if (customer) await Bag.deleteOne({ customer }, { session });
    });
  } finally { await session.endSession(); }
  return order;
}
export async function cancelOrder(id) {
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      order = await Order.findOneAndUpdate({ _id: id, fulfillmentStatus: { $in: ['unfulfilled', 'processing'] } }, { fulfillmentStatus: 'canceled' }, { new: true, session });
      if (!order) fail(409, 'Only unshipped orders can be canceled.');
      for (const item of order.items) await Variant.updateOne({ _id: item.variant }, { $inc: { stockQuantity: item.quantity } }, { session });
    });
  } finally { await session.endSession(); }
  return order;
}
