// The booking API, as a (req, res, next) handler shared by the Vite dev server and server/index.js.
import { buildSeatMap } from '../src/seatmap.js';
import { EVENT, TIERS } from './config.js';
import { openStore } from './db.js';
import { buildTicket, ticketPdf } from './ticket.js';
import { sendTicket } from './mail.js';

class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function createApi() {
  const store = openStore();
  const seats = new Map(buildSeatMap().map((s) => [s.id, s]));

  // a booking sends mail to whatever address is typed, so limit how fast one client can do it
  const recent = new Map();
  function throttle(req) {
    const who = req.socket.remoteAddress;
    const since = Date.now() - 10 * 60 * 1000;
    const hits = (recent.get(who) || []).filter((t) => t > since);
    if (hits.length >= 20) throw new Refused(429, 'Too many requests. Please try again in a few minutes.');
    recent.set(who, [...hits, Date.now()]);
  }

  const ticketFor = (booking) => buildTicket(booking, seats.get(booking.seat_id));

  // the booking is already committed: a mail problem must never undo it
  async function email(token) {
    store.setEmailStatus(token, 'sending');
    try {
      store.setEmailStatus(token, await sendTicket(await ticketFor(store.get(token))));
    } catch (error) {
      console.error('Ticket email failed:', error.message);
      store.setEmailStatus(token, 'failed');
    }
  }

  async function body(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) throw new Refused(415, 'Send JSON.');
    let text = '';
    for await (const chunk of req) {
      text += chunk;
      if (text.length > 4096) throw new Refused(413, 'Request too large.');
    }
    try { return JSON.parse(text) ?? {}; } catch { throw new Refused(400, 'Invalid JSON.'); }
  }

  async function book(req) {
    const input = await body(req);
    const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
    const address = String(input.email ?? '').trim();
    const requestId = String(input.requestId ?? '');
    const seat = seats.get(String(input.seatId));
    if (!/^[\w-]{8,64}$/.test(requestId)) throw new Refused(400, 'Missing request id.');
    if (!seat) throw new Refused(404, 'No such seat.');
    if (!TIERS[seat.tier]) throw new Refused(409, 'This seat is not for sale.');
    if (name.length < 2 || name.length > 60) throw new Refused(400, 'Enter your name (2 to 60 characters).');
    if (address.length > 120 || !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(address)) {
      throw new Refused(400, 'Enter a valid email address.');
    }
    // a repeated click or retry returns the booking it already made
    const repeat = store.getByRequest(requestId);
    if (repeat) {
      if (repeat.seat_id !== seat.id || repeat.email !== address) throw new Refused(409, 'Request id already used.');
      return ticketFor(repeat);
    }
    throttle(req);
    const booking = store.book({
      requestId, eventId: EVENT.id, seatId: seat.id, name, email: address, price: TIERS[seat.tier].price,
    });
    if (!booking) throw new Refused(409, 'Sorry, this seat has just been booked. Please pick another.');
    email(booking.token);
    return ticketFor(booking);
  }

  function found(token) {
    const booking = store.get(token);
    if (!booking || booking.event_id !== EVENT.id) throw new Refused(404, 'Booking not found.');
    return booking;
  }

  const json = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  return async function api(req, res, next) {
    const { pathname } = new URL(req.url, 'http://local');
    if (!pathname.startsWith('/api/')) return next();
    try {
      const [, , resource, id, action] = pathname.split('/');
      if (req.method === 'GET' && resource === 'availability') {
        return json(res, 200, {
          event: EVENT,
          prices: Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [k, v.price])),
          booked: store.bookedSeats(EVENT.id),
        });
      }
      if (req.method === 'GET' && resource === 'seats' && id) {
        const seat = seats.get(decodeURIComponent(id));
        if (!seat) throw new Refused(404, 'No such seat.');
        const tier = TIERS[seat.tier];
        const state = !tier ? 'not-for-sale' : store.isBooked(EVENT.id, seat.id) ? 'booked' : 'available';
        return json(res, 200, { id: seat.id, status: state, price: tier?.price ?? null, currency: EVENT.currency });
      }
      if (resource === 'bookings') {
        if (req.method === 'POST' && !id) return json(res, 201, await book(req));
        if (req.method === 'GET' && id && !action) return json(res, 200, await ticketFor(found(id)));
        if (req.method === 'GET' && action === 'pdf') {
          const ticket = await ticketFor(found(id));
          const pdf = await ticketPdf(ticket);
          res.writeHead(200, {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="ticket-${ticket.ref}.pdf"`,
            'Cache-Control': 'no-store',
          });
          return res.end(pdf);
        }
        if (req.method === 'POST' && action === 'resend') {
          await body(req);
          const booking = found(id);
          if (booking.email_status !== 'sending') {
            throttle(req);
            email(booking.token);
          }
          return json(res, 202, await ticketFor(store.get(booking.token)));
        }
      }
      throw new Refused(404, 'Not found.');
    } catch (error) {
      if (!(error instanceof Refused)) console.error(error);
      return json(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
    }
  };
}
