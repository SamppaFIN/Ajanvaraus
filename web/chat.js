import { h, askField } from './dom.js';

// Keskustelu säilyy, kun käydään muilla sivuilla. Siksi elementit luodaan vain kerran.
let view = null;
let pending = null;

export function openChat(app, text) {
  pending = text;
  app.go('keskustelu');
}

export function chatView(app) {
  view ??= create(app);
  if (pending) { const text = pending; pending = null; queueMicrotask(() => view.send({ text }, text)); }
  return view.el;
}

function create(app) {
  const log = h('div', { class: 'av-chat', role: 'log', 'aria-label': 'Keskustelu' });
  const replies = h('div', { class: 'av-replies' });
  const bubble = (text, mine) => replies.before(h('p', { class: `av-msg${mine ? ' av-msg--me' : ''}` }, text));
  const show = (reply) => {
    for (const m of reply.messages) bubble(m);
    replies.replaceChildren(...reply.buttons.map((b) => h('button', { type: 'button', class: `av-btn${b.main ? '' : ' av-btn--quiet'}`, onclick: () => send({ action: b.action }, b.label) }, b.label)));
  };
  let waiting = false;
  async function send(request, shown) {
    if (waiting) return;
    waiting = true;
    const byButton = replies.contains(document.activeElement);
    if (shown) bubble(shown, true);
    try {
      show(await app.api.call('chat', request));
    } catch (e) {
      if (!e.code) console.error(e);
      bubble(e.code ? e.message : 'Jokin meni vikaan. Yritä uudelleen.');
    }
    waiting = false;
    if (byButton) (replies.querySelector('button') ?? input).focus({ preventScroll: true });
    if (shown) scrollTo({ top: document.body.scrollHeight });
  }
  const { input, send: submit, field } = askField({ id: 'viesti-botille', placeholder: 'Kirjoita tai valitse yltä', onsend: (text) => send({ text }, text) });
  log.append(replies);
  send({});
  return {
    send,
    el: h('main', { class: 'chat' }, h('h1', { class: 'sr' }, 'Keskustelu botin kanssa'), log,
      h('form', { class: 'av-brand', onsubmit: submit }, h('div', { class: 'av-ask' }, field)),
      app.demo && h('p', { class: 't-small muted' }, 'Kokeiluversio. Varaukset tallentuvat vain tähän selaimeen.'))
  };
}
