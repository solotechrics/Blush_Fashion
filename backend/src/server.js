import 'dotenv/config';
import { connectDatabase } from './config/database.js';
import { createApp } from './app.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) throw new Error('Set JWT_SECRET to at least 16 characters.');
await connectDatabase();
const port = process.env.PORT || 4000;
createApp().listen(port, () => console.log(`Blush API listening on ${port}`));
