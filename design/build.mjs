// Kokoaa design-systeemin CSS:n sovellukselle (web/) ja mallisivuille, ja tarkistaa kontrastit.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const sys = here + 'system/project/', ds = here + 'pages/project/ds/ajanvarausbotti/';
const t = JSON.parse(readFileSync(sys + 'tokens.json', 'utf8'));
const vars = (id) => t.color.tokens.map((c) => `--${c.name}:${c.value[id]}`).join(';');
const rest = [...t.spacing.tokens, ...t.radius.tokens].map((x) => `--${x.name}:${x.value}`)
  .concat(Object.entries(t.type.families).map(([k, v]) => `--font-${k}:${v}`)).join(';');
const styles = t.type.groups.flatMap((g) => g.styles.map((s) =>
  `.${s.name}{font-family:var(--font-${g.family});font-size:${s.fontSize};line-height:${s.lineHeight};font-weight:${s.fontWeight}${s.letterSpacing ? ';letter-spacing:' + s.letterSpacing : ''}}`));
const tokensCss = `/* ${t.name} — generated from tokens.json */\n${t.color.themes.map((x, i) => `${i ? '' : ':root,'}[data-theme="${x.id}"]{${vars(x.id)}}`).join('\n')}\n:root{${rest}}\n${styles.join('\n')}\n`;
const css = readFileSync(sys + 'components/bundle.css', 'utf8');
const app = here + '../web/';
let bad = 0;
if (process.argv.includes('--check')) {
  // Testi: sovellus käyttää samoja tyylejä kuin design-systeemi.
  for (const [file, wanted] of [['tokens.css', tokensCss], ['components.css', css]]) {
    if (readFileSync(app + file, 'utf8') !== wanted) { bad++; console.log(`ALLE web/${file} on vanhentunut. Aja: node design/build.mjs`); }
  }
} else {
  mkdirSync(ds + 'components', { recursive: true });
  for (const dir of [ds, app]) writeFileSync(dir + 'tokens.css', tokensCss);
  for (const file of [ds + 'components/bundle.css', app + 'components.css']) writeFileSync(file, css);
  copyFileSync(sys + 'tokens.json', ds + 'tokens.json');
}
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const pairs = [];
const add = (min, fg, ...bgs) => bgs.forEach((b) => pairs.push([fg, b, min]));
add(4.5, 'ink', 'ground', 'surface', 'surface-strong');
add(4.5, 'muted', 'ground', 'surface', 'surface-strong');
add(4.5, 'on-color', 'brand', 'confirmed', 'working', 'sheet');
add(4.5, 'on-turn', 'your-turn');
add(4.5, 'sheet-muted', 'sheet');
add(4.5, 'on-action', 'action');
add(4.5, 'error', 'ground', 'surface');
add(3, 'control-line', 'ground', 'surface');
add(3, 'focus', 'ground');
for (const { id } of t.color.themes) {
  const v = (n) => t.color.tokens.find((c) => c.name === n).value[id];
  const check = (name, r, min) => { if (r < min) bad++; console.log(`${r < min ? 'ALLE' : 'ok  '} ${id.padEnd(8)} ${name}: ${r.toFixed(2)}`); };
  for (const [a, b, min] of pairs) check(`${a} / ${b}`, ratio(v(a), v(b)), min);
  // Materiaalipinta: teksti tarkistetaan jokaista liukuvärin sävyä vasten.
  const image = css.split(`[data-theme="${id}"].av-brand{background-image:`)[1].split('}')[0];
  const stops = image.match(/#[0-9a-f]+/g).filter((h) => !/^#(0{6}|f{6}00)/.test(h)).map((h) => h.slice(0, 7)).map((h) => (h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h));
  check(`on-color / materiaali (${stops.length} sävyä, heikoin)`, Math.min(...stops.map((h) => ratio(v('on-color'), h))), 4.5);
}
process.exitCode = bad ? 1 : 0;
