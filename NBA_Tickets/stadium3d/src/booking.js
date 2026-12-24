// Availability, the checkout form and the on-screen ticket. The server is the authority on all of it.
const $ = (id) => document.getElementById(id);
const SAVED = 'hca-tickets'; // booking tokens made in this browser

async function request(url, data) {
  const response = await fetch(url, data && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'The booking server is not responding.'), { status: response.status });
  return result;
}

const readSaved = () => {
  try { return JSON.parse(localStorage.getItem(SAVED)) || []; } catch { return []; }
};

const EMAIL_TEXT = {
  sending: (t) => `Emailing your ticket to ${t.email}…`,
  sent: (t) => `Ticket emailed to ${t.email}. Check spam if you don't see it.`,
  saved: () => 'Email is not set up on this server, so nothing was sent. A copy is in server/data/outbox/.',
  failed: (t) => `We could not email ${t.email}. Your booking is safe: download the PDF or try resending.`,
};

export function createBooking(seatMap) {
  let info = null; // { event, prices, booked }
  let seat = null; // selected seat
  let ticket = null;
  let requestId = null;

  const checkout = $('checkout'), view = $('ticket');
  const money = (n) => `${n.toLocaleString()} ${info.event.currency}`;
  const describe = (s) => `${s.tier} · Section ${s.section} · Row ${s.row} · Seat ${s.number}`;

  function render() {
    const button = $('book'), status = $('availability');
    button.disabled = true;
    if (!info) { status.textContent = 'Booking is unavailable: no server.'; return; }
    if (!seat) { status.textContent = `${info.event.title} · ${info.event.date}`; return; }
    const price = info.prices[seat.tier];
    if (!price) status.textContent = 'Not for sale';
    else if (info.booked.has(seat.id)) status.textContent = 'Already booked';
    else {
      status.textContent = `Available · ${money(price)}`;
      button.disabled = false;
    }
    status.className = button.disabled ? 'taken' : 'free';
  }

  async function refresh() {
    try {
      const data = await request('/api/availability');
      info = { ...data, booked: new Set(data.booked) };
      seatMap.setSold(data.booked.map((id) => seatMap.indexOf(id)));
    } catch {
      info = null;
    }
    render();
  }

  // ---- checkout form --------------------------------------------------------
  $('book').addEventListener('click', async () => {
    await refresh(); // check again at the moment of booking
    if ($('book').disabled) return;
    const e = info.event;
    requestId = crypto.randomUUID();
    checkout.dataset.seat = seat.id;
    $('c-event').textContent = `${e.title} · ${e.venue} · ${e.date}, ${e.time}`;
    $('c-seat').textContent = describe(seat);
    $('c-price').textContent = `${money(info.prices[seat.tier])} · no payment needed for this demo`;
    $('c-error').textContent = '';
    checkout.showModal();
  });
  $('c-cancel').addEventListener('click', () => checkout.close());
  $('c-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submit = $('c-confirm');
    submit.disabled = true;
    $('c-error').textContent = '';
    try {
      const booked = await request('/api/bookings', {
        seatId: checkout.dataset.seat, name: $('c-name').value, email: $('c-email').value, requestId,
      });
      localStorage.setItem(SAVED, JSON.stringify([booked.token, ...readSaved().filter((t) => t !== booked.token)]));
      checkout.close();
      showTicket(booked);
    } catch (error) {
      $('c-error').textContent = error.message;
    }
    submit.disabled = false;
    refresh();
  });

  // ---- ticket ---------------------------------------------------------------
  function showTicket(t) {
    ticket = t;
    const set = (id, value) => { $(id).textContent = value; };
    set('t-title', t.event.title);
    set('t-when', `${t.event.venue} · ${t.event.date} · ${t.event.time} (doors ${t.event.doors})`);
    set('t-section', t.seat.section);
    set('t-row', t.seat.row);
    set('t-seat', t.seat.number);
    set('t-tier', t.seat.tier);
    set('t-name', t.name);
    set('t-email', t.email);
    set('t-gate', t.gate);
    set('t-price', t.price);
    set('t-booked', new Date(t.bookedAt).toLocaleString());
    set('t-ref', t.ref);
    set('t-notice', t.notice);
    $('t-qr').src = t.qr;
    $('t-pdf').href = `/api/bookings/${t.token}/pdf`;
    renderEmail();
    if (!view.open) view.showModal();
    follow(t.token);
  }

  function renderEmail() {
    $('t-status').textContent = EMAIL_TEXT[ticket.emailStatus](ticket);
    $('t-resend').disabled = ticket.emailStatus === 'sending';
  }

  // the email goes out after the booking: watch for how it went
  async function follow(token) {
    while (ticket.token === token && ticket.emailStatus === 'sending' && view.open) {
      await new Promise((r) => setTimeout(r, 1000));
      try {
        const latest = await request(`/api/bookings/${token}`);
        if (ticket.token !== token) return;
        ticket = latest;
        renderEmail();
      } catch { return; }
    }
  }

  $('t-close').addEventListener('click', () => view.close());
  $('t-print').addEventListener('click', () => print());
  $('t-resend').addEventListener('click', async () => {
    try {
      ticket = await request(`/api/bookings/${ticket.token}/resend`, {});
      renderEmail();
      follow(ticket.token);
    } catch (error) {
      $('t-status').textContent = error.message;
    }
  });

  // ---- tickets booked earlier in this browser -------------------------------
  let shown = 0;
  $('mine').addEventListener('click', async () => {
    const tokens = readSaved();
    for (let tried = 0; tried < tokens.length; tried++) {
      try {
        // repeated clicks step through older tickets
        return showTicket(await request(`/api/bookings/${tokens[shown++ % tokens.length]}`));
      } catch { /* cleared on the server */ }
    }
    $('availability').textContent = 'No tickets booked in this browser yet.';
  });

  refresh();
  setInterval(refresh, 15000); // other people are booking too
  return {
    select(s) { seat = s; render(); refresh(); },
  };
}
