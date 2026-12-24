// Keskustelu. Sama logiikka jokaiselle kanavalle: vastaus on tekstiä ja painikkeita.
// Painikkeen toiminto (`action`) sisältää kaiken tarvittavan ja mahtuu 64 tavuun, joka on
// Telegramin raja. Se tarkistetaan aina uudelleen, koska vanhaa painiketta voi painaa myöhemmin.
import { addDays, formatBooking, formatClock, formatDay, formatDuration, formatRange, isDate } from './time.js';
import { UserError, inSentence, slotStarts } from './rules.js';
import { parseRequest, resolveMinute } from './parse.js';

const CONTEXT_LIFE = 30 * 60000;
const MENU = [{ label: 'Varaa', action: 'v', main: true }, { label: 'Omat varaukset', action: 'l' }];
const FREE = (s) => s.state === 'free';

export class Dialog {
  constructor(service) { this.service = service; }

  welcome() {
    return { messages: ['Moi. Varaan sinulle vapaan ajan. Kerro mitä ja milloin, tai valitse alta.'], buttons: MENU };
  }

  /** @returns {{messages: string[], buttons: {label: string, action: string, main?: boolean}[]}} */
  respond(userId, { text, action } = {}) {
    try {
      if (typeof action === 'string') return this.#act(userId, action);
      if (typeof text === 'string' && text.trim()) return this.#read(userId, text.trim());
      return this.welcome();
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      return { messages: [e.message], buttons: e.code === 'limit' ? [MENU[1]] : MENU };
    }
  }

  // --- Muisti: mitä on jo sovittu, kun käyttäjä jatkaa vapaalla tekstillä

  #remember(userId, context) {
    this.service.store.updateUser(userId, { context: context && { ...context, at: this.service.now() } });
  }

  #recall(userId) {
    const c = this.service.store.getUser(userId)?.context;
    return c && this.service.now() - c.at < CONTEXT_LIFE ? c : {};
  }

  /** Jo kerrotut tiedot. Toisen resurssin valinnasta jää voimaan vain päivä ja toivottu aika. */
  #known(userId, resourceId) {
    const c = this.#recall(userId);
    if (!c.r || c.r === resourceId) return c;
    const { d, t, u, e, len } = c;
    return { d, t, u, e, len };
  }

  // --- Painikkeet

  #act(userId, action) {
    const [op, ...args] = action.split(':');
    const id = Number(args[0]);
    const [date, start, count] = [args[1], Number(args[2]), Number(args[3])];
    if (args.length > 1 && !isDate(date)) return this.welcome();
    switch (args.length ? `${op}${args.length}` : op) {
      case 'v': return this.#proceed(userId, {});
      case 'l': return this.#list(userId);
      case 'c': return this.#chooseCancel(userId);
      // Isot kirjaimet jatkavat siitä, mitä on jo kerrottu. Pienet aloittavat valinnan alusta.
      case 'r1': return this.#proceed(userId, { r: id });
      case 'R1': return this.#proceed(userId, { ...this.#known(userId, id), r: id });
      case 'd2': return this.#proceed(userId, { r: id, d: date });
      case 'D2': return this.#proceed(userId, { ...this.#known(userId, id), r: id, d: date });
      case 'w2': return this.#askDay(userId, this.service.resource(id), date);
      case 'W1': {
        const r = this.service.resource(id);
        const { d, ...rest } = this.#known(userId, id);
        this.#remember(userId, { ...rest, r: id });
        return this.#askDay(userId, r, this.service.today());
      }
      case 't3': {
        const { len } = this.#known(userId, id);
        return this.#proceed(userId, { r: id, d: date, s: start, len });
      }
      case 'n4': return this.#proceed(userId, { r: id, d: date, s: start, n: count });
      case 'b4': return this.#book(userId, { resourceId: id, date, start, count });
      case 'c1': return this.#confirmCancel(userId, id);
      case 'x1': return this.#cancel(userId, id);
      default: this.#remember(userId, null); return this.welcome();
    }
  }

  // --- Vapaa teksti

  #read(userId, text) {
    const p = parseRequest(text, { resources: this.service.resources(), today: this.service.today() });
    const context = this.#recall(userId);
    switch (p.intent) {
      case 'help': return this.welcome();
      case 'list': return this.#list(userId);
      case 'cancel': return this.#chooseCancel(userId, p);
      case 'errand':
        return { messages: ['En osaa vielä hoitaa asioita muissa palveluissa. Varaan toistaiseksi vain omia resursseja.'], buttons: MENU };
      case 'no':
        this.#remember(userId, null);
        return { messages: ['Selvä. En varannut enkä perunut mitään.'], buttons: MENU };
      case 'yes':
        if (context.r && context.d && context.n) return this.#proceed(userId, context, 'Vahvista vielä painikkeella, niin mikään ei tapahdu vahingossa.');
        return this.welcome();
      case 'unknown':
        return { messages: ['En ymmärtänyt vielä. Kerro, mitä varataan ja mille päivälle.'], buttons: MENU };
    }
    if (p.badDate) return { messages: ['Tuota päivää ei ole kalenterissa. Tarkista päivämäärä.'], buttons: MENU };
    if (p.resourceIds.length > 1) {
      this.#remember(userId, this.#merge(context, p));
      return this.#askResource(p.resourceIds.length === 2 ? 'Kumpaa tarkoitat?' : 'Mitä näistä tarkoitat?', p.resourceIds);
    }
    return this.#proceed(userId, this.#merge(context, p));
  }

  #merge(old, p) {
    const c = { ...old };
    if (p.resourceIds.length === 1 && p.resourceIds[0] !== old.r) { c.r = p.resourceIds[0]; delete c.n; }
    if (p.date) { c.d = p.date; delete c.n; }
    if (p.time) { c.t = p.time; c.u = p.until; delete c.s; delete c.n; }
    if (typeof p.evening === 'boolean') c.e = p.evening;
    if (p.duration) { c.len = p.duration; delete c.n; delete c.u; }
    return c;
  }

  /** Kysyy seuraavan puuttuvan tiedon tai pyytää vahvistuksen. */
  #proceed(userId, c, intro) {
    const { service } = this;
    if (!c.r) {
      const only = service.resources();
      if (only.length !== 1) {
        this.#remember(userId, c);
        return this.#askResource('Mitä varataan?', only.map((r) => r.id));
      }
      c = { ...c, r: only[0].id };
    }
    const r = service.resource(c.r);
    if (service.atLimit(userId, r)) { this.#remember(userId, null); throw service.limitError(r); }
    this.#remember(userId, c);
    if (!c.d) return this.#askDay(userId, r, service.today());

    const slots = service.day(r.id, c.d, userId);
    if (!slots.some(FREE)) return this.#askDay(userId, r, c.d, `${this.#why(slots, r, c.d)} Kokeile toista päivää.`);
    const start = c.s ?? (c.t ? resolveMinute(c.t, r, c.e) : null);
    if (start === null) return this.#askStart(r, c.d, slots, `${r.name} ${formatDay(c.d)} Mistä aloitetaan?`);

    const most = service.run(r, slots, start);
    if (!most) {
      const slot = slots.find((s) => s.start === start);
      const why = !slotStarts(r).includes(start) ? `Varaus ei voi alkaa klo ${formatClock(start)}.`
        : slot?.state === 'mine' ? `Klo ${formatClock(start)} on jo sinulla.`
          : slot?.state === 'past' ? `Klo ${formatClock(start)} on jo mennyt.` : `Klo ${formatClock(start)} on varattu.`;
      const near = slots.filter(FREE).sort((a, b) => Math.abs(a.start - start) - Math.abs(b.start - start)).slice(0, 6).sort((a, b) => a.start - b.start);
      return this.#askStart(r, c.d, near, `${why} Nämä ajat ovat lähimpänä.`);
    }

    let wanted = c.n ? c.n * r.slot : c.len ?? null;
    if (!wanted && c.u) {
      let end = c.u.minute;
      while (end <= start && end <= 720) end += 720;
      wanted = end - start;
    }
    if (!wanted && most === 1) wanted = r.slot;
    const count = wanted / r.slot;
    if (!wanted || wanted <= 0 || !Number.isInteger(count) || count > most) {
      const note = !wanted ? `${r.name} on vapaa ${formatDay(c.d)} klo ${formatClock(start)} alkaen.`
        : wanted > r.max ? `${r.name}: enintään ${formatDuration(r.max)} kerrallaan.`
          : count > most ? `Vapaata on klo ${formatClock(start + most * r.slot)} asti.` : `Ajat ovat ${formatDuration(r.slot)} kerrallaan.`;
      return {
        messages: [`${note} Kuinka pitkäksi aikaa?`],
        buttons: Array.from({ length: Math.min(most, 8) }, (_, i) => ({ label: formatDuration((i + 1) * r.slot), action: `n:${r.id}:${c.d}:${start}:${i + 1}` }))
      };
    }
    this.#remember(userId, { r: r.id, d: c.d, s: start, n: count });
    const what = `${r.name} ${formatDay(c.d)} ${formatRange(start, start + wanted)}.`;
    return {
      messages: [intro ? `${intro} ${what}` : `${what} Varaanko?`],
      buttons: [{ label: `Varaa ${inSentence(r.name)}`, action: `b:${r.id}:${c.d}:${start}:${count}`, main: true }, { label: 'Vaihda aikaa', action: `d:${r.id}:${c.d}` }, { label: 'Vaihda päivää', action: `W:${r.id}` }]
    };
  }

  #why(slots, r, date) {
    if (slots.some((s) => s.state === 'closed')) return `Varauksia voi tehdä enintään ${r.horizon} päivää eteenpäin.`;
    if (slots.every((s) => s.state === 'past')) return date < this.service.today() ? `${formatDay(date)} on jo mennyt.` : 'Tämän päivän ajat ovat jo menneet.';
    return `${r.name} on täynnä ${formatDay(date)}`;
  }

  #askResource(question, ids) {
    const list = this.service.resources().filter((r) => ids.includes(r.id));
    if (!list.length) return { messages: ['Varattavaa ei ole vielä. Ylläpitäjä lisää ensimmäisen resurssin.'], buttons: [] };
    return { messages: [question], buttons: list.slice(0, 30).map((r) => ({ label: r.name, action: `R:${r.id}` })) };
  }

  #askDay(userId, r, from, note) {
    const today = this.service.today();
    const start = from < today ? today : from;
    const last = addDays(today, r.horizon);
    const days = [];
    let date = start;
    for (let i = 0; i < 28 && days.length < 7 && date <= last; i++, date = addDays(date, 1)) {
      if (this.service.day(r.id, date, userId).some(FREE)) days.push(date);
    }
    if (!days.length && start > today) return this.#askDay(userId, r, today, note);
    if (!days.length) return { messages: [`${r.name}: vapaita päiviä ei löytynyt.`], buttons: MENU };
    const buttons = days.map((d) => ({ label: d === today ? 'Tänään' : formatDay(d), action: `D:${r.id}:${d}` }));
    if (date <= last) buttons.push({ label: 'Myöhemmin', action: `w:${r.id}:${date}` });
    return { messages: [note ?? `${r.name}. Mille päivälle?`], buttons };
  }

  #askStart(r, date, slots, question) {
    const buttons = slots.filter(FREE).slice(0, 48).map((s) => ({ label: `klo ${formatClock(s.start)}`, action: `t:${r.id}:${date}:${s.start}` }));
    return { messages: [question], buttons: [...buttons, { label: 'Vaihda päivää', action: `W:${r.id}` }] };
  }

  #book(userId, wish) {
    let b;
    try {
      b = this.service.book(userId, wish);
    } catch (e) {
      if (!(e instanceof UserError) || !['taken', 'past'].includes(e.code)) throw e;
      return { messages: [e.message], buttons: [{ label: 'Valitse toinen aika', action: `d:${wish.resourceId}:${wish.date}`, main: true }, MENU[1]] };
    }
    this.#remember(userId, null);
    const { name } = this.service.resource(b.resourceId);
    return { messages: [`Varattu: ${name} ${formatBooking(b)}.`], buttons: [MENU[1], { label: 'Varaa toinen', action: 'v' }], changed: true };
  }

  // --- Omat varaukset ja peruminen

  #list(userId) {
    const list = this.service.upcoming(userId);
    if (!list.length) return { messages: ['Sinulla ei ole tulevia varauksia.'], buttons: [MENU[0]] };
    return {
      messages: [`Sinulla on:\n${list.map((b) => `${b.resource} ${formatBooking(b)}`).join('\n')}`],
      buttons: [{ label: 'Varaa', action: 'v' }, { label: 'Peru varaus', action: 'c' }]
    };
  }

  #chooseCancel(userId, p) {
    const now = this.service.now();
    let list = this.service.upcoming(userId).filter((b) => b.startAt > now);
    if (!list.length) return { messages: ['Sinulla ei ole peruttavia varauksia.'], buttons: [MENU[0]] };
    const narrowed = list.filter((b) => (!p?.resourceIds.length || p.resourceIds.includes(b.resourceId)) && (!p?.date || p.date === b.date));
    if (p && !narrowed.length) {
      return { messages: ['Sellaista varausta ei löydy. Nämä ovat varauksesi.'], buttons: this.#cancelButtons(list) };
    }
    list = narrowed;
    if (list.length === 1) return this.#confirmCancel(userId, list[0].id);
    return { messages: ['Mikä perutaan?'], buttons: this.#cancelButtons(list) };
  }

  #cancelButtons(list) {
    return [...list.slice(0, 20).map((b) => ({ label: `${b.resource} ${formatBooking(b)}`, action: `c:${b.id}` })), { label: 'Älä peru', action: 'l' }];
  }

  #confirmCancel(userId, id) {
    const b = this.service.upcoming(userId).find((x) => x.id === id);
    if (!b) throw new UserError('missing', 'Varausta ei löydy. Se on ehkä jo peruttu.');
    return { messages: [`${b.resource} ${formatBooking(b)}. Perutaanko?`], buttons: [{ label: 'Peru varaus', action: `x:${id}`, main: true }, { label: 'Pidä varaus', action: 'l' }] };
  }

  #cancel(userId, id) {
    const b = this.service.cancel(userId, id);
    return { messages: [`Peruttu: ${b.resource} ${formatBooking(b)}.`], buttons: MENU, changed: true };
  }
}
