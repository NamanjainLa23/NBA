// The event on sale and what each tier costs.
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = path.join(ROOT, '.env');
if (existsSync(env)) process.loadEnvFile(env);

export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'server', 'data');

export const EVENT = {
  id: 'hca-2027-01-16',
  title: 'Lakers vs Visitors',
  venue: 'Harbor City Arena',
  date: 'Saturday, 16 January 2027',
  time: '7:30 PM',
  doors: '6:00 PM',
  currency: 'USD',
};

// Benches and the scorer's table have no price, so they cannot be booked.
export const TIERS = {
  Courtside: { price: 950, gate: 'VIP Entrance' },
  Skybox: { price: 420, gate: 'Suite Lobby' },
  Lower: { price: 180, gate: 'Gate A' },
  Club: { price: 120, gate: 'Gate B' },
  Upper: { price: 55, gate: 'Gate C' },
};

export const NOTICE = 'Demo booking: no payment was taken and this ticket is not valid for admission.';
