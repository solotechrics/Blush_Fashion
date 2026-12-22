import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Product, Variant, Collection, Look, Customer } from '../src/models/index.js';
import { cancelOrder } from '../src/services/commerce.js';

let daemon, directory, app, product, first, second;
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
async function unusedPort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
before(async () => {
  process.env.JWT_SECRET = 'test-only-local-secret-long-enough';
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    directory = await mkdtemp(path.join(tmpdir(), 'blush-test-'));
    const port = await unusedPort();
    daemon = spawn('mongod', ['--dbpath', directory, '--port', String(port), '--bind_ip', '127.0.0.1', '--replSet', 'rs0'], { stdio: 'ignore' });
    let spawnError;
    daemon.on('error', error => { spawnError = error; });
    const direct = `mongodb://127.0.0.1:${port}/admin?directConnection=true`;
    for (let i = 0; i < 60; i++) {
      if (spawnError) throw new Error('Install mongod or set MONGODB_TEST_URI for integration tests.');
      try { await mongoose.connect(direct, { serverSelectionTimeoutMS: 500 }); break; } catch { await pause(250); }
    }
    await mongoose.connection.db.admin().command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    await mongoose.disconnect();
    uri = `mongodb://127.0.0.1:${port}/blush_test?replicaSet=rs0`;
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  if (!mongoose.connection.name.includes('test')) throw new Error('Test database name must contain test.');
  await mongoose.connection.dropDatabase();
  const collection = await Collection.create({ name: 'Fall', slug: 'fall', status: 'published' });
  product = await Product.create({ name: 'Trench', slug: 'trench', category: 'Outerwear', basePrice: 100, status: 'published' });
  first = await Variant.create({ product: product._id, sku: 'T-S', size: 'S', colorName: 'Ivory', colorValue: '#eee', price: 100, stockQuantity: 4 });
  second = await Variant.create({ product: product._id, sku: 'T-M', size: 'M', colorName: 'Ivory', colorValue: '#eee', price: 120, stockQuantity: 2 });
  await Look.create({ name: 'Celine', slug: 'celine', collection: collection._id, products: [product._id], status: 'published' });
  app = createApp();
});
after(async () => {
  await mongoose.disconnect();
  if (daemon) { daemon.kill(); await new Promise(resolve => daemon.once('exit', resolve)); }
  if (directory) await rm(directory, { recursive: true, force: true });
});
test('catalog returns published collections, looks and paginated products', async () => {
  const collection = await request(app).get('/api/collections/fall').expect(200);
  assert.equal(collection.body.data.looks[0].products[0].variants.length, 2);
  const products = await request(app).get('/api/products?search=trench&limit=1').expect(200);
  assert.equal(products.body.meta.total, 1);
  await request(app).get('/api/products/missing').expect(404);
});
test('bag quotes use current variant prices and combine duplicate lines', async () => {
  const response = await request(app).post('/api/bag/quote').send({ items: [{ variantId: first.id, quantity: 1 }, { variantId: first.id, quantity: 2 }, { variantId: second.id, quantity: 1 }] }).expect(200);
  assert.equal(response.body.data.total, 420);
  assert.equal(response.body.data.items.length, 2);
  await request(app).post('/api/bag/quote').send({ items: [{ variantId: second.id, quantity: 3 }] }).expect(409);
});
test('checkout snapshots totals, reserves inventory and cancellation restores it once', async () => {
  const details = { contact: { name: 'Ada', email: 'ada@example.com' }, shipping: { address: '12 Studio Lane', city: 'Lagos', country: 'Nigeria', postalCode: '100001' }, paymentMethod: 'simulated' };
  const response = await request(app).post('/api/orders').send({ ...details, total: 1, items: [{ variantId: first.id, quantity: 1 }, { variantId: second.id, quantity: 1 }] }).expect(201);
  assert.equal(response.body.data.total, 220);
  assert.equal(response.body.data.paymentStatus, 'paid');
  assert.equal((await Variant.findById(first.id)).stockQuantity, 3);
  await cancelOrder(response.body.data._id);
  assert.equal((await Variant.findById(first.id)).stockQuantity, 4);
  await assert.rejects(() => cancelOrder(response.body.data._id));
  await request(app).post('/api/orders').send({ ...details, items: [{ variantId: second.id, quantity: 9 }] }).expect(409);
  await request(app).post('/api/orders').send({ ...details, expectedTotal: 1, items: [{ variantId: second.id, quantity: 1 }] }).expect(409);
  assert.equal((await Variant.findById(second.id)).stockQuantity, 2);
});
test('customer history and designer publishing use the API', async () => {
  const signup = await request(app).post('/api/auth/register').send({ name: 'Ada', email: 'ada@example.com', password: 'local-test-password' }).expect(201);
  const token = signup.body.data.token;
  await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({
    contact: { name: 'Ada', email: 'ada@example.com' }, shipping: { address: '12 Studio Lane', city: 'Lagos', country: 'Nigeria', postalCode: '100001' },
    paymentMethod: 'simulated', items: [{ variantId: first.id, quantity: 1 }],
  }).expect(201);
  const history = await request(app).get('/api/orders').set('Authorization', `Bearer ${token}`).expect(200);
  assert.equal(history.body.data.length, 1);
  await request(app).get('/api/admin/products').set('Authorization', `Bearer ${token}`).expect(403);
  await Customer.updateOne({ email: 'ada@example.com' }, { role: 'admin' });
  const created = await request(app).post('/api/admin/products').set('Authorization', `Bearer ${token}`).send({ name: 'Scarf', slug: 'scarf', category: 'Accessories', basePrice: 30, status: 'draft', variants: [{ sku: 'SC-1', size: 'One size', colorName: 'Ink', colorValue: '#222', price: 30, stockQuantity: 3 }] }).expect(201);
  await request(app).patch(`/api/admin/products/${created.body.data._id}`).set('Authorization', `Bearer ${token}`).send({ status: 'published' }).expect(200);
  await request(app).get('/api/products/scarf').expect(200);
  const collection = await Collection.findOne({ slug: 'fall' });
  await request(app).post('/api/admin/looks').set('Authorization', `Bearer ${token}`).send({ name: 'Scarf Look', slug: 'scarf-look', collection: collection.id, products: [created.body.data._id], status: 'published' }).expect(201);
  await request(app).get('/api/looks/scarf-look').expect(200);
});
