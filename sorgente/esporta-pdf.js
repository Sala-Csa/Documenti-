// Trasforma le pagine mostrate dall'editor in un PDF vero: testo selezionabile, font incorporati.
import { PDFDocument, PDFString, pushGraphicsState, popGraphicsState, concatTransformationMatrix, beginText, endText, setFontAndSize, setTextMatrix, showText, setCharacterSqueeze, setFillingRgbColor, setStrokingRgbColor, setLineWidth, setLineCap, moveTo, lineTo, stroke, fill, rectangle, clip, endPath, drawObject, PDFOperator } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { chiaveFont, url } from './font.js';

const PT = 0.75;
const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const colori = new Map();
function colore(c) {
  if (!c || c === 'transparent') return null;
  if (colori.has(c)) return colori.get(c);
  let m = c.match(/^rgba?\(([^)]+)\)$/), v;
  if (m) { const p = m[1].split(/[\s,/]+/).map(Number); v = [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1]; }
  else { cv.canvas.width = cv.canvas.height = 1; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; v = [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255]; }
  const a = v[3]; // la trasparenza diventa tinta su bianco
  v = a === 0 ? null : [v[0] * a + 1 - a, v[1] * a + 1 - a, v[2] * a + 1 - a];
  colori.set(c, v); return v;
}

export async function nuovoPdf(titolo) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  if (titolo) pdf.setTitle(titolo);
  pdf.setProducer('Foglio'); pdf.setCreator('Foglio');
  return { pdf, font: new Map(), img: new Map() };
}
async function prendiFont(st, chiave) {
  if (!st.font.has(chiave)) {
    const [k, s] = chiave.split('-');
    const b = await (await fetch(url(k, s))).arrayBuffer();
    const f = await st.pdf.embedFont(b, { subset: false });
    const o = f.embedder.font;
    st.font.set(chiave, { f, asc: o.ascent / o.unitsPerEm, desc: -o.descent / o.unitsPerEm, ha: new Set(o.characterSet) });
  }
  return st.font.get(chiave);
}
const aPng = c => new Promise(r => c.toBlob(async b => r(new Uint8Array(await b.arrayBuffer())), 'image/png'));

async function immagine(st, el) {
  const src = el.currentSrc || el.src;
  if (!src) return null;
  if (!st.img.has(src)) {
    let im = null;
    try {
      const b = new Uint8Array(await (await fetch(src)).arrayBuffer());
      if (b[0] === 0xff && b[1] === 0xd8) im = await st.pdf.embedJpg(b);
      else if (b[0] === 0x89 && b[1] === 0x50) im = await st.pdf.embedPng(b);
    } catch { /* si passa dal canvas */ }
    if (!im) try {
      await el.decode?.();
      const c = document.createElement('canvas');
      c.width = el.naturalWidth || 800; c.height = el.naturalHeight || 600;
      c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
      im = await st.pdf.embedPng(await aPng(c));
    } catch { im = null; }
    st.img.set(src, im);
  }
  return st.img.get(src);
}
async function svgPng(st, el, w, h) {
  const k = el.cloneNode(true); k.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  k.setAttribute('width', w); k.setAttribute('height', h); k.style.color = getComputedStyle(el).color;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(k));
  await im.decode();
  const c = document.createElement('canvas'); c.width = Math.ceil(w * 3); c.height = Math.ceil(h * 3);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return st.pdf.embedPng(await aPng(c));
}
function trasforma(t, x) {
  if (x === 'uppercase') return t.toUpperCase();
  if (x === 'lowercase') return t.toLowerCase();
  if (x === 'capitalize') return t.charAt(0).toUpperCase() + t.slice(1);
  return t;
}

export async function aggiungiPagina(st, el) {
  const R0 = el.getBoundingClientRect(), S = R0.width / el.offsetWidth || 1;
  const W = R0.width / S * PT, H = R0.height / S * PT;
  const page = st.pdf.addPage([W, H]);
  const X = x => (x - R0.left) / S * PT, Y = y => H - (y - R0.top) / S * PT, L = v => v / S * PT;
  const ops = (...o) => page.pushOperators(...o);
  const box = (r, c) => { if (r.width > 0 && r.height > 0) ops(setFillingRgbColor(...c), rectangle(X(r.left), Y(r.bottom), L(r.width), L(r.height)), fill()); };
  const riga = (x1, y1, x2, y2, w, c) => ops(pushGraphicsState(), setStrokingRgbColor(...c), setLineWidth(w), setLineCap(0),
    moveTo(x1, y1), lineTo(x2, y2), stroke(), popGraphicsState());
  const metti = (im, x, y, w, h) => { const n = page.node.newXObject('Im', im.ref); ops(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, x, y), drawObject(n), popGraphicsState()); };

  function bordi(r, cs) {
    const lati = [['Top', r.left, r.top, r.right, r.top, 0, 1], ['Bottom', r.left, r.bottom, r.right, r.bottom, 0, -1], ['Left', r.left, r.top, r.left, r.bottom, 1, 0], ['Right', r.right, r.top, r.right, r.bottom, -1, 0]];
    for (const [n, x1, y1, x2, y2, dx, dy] of lati) {
      const w = parseFloat(cs[`border${n}Width`]), stile = cs[`border${n}Style`], c = colore(cs[`border${n}Color`]);
      if (!w || !c || stile === 'none' || stile === 'hidden') continue;
      const o = w * S / 2, ax = X(x1 + dx * o), ay = Y(y1 + dy * o), bx = X(x2 + dx * o), by = Y(y2 + dy * o), sp = w * PT;
      if (stile === 'double') {
        const g = sp / 3;
        riga(ax - dx * g, ay + dy * g, bx - dx * g, by + dy * g, g, c); riga(ax + dx * g, ay - dy * g, bx + dx * g, by - dy * g, g, c);
      } else if (stile === 'dashed' || stile === 'dotted') {
        const t = stile === 'dotted' ? sp : sp * 3, len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
        for (let p = 0; p < len; p += 2 * t) { const q = Math.min(p + t, len); riga(ax + ux * p, ay + uy * p, ax + ux * q, ay + uy * q, sp, c); }
      } else riga(ax, ay, bx, by, sp, c);
    }
  }

  async function testo(nodo, cs, deco, link) {
    const t = nodo.data; if (!/[^\s\u200b\ufeff]/.test(t) && !deco.length) return;
    const c = colore(cs.color); if (!c) return;
    const corpo = parseFloat(cs.fontSize), F = await prendiFont(st, chiaveFont(cs.fontFamily, cs.fontWeight, cs.fontStyle));
    const sc = cs.fontVariantCaps === 'small-caps' || cs.fontVariant.includes('small-caps'), ls = parseFloat(cs.letterSpacing) || 0;
    const vert = cs.writingMode.startsWith('vertical') || cs.writingMode.startsWith('sideways');
    const g = document.createRange(), re = sc || Math.abs(ls) > .3 || vert ? /[^\s\u200b\ufeff\u00ad]/gu : /[^\s\u200b\ufeff\u00ad]+/g;
    let m;
    while ((m = re.exec(t))) {
      g.setStart(nodo, m.index); g.setEnd(nodo, m.index + m[0].length);
      const rs = [...g.getClientRects()].filter(r => r.width > 0); if (!rs.length) continue;
      const pezzi = [];
      if (rs.length === 1) pezzi.push([m[0], rs[0]]);
      else { let i = m.index; for (const ch of m[0]) { g.setStart(nodo, i); g.setEnd(nodo, i += ch.length); const r = g.getBoundingClientRect(); if (r.width) pezzi.push([ch, r]); } }
      for (let [w, r] of pezzi) {
        const minus = sc && w !== w.toUpperCase();
        w = trasforma(sc ? w.toUpperCase() : w, cs.textTransform);
        const alt = corpo * PT;
        if (![...w].every(ch => F.ha.has(ch.codePointAt(0)))) { // simboli fuori dai font inclusi: disegnati come immagine
          const k = 4, cn = document.createElement('canvas'), wd = r.width / S, hg = r.height / S;
          cn.width = Math.ceil((wd + 4) * k); cn.height = Math.ceil(hg * k); const q = cn.getContext('2d');
          q.scale(k, k); q.font = `${cs.fontStyle} ${cs.fontWeight} ${corpo}px ${cs.fontFamily}`; q.fillStyle = cs.color; q.textBaseline = 'alphabetic';
          const mt = q.measureText(w); q.fillText(w, 2, (hg + mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2);
          const im = await st.pdf.embedPng(await aPng(cn)); metti(im, X(r.left) - 2 * PT, Y(r.bottom), (wd + 4) * PT, hg * PT); continue;
        }
        const base = vert ? 0 : Y(r.top + r.height * F.asc / (F.asc + F.desc));
        const sz = minus ? alt * .8 : alt, nat = F.f.widthOfTextAtSize(w, sz), vero = (vert ? L(r.height) : L(r.width)) - (ls ? ls * PT : 0);
        const sq = nat > 0 ? Math.max(40, Math.min(200, vero / nat * 100)) : 100;
        const nome = (page._fk ??= new Map()).get(F) ?? page._fk.set(F, page.node.newFontDictionary(F.f.name, F.f.ref)).get(F);
        const su = cs.writingMode === 'sideways-lr';
        const mat = vert ? (su ? [0, 1, -1, 0, X(r.left) + L(r.width) * F.asc / (F.asc + F.desc), Y(r.bottom)] : [0, -1, 1, 0, X(r.right) - L(r.width) * F.asc / (F.asc + F.desc), Y(r.top)]) : [1, 0, 0, 1, X(r.left), base];
        const poi = t[m.index + m[0].length] === ' ' && rs.length === 1 ? ' ' : '';
        ops(beginText(), setFillingRgbColor(...c), setFontAndSize(nome, sz), setCharacterSqueeze(sq), setTextMatrix(...mat), showText(F.f.encodeText(w + poi)), endText());
      }
    }
    if (deco.length && !vert) {
      g.selectNodeContents(nodo);
      for (const r of g.getClientRects()) {
        if (r.width <= 0) continue;
        const b = Y(r.top + r.height * F.asc / (F.asc + F.desc)), sp = Math.max(.5, corpo * PT / 18);
        for (const [tipo, cd, st2] of deco) {
          const k = colore(cd) || c, y = tipo === 'line-through' ? b + corpo * PT * .27 : b - corpo * PT * .12;
          riga(X(r.left), y, X(r.right), y, sp, k); if (st2 === 'double') riga(X(r.left), y - sp * 2, X(r.right), y - sp * 2, sp, k);
        }
      }
    }
    if (link) {
      g.selectNodeContents(nodo);
      for (const r of g.getClientRects()) if (r.width > 0) page.node.addAnnot(st.pdf.context.register(st.pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [X(r.left), Y(r.bottom), X(r.right), Y(r.top)], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(link) } })));
    }
  }

  async function visita(n, deco, link, opaco) {
    const cs = getComputedStyle(n), op = +cs.opacity;
    if (!opaco && op > 0 && op < 1) {
      const nm = page.node.newExtGState('Gs', st.pdf.context.register(st.pdf.context.obj({ Type: 'ExtGState', ca: op, CA: op })));
      ops(pushGraphicsState(), PDFOp('gs', nm)); try { await visita(n, deco, link, true); } finally { ops(popGraphicsState()); } return;
    }
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return;
    // elementi ruotati: si misurano dritti e si ruota il sistema di coordinate
    const tf = cs.transform;
    if (n !== el && tf && tf !== 'none' && !n._t) {
      const m = new DOMMatrix(tf);
      if (Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4 || m.a < 0 || m.d < 0) {
        const prima = n.style.transform, pri = n.style.getPropertyPriority('transform');
        n.style.setProperty('transform', 'none', 'important'); n._t = 1;
        const r = n.getBoundingClientRect(), [ox, oy] = cs.transformOrigin.split(' ').map(parseFloat);
        const px = X(r.left + ox * S), py = Y(r.top + oy * S);
        ops(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, 1, px + m.e * PT, py - m.f * PT), concatTransformationMatrix(m.a, -m.b, -m.c, m.d, 0, 0), concatTransformationMatrix(1, 0, 0, 1, -px, -py));
        try { await visita(n, deco, link, true); } finally { ops(popGraphicsState()); n.style.removeProperty('transform'); if (prima) n.style.setProperty('transform', prima, pri); delete n._t; }
        return;
      }
    }
    const r = n.getBoundingClientRect(), tag = n.tagName.toLowerCase();
    if (n !== el) {
      const inl = cs.display === 'inline', bg = colore(cs.backgroundColor);
      if (bg) for (const q of inl ? n.getClientRects() : [r]) box(q, bg);
      if (!inl) bordi(r, cs);
    } else { const bg = colore(cs.backgroundColor); if (bg && bg.some(v => v < .999)) box(r, bg); }
    if (tag === 'img' || tag === 'svg' || tag === 'canvas') {
      if (r.width < 1 || r.height < 1) return;
      let im = null;
      try { im = tag === 'img' ? await immagine(st, n) : tag === 'svg' ? await svgPng(st, n, r.width / S, r.height / S) : await st.pdf.embedPng(await aPng(n)); } catch { /* immagine illeggibile */ }
      if (!im) return;
      let x = X(r.left), y = Y(r.bottom), w = L(r.width), h = L(r.height);
      ops(pushGraphicsState(), rectangle(x, y, w, h), clip(), endPath());
      if (tag === 'img' && (cs.objectFit === 'cover' || cs.objectFit === 'contain')) {
        const f = cs.objectFit === 'cover' ? Math.max : Math.min, k = f(w / im.width, h / im.height), nw = im.width * k, nh = im.height * k;
        const [a, b] = cs.objectPosition.split(' ').map(v => parseFloat(v) / 100);
        x += (w - nw) * a; y += (h - nh) * (1 - b); w = nw; h = nh;
      }
      metti(im, x, y, w, h); ops(popGraphicsState()); return;
    }
    const dl = cs.textDecorationLine;
    if (dl && dl !== 'none') deco = [...deco, ...dl.split(' ').map(t => [t, cs.textDecorationColor, cs.textDecorationStyle])];
    if (tag === 'a' && /^(https?|mailto|tel):/i.test(n.href)) link = n.href;
    const taglia = n !== el && cs.overflow !== 'visible' && cs.display !== 'inline' && r.width > 0 && r.height > 0;
    if (taglia) ops(pushGraphicsState(), rectangle(X(r.left) - .5, Y(r.bottom) - .5, L(r.width) + 1, L(r.height) + 1), clip(), endPath());
    const figli = [...n.childNodes].map((k, i) => ({ k, i, z: k.nodeType === 1 ? (parseInt(getComputedStyle(k).zIndex) || 0) : 0 })).sort((a, b) => a.z - b.z || a.i - b.i);
    for (const { k } of figli) k.nodeType === 3 ? await testo(k, cs, deco, link) : k.nodeType === 1 && await visita(k, deco, link);
    if (taglia) ops(popGraphicsState());
  }
  await visita(el, [], null);
}
const PDFOp = (o, ...a) => PDFOperator.of(o, a);
