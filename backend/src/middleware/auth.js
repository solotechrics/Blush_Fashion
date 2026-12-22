import jwt from 'jsonwebtoken';
import { Customer } from '../models/index.js';
import { HttpError } from '../services/commerce.js';

export const publicCustomer = (customer) => ({ _id: customer._id, name: customer.name, email: customer.email, role: customer.role });
export function issueToken(customer) {
  return jwt.sign({ sub: String(customer._id) }, process.env.JWT_SECRET, { expiresIn: '7d' });
}
export async function optionalCustomer(req, _res, next) {
  try {
    const header = req.get('authorization');
    if (header) {
      const token = header.startsWith('Bearer ') && header.slice(7);
      let claims;
      try { claims = jwt.verify(token, process.env.JWT_SECRET); } catch { throw new HttpError(401, 'Please sign in again.'); }
      req.customer = await Customer.findById(claims.sub);
      if (!req.customer) throw new HttpError(401, 'Please sign in again.');
    }
    next();
  } catch (error) { next(error); }
}
export function requireCustomer(req, _res, next) {
  if (!req.customer) return next(new HttpError(401, 'Please sign in to continue.'));
  next();
}
export function requireAdmin(req, _res, next) {
  if (req.customer?.role !== 'admin') return next(new HttpError(403, 'Designer access is required.'));
  next();
}
