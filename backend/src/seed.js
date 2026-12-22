import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/database.js';
import { Product, Variant, Collection, Look, Customer } from './models/index.js';
import { makeSeeds } from './seed-data.js';

await connectDatabase();
try {
  const seed = makeSeeds();
  const collections = [];
  for (const item of seed.collections) collections.push(await Collection.findOneAndUpdate({ slug: item.slug }, item, { upsert: true, new: true, runValidators: true }));
  const products = [];
  for (const [i, item] of seed.products.entries()) {
    const product = await Product.findOneAndUpdate({ slug: item.slug }, item, { upsert: true, new: true, runValidators: true });
    products.push(product);
    for (const variant of seed.variants[i]) await Variant.findOneAndUpdate({ sku: variant.sku }, { ...variant, product: product._id }, { upsert: true, new: true, runValidators: true });
  }
  for (const { collectionIndex, productIndexes, image, colorName, colorValue, ...look } of seed.looks) {
    await Look.findOneAndUpdate({ slug: look.slug }, { ...look, collection: collections[collectionIndex]._id, products: productIndexes.map(i => products[i]._id), images: [image], colorImages: [{ colorName, colorValue, images: [image] }], status: 'published' }, { upsert: true, new: true, runValidators: true });
  }
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await Customer.findOneAndUpdate({ email: process.env.ADMIN_EMAIL.toLowerCase() }, { name: 'Blush Designer', role: 'admin', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12) }, { upsert: true });
  }
  console.log('Seeded two collections, eight looks and twelve products.');
} finally { await mongoose.disconnect(); }
