// Pieni apu elementtien luontiin. Teksti menee aina tekstinä, joten nimissä oleva HTML ei suoritu.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false).map((c) => typeof c === 'string' ? tidy(c) : c));
  if (props?.value !== undefined && tag === 'select') el.value = props.value;
  return el;
}

/** Pitää ajat yhdellä rivillä: "pe 8.1." ja "klo 18–20" eivät katkea keskeltä. */
export const tidy = (text) => text
  .replace(/(\d)–(\d)/g, '$1\u2060–\u2060$2')
  .replace(/\b(klo|ma|ti|ke|to|pe|la|su) (?=\d)/g, '$1\u00a0');

export function icon(path, size = 22, width = 2.5) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}
export const ICONS = {
  send: 'M12 19V5M6 11l6-6 6 6', left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', check: 'M5 12.5l4.5 4.5L19 7.5',
  clock: 'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z', lock: 'M7.5 11h9a2.5 2.5 0 012.5 2.5v4a2.5 2.5 0 01-2.5 2.5h-9a2.5 2.5 0 01-2.5-2.5v-4a2.5 2.5 0 012.5-2.5zM8 11V8a4 4 0 018 0v3'
};

/** `key` säilyttää kohdistuksen, kun näkymä piirretään uudelleen. */
export const button = (label, onclick, { kind = '', key, ...props } = {}) =>
  h('button', { type: 'button', class: `av-btn${kind ? ` av-btn--${kind}` : ''}`, 'data-key': key, onclick, ...props }, label);

export function askField({ id, onsend, placeholder }) {
  const input = h('input', { id, 'data-key': id, 'aria-label': 'Kirjoita botille', placeholder, autocomplete: 'off', maxlength: 300, enterkeyhint: 'send' });
  const send = (e) => { e.preventDefault(); const text = input.value.trim(); if (text) { input.value = ''; onsend(text); } else input.focus(); };
  return { input, send, field: [input, h('button', { type: 'submit', 'aria-label': 'Lähetä' }, icon(ICONS.send))] };
}
