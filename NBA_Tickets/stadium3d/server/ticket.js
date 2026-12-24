// One booking turned into the things a fan sees: ticket data, QR code and PDF.
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { EVENT, TIERS, NOTICE } from './config.js';

export async function buildTicket(booking, seat) {
  const ticket = {
    token: booking.token,
    ref: booking.ref,
    event: EVENT,
    seat: { id: seat.id, tier: seat.tier, section: seat.section, row: seat.row, number: seat.number },
    gate: TIERS[seat.tier].gate,
    price: `${booking.price.toFixed(2)} ${EVENT.currency}`,
    name: booking.name,
    email: booking.email,
    bookedAt: booking.created_at,
    emailStatus: booking.email_status,
    notice: NOTICE,
  };
  ticket.qr = await QRCode.toDataURL(`${ticket.ref}|${EVENT.id}|${seat.id}`, { width: 360, margin: 1 });
  return ticket;
}

export function ticketPdf(t) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [620, 300], margin: 0 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, 620, 70).fill('#3a1d6e');
    doc.fillColor('#ffc53d').font('Helvetica-Bold').fontSize(22).text(t.event.title, 24, 16);
    doc.fillColor('#ffffff').font('Helvetica').fontSize(11)
      .text(`${t.event.venue}  |  ${t.event.date}  |  ${t.event.time} (doors ${t.event.doors})`, 24, 46);

    const field = (label, value, x, y, width = 100, size = 15) => {
      doc.fillColor('#777777').font('Helvetica').fontSize(8).text(label.toUpperCase(), x, y, { width });
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(size).text(String(value), x, y + 11, { width });
    };
    field('Section', t.seat.section, 24, 90);
    field('Row', t.seat.row, 134, 90);
    field('Seat', t.seat.number, 204, 90);
    field('Tier', t.seat.tier, 274, 90);
    field('Ticket holder', t.name, 24, 138, 390, 13);
    field('Entry', t.gate, 24, 182, 150, 13);
    field('Price', t.price, 204, 182, 150, 13);
    field('Booking reference', t.ref, 24, 226, 180, 13);
    field('Booked', new Date(t.bookedAt).toUTCString(), 204, 226, 220, 10);

    doc.moveTo(440, 82).lineTo(440, 268).dash(4, { space: 4 }).stroke('#bbbbbb').undash();
    doc.image(Buffer.from(t.qr.split(',')[1], 'base64'), 458, 96, { width: 142 });
    doc.fillColor('#111111').font('Helvetica-Bold').fontSize(10).text(t.ref, 458, 244, { width: 142, align: 'center' });
    doc.fillColor('#b00020').font('Helvetica').fontSize(8).text(t.notice, 24, 278, { width: 572 });
    doc.end();
  });
}
