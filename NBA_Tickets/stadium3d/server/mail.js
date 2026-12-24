// Sends the ticket over SMTP. With no SMTP settings the message is written to disk instead.
import nodemailer from 'nodemailer';
import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { ticketPdf } from './ticket.js';

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

const transport = SMTP_HOST
  ? nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT) === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  })
  : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Resolves to 'sent', or 'saved' when email is not configured. Throws if sending fails. */
export async function sendTicket(t) {
  const rows = [
    ['Booking reference', t.ref],
    ['Event', t.event.title],
    ['Venue', t.event.venue],
    ['Date', `${t.event.date}, ${t.event.time} (doors ${t.event.doors})`],
    ['Seat', `${t.seat.tier} · Section ${t.seat.section} · Row ${t.seat.row} · Seat ${t.seat.number}`],
    ['Entry', t.gate],
    ['Ticket holder', t.name],
    ['Price', t.price],
  ];
  const info = await transport.sendMail({
    from: MAIL_FROM || SMTP_USER || 'Harbor City Arena <tickets@example.com>',
    to: { name: t.name, address: t.email },
    subject: `Your ticket ${t.ref}: ${t.event.title}`,
    text: `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nYour ticket is attached as a PDF.\n${t.notice}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;border:1px solid #ddd;border-radius:10px;overflow:hidden">
<div style="background:#3a1d6e;color:#ffc53d;padding:16px 20px;font-size:20px;font-weight:bold">${escape(t.event.title)}</div>
<div style="padding:16px 20px"><table cellpadding="4">${rows.map(([k, v]) =>
    `<tr><td style="color:#777">${escape(k)}</td><td><b>${escape(v)}</b></td></tr>`).join('')}</table>
<p style="text-align:center"><img src="cid:qr" width="180" height="180" alt="QR code for ${escape(t.ref)}"></p>
<p style="color:#b00020;font-size:12px">${escape(t.notice)}</p></div></div>`,
    attachments: [
      { filename: 'qr.png', content: Buffer.from(t.qr.split(',')[1], 'base64'), cid: 'qr' },
      { filename: `ticket-${t.ref}.pdf`, content: await ticketPdf(t), contentType: 'application/pdf' },
    ],
  });
  if (SMTP_HOST) return 'sent';
  const outbox = path.join(DATA_DIR, 'outbox');
  mkdirSync(outbox, { recursive: true });
  await writeFile(path.join(outbox, `${t.ref}.eml`), info.message);
  return 'saved';
}
