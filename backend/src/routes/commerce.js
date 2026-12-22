import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { Customer, Bag, Order } from '../models/index.js';
import { optionalCustomer, requireCustomer, issueToken, publicCustomer } from '../middleware/auth.js';
import { createOrder, HttpError, normalizeItems, quoteBag } from '../services/commerce.js';

export const commerce = Router();
commerce.use(optionalCustomer);
commerce.post('/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || !name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || typeof password !== 'string' || password.length < 8 || password.length > 72) throw new HttpError(400, 'Enter a name, valid email and password of 8–72 characters.');
  const customer = await Customer.create({ name: name.trim(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ data: { token: issueToken(customer), customer: publicCustomer(customer) } });
});
commerce.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Enter email and password.');
  const customer = await Customer.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!customer || !await bcrypt.compare(password, customer.passwordHash)) throw new HttpError(401, 'Email or password is incorrect.');
  res.json({ data: { token: issueToken(customer), customer: publicCustomer(customer) } });
});
commerce.get('/auth/me', requireCustomer, (req, res) => res.json({ data: publicCustomer(req.customer) }));
commerce.post('/bag/quote', async (req, res) => res.json({ data: await quoteBag(req.body.items) }));
commerce.get('/bag', requireCustomer, async (req, res) => {
  const bag = await Bag.findOne({ customer: req.customer._id }).lean();
  res.json({ data: bag?.items.map(i => ({ variantId: i.variant, quantity: i.quantity })) || [] });
});
commerce.put('/bag', requireCustomer, async (req, res) => {
  const items = req.body.items?.length ? normalizeItems(req.body.items) : [];
  if (items.length) await quoteBag(items);
  await Bag.findOneAndUpdate({ customer: req.customer._id }, { items: items.map(i => ({ variant: i.variantId, quantity: i.quantity })) }, { upsert: true, new: true });
  res.json({ data: items });
});
commerce.post('/orders', async (req, res) => {
  const order = await createOrder({ ...req.body, customer: req.customer?._id });
  res.status(201).json({ data: order });
});
commerce.get('/orders', requireCustomer, async (req, res) => res.json({ data: await Order.find({ customer: req.customer._id }).sort('-createdAt') }));
