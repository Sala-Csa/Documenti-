// Font inclusi nell'app: gli stessi a schermo e nel PDF, così l'impaginazione coincide.
export const STILI = { r: [400, 'normal'], b: [700, 'normal'], i: [400, 'italic'], z: [700, 'italic'] };
const FAM = {
  carlito: ['Calibri', 'Carlito', 'Calibri Light', 'Aptos', 'Candara', 'Corbel'],
  caladea: ['Cambria', 'Caladea', 'Cambria Math'],
  sans: ['Arial', 'Arimo', 'Helvetica', 'Liberation Sans', 'Arial Unicode MS'],
  serif: ['Times New Roman', 'Tinos', 'Times', 'Liberation Serif'],
  mono: ['Courier New', 'Cousine', 'Courier', 'Liberation Mono'],
  gelasio: ['Georgia', 'Gelasio'],
};
export const url = (k, s) => new URL(`fonts/${k}-${s}.ttf`, document.baseURI).href;
export const FONTS = Object.entries(FAM).flatMap(([k, nomi]) => nomi.flatMap(family =>
  Object.entries(STILI).map(([s, [weight, style]]) => ({ family, src: url(k, s), weight, style }))));
const MAPPA = {};
for (const k in FAM) for (const n of FAM[k]) MAPPA[n.toLowerCase()] = k;
// Per i font non inclusi: il più simile (la larghezza delle parole viene adattata)
Object.assign(MAPPA, { garamond: 'serif', 'eb garamond': 'serif', 'book antiqua': 'serif', palatino: 'serif', 'palatino linotype': 'serif', 'century schoolbook': 'serif', consolas: 'mono', 'lucida console': 'mono', monospace: 'mono' });
export function chiaveFont(famiglia, peso, stile) {
  const nomi = famiglia.split(',').map(x => x.trim().replace(/^["']|["']$/g, '').toLowerCase());
  let k = MAPPA[nomi[0]];
  if (!k) for (const n of nomi.slice(1)) if (MAPPA[n]) { k = MAPPA[n]; break; }
  if (!k) k = nomi.includes('serif') ? 'serif' : 'sans';
  const b = +peso >= 600 || peso === 'bold', i = /italic|oblique/.test(stile);
  return `${k}-${b ? (i ? 'z' : 'b') : (i ? 'i' : 'r')}`;
}
