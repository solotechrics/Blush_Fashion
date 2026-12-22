import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const options = { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } };
const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true },
  description: { type: String, default: '' }, category: { type: String, required: true },
  designer: { type: String, default: 'Blush Atelier' }, basePrice: { type: Number, min: 0, required: true },
  images: [String], status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
}, options);
productSchema.virtual('variants', { ref: 'Variant', localField: '_id', foreignField: 'product' });
const variantSchema = new Schema({
  product: { ...ref('Product'), required: true, index: true }, sku: { type: String, required: true, unique: true },
  size: { type: String, required: true }, colorName: { type: String, required: true },
  colorValue: { type: String, required: true }, price: { type: Number, min: 0, required: true },
  stockQuantity: { type: Number, min: 0, required: true, default: 0 }, images: [String], angleImages: [String],
}, options);
const collectionSchema = new Schema({
  name: { type: String, required: true }, slug: { type: String, required: true, unique: true },
  season: String, year: Number, audience: String, description: String, coverImage: String,
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
}, options);
const lookSchema = new Schema({
  name: { type: String, required: true }, slug: { type: String, required: true, unique: true },
  collection: { ...ref('Collection'), required: true }, description: String, displayOrder: { type: Number, default: 0 },
  images: [String], colorImages: [{ _id: false, colorName: String, colorValue: String, images: [String] }],
  gallery: [String], products: [ref('Product')],
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
}, options);
const customerSchema = new Schema({
  name: { type: String, required: true }, email: { type: String, required: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
}, options);
customerSchema.set('toJSON', { transform: (_, ret) => { delete ret.passwordHash; return ret; } });
const bagSchema = new Schema({ customer: { ...ref('Customer'), unique: true }, items: [{ variant: ref('Variant'), quantity: { type: Number, min: 1 } }] }, options);
const orderSchema = new Schema({
  customer: ref('Customer'), contact: { name: String, email: String }, shipping: Schema.Types.Mixed,
  items: [{ product: ref('Product'), variant: ref('Variant'), name: String, sku: String, size: String, colorName: String, image: String, price: Number, quantity: Number }],
  total: Number, currency: { type: String, default: 'USD' }, paymentMethod: String,
  paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
  fulfillmentStatus: { type: String, enum: ['unfulfilled', 'processing', 'shipped', 'delivered', 'canceled'], default: 'unfulfilled' },
  paymentReference: String,
}, options);
export const Product = model('Product', productSchema);
export const Variant = model('Variant', variantSchema);
export const Collection = model('Collection', collectionSchema);
export const Look = model('Look', lookSchema);
export const Customer = model('Customer', customerSchema);
export const Bag = model('Bag', bagSchema);
export const Order = model('Order', orderSchema);
