// Bookings in SQLite. UNIQUE(event_id, seat_id) is what makes double booking impossible.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomBytes, randomInt } from 'node:crypto';
import { DATA_DIR } from './config.js';

export function openStore() {
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, 'bookings.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS bookings (
      token TEXT PRIMARY KEY,        -- secret used in URLs
      ref TEXT NOT NULL UNIQUE,      -- printed on the ticket
      request_id TEXT NOT NULL UNIQUE,
      event_id TEXT NOT NULL,
      seat_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      price INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      email_status TEXT NOT NULL DEFAULT 'sending',
      UNIQUE (event_id, seat_id)
    );
  `);

  const byToken = db.prepare('SELECT * FROM bookings WHERE token = ?');
  const byRequest = db.prepare('SELECT * FROM bookings WHERE request_id = ?');
  const bySeat = db.prepare('SELECT 1 FROM bookings WHERE event_id = ? AND seat_id = ?');
  const taken = db.prepare('SELECT seat_id FROM bookings WHERE event_id = ?');
  const insert = db.prepare(`INSERT INTO bookings
    (token, ref, request_id, event_id, seat_id, name, email, price, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const status = db.prepare('UPDATE bookings SET email_status = ? WHERE token = ?');

  // no 0/O or 1/I, so a reference can be read out at the gate
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newRef = () => `HCA-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;

  return {
    get: (token) => byToken.get(token),
    getByRequest: (id) => byRequest.get(id),
    isBooked: (event, seat) => !!bySeat.get(event, seat),
    bookedSeats: (event) => taken.all(event).map((r) => r.seat_id),
    setEmailStatus: (token, value) => status.run(value, token),
    /** The new booking, or null if the seat has already been taken. */
    book({ requestId, eventId, seatId, name, email, price }) {
      const token = randomBytes(18).toString('base64url');
      try {
        insert.run(token, newRef(), requestId, eventId, seatId, name, email, price, new Date().toISOString());
      } catch (error) {
        if (/UNIQUE constraint failed: bookings\.event_id, bookings\.seat_id/.test(error.message)) return null;
        throw error;
      }
      return byToken.get(token);
    },
    close: () => db.close(),
  };
}
