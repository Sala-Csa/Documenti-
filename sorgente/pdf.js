import * as pdfjs from 'pdfjs-dist';
import { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, degrees, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { url } from './font.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.js', document.baseURI).href;
const CSSU = 96 / 72;
const E = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; if (p) Object.assign(e, p); return e; };

// Mostra le pagine; torna il documento pdf.js e i riquadri
export async function mostra(dati, cont, larghezza) {
  const doc = await pdfjs.getDocument({ data: dati.slice(), isEvalSupported: false }).promise, pagine = [];
  cont.replaceChildren();
  const oss = new IntersectionObserver(v => v.forEach(x => { if (x.isIntersecting) { oss.unobserve(x.target); x.target._disegna(); } }), { root: null, rootMargin: '900px' });
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), v1 = p.getViewport({ scale: 1 }), s = Math.min(larghezza / v1.width, 1.6), vp = p.getViewport({ scale: s });
    const d = E('div', 'foglio'); d.style.width = vp.width + 'px'; d.style.height = vp.height + 'px';
    const c = E('canvas'); d.append(c); cont.append(d);
    d._disegna = async () => {
      const r = Math.max(2, devicePixelRatio || 1); c.width = vp.width * r; c.height = vp.height * r;
      await p.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: [r, 0, 0, r, 0, 0], annotationMode: cont.dataset.moduli ? pdfjs.AnnotationMode.ENABLE_FORMS : pdfjs.AnnotationMode.ENABLE }).promise;
      d.dataset.fatto = 1;
    };
    oss.observe(d); pagine.push({ p, vp, el: d });
  }
  return { doc, pagine, chiudi() { oss.disconnect(); doc.destroy(); cont.replaceChildren(); } };
}

export async function apriPdf(cont, dati, { cambiato, scelto }) {
  cont.dataset.moduli = 1;
  const V = await mostra(dati, cont, Math.min(cont.clientWidth - 48, 900));
  const valori = new Map(), pezzi = []; let attrezzo = null, attuale = null, campi = 0;
  const segna = (n, v) => { valori.set(n, v); cambiato(); };
  for (const g of V.pagine) {
    for (const a of await g.p.getAnnotations({ intent: 'display' })) {
      if (a.subtype !== 'Widget' || a.hidden || !a.fieldName || a.fieldType === 'Sig' || a.pushButton) continue;
      const [x1, y1, x2, y2] = g.vp.convertToViewportRectangle(a.rect), x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      let i;
      if (a.checkBox || a.radioButton) {
        i = E('input', 'campo', { type: a.checkBox ? 'checkbox' : 'radio', name: a.fieldName });
        const on = a.checkBox ? a.exportValue : a.buttonValue; i.value = on;
        i.checked = a.fieldValue === on;
        i.onchange = () => { segna(a.fieldName, i.type === 'radio' ? { radio: on } : { spunta: i.checked }); };
      } else if (a.fieldType === 'Ch') {
        i = E('select', 'campo'); if (!a.fieldValue?.length || !a.fieldValue[0]) i.append(E('option', '', { value: '', textContent: '' }));
        i.multiple = !!a.multiSelect;
        for (const o of a.options || []) i.append(E('option', '', { value: o.displayValue, textContent: o.displayValue, selected: [].concat(a.fieldValue || []).includes(o.exportValue) }));
        i.onchange = () => segna(a.fieldName, { scelta: [...i.selectedOptions].map(o => o.value).filter(Boolean) });
      } else {
        i = E(a.multiLine ? 'textarea' : 'input', 'campo', { value: a.fieldValue || '' }); if (a.maxLen) i.maxLength = a.maxLen;
        i.oninput = () => { segna(a.fieldName, { testo: i.value }); cont.querySelectorAll('.campo').forEach(k => { if (k !== i && k._n === a.fieldName) k.value = i.value; }); };
        i.style.fontSize = Math.min(a.multiLine ? 14 : h * .68, (a.defaultAppearanceData?.fontSize || 12) * g.vp.scale) + 'px';
      }
      i._n = a.fieldName; i.setAttribute('aria-label', a.alternativeText || a.fieldName); i.disabled = !!a.readOnly;
      Object.assign(i.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      g.el.append(i); campi++;
    }
    g.el.addEventListener('pointerdown', e => {
      if (e.target !== g.el && e.target.tagName !== 'CANVAS') return;
      const r = g.el.getBoundingClientRect(); 
      if (attrezzo) { e.preventDefault(); g.el.addEventListener('mousedown', m => m.preventDefault(), { once: true, capture: true }); const a = attrezzo; attrezzo = null; cont.classList.remove('posa'); posa(g, a, e.clientX - r.left, e.clientY - r.top); }
      else seleziona(null);
    });
  }
  function seleziona(p) { attuale?.el.classList.remove('sel'); attuale = p; p?.el.classList.add('sel'); scelto?.(p); }
  function posa(g, a, x, y) {
    const el = E('div', 'pezzo ' + a.tipo), p = { ...a, g, el }; let corpo;
    if (a.tipo === 'firma') {
      corpo = E('img', '', { src: a.src, draggable: false, alt: 'Firma' }); p.w = Math.min(190, g.vp.width * .35); p.h = p.w * a.rap; p.x = x - p.w / 2; p.y = y - p.h / 2;
    } else {
      p.corpo = a.corpo || 14; corpo = E('div', 'scritto', { contentEditable: a.tipo === 'testo' ? 'plaintext-only' : 'false', textContent: a.testo || '', spellcheck: false });
      if (a.tipo === 'testo' && corpo.contentEditable !== 'plaintext-only') corpo.contentEditable = 'true';
      p.x = x; p.y = y - p.corpo * .75; corpo.oninput = cambiato;
    }
    p.dentro = corpo; el.append(corpo);
    const via = E('button', 'via', { type: 'button', title: 'Elimina', textContent: '×' }); via.onclick = () => { elimina(p); }; el.append(via);
    const ang = E('span', 'angolo'); el.append(ang);
    const agg = () => { p.x = Math.max(0, Math.min(p.x, g.vp.width - 12)); p.y = Math.max(0, Math.min(p.y, g.vp.height - 12)); el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; if (a.tipo === 'firma') { el.style.width = p.w + 'px'; el.style.height = p.h + 'px'; } else corpo.style.fontSize = p.corpo * g.vp.scale + 'px'; };
    p.agg = agg;
    el.onpointerdown = e => {
      if (e.target === via) return; e.stopPropagation(); seleziona(p);
      const scala = e.target === ang, ed = e.target === corpo && a.tipo === 'testo' && document.activeElement === corpo; if (ed && !scala) return;
      const s = { x: e.clientX, y: e.clientY, px: p.x, py: p.y, w: p.w, c: p.corpo, l: el.offsetWidth }; let mosso = false;
      const m = v => { const dx = v.clientX - s.x, dy = v.clientY - s.y; if (!mosso && Math.hypot(dx, dy) < 4) return; mosso = true;
        if (scala) { if (a.tipo === 'firma') { p.w = Math.max(30, s.w + dx); p.h = p.w * a.rap; } else p.corpo = Math.max(6, Math.min(72, s.c * (s.l + dx) / s.l)); } else { p.x = s.px + dx; p.y = s.py + dy; } agg(); };
      const f = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', f); if (mosso) cambiato(); else if (a.tipo === 'testo') corpo.focus(); };
      addEventListener('pointermove', m); addEventListener('pointerup', f); if (!ed) e.preventDefault();
    };
    g.el.append(el); pezzi.push(p); agg(); seleziona(p); cambiato(); if (a.tipo === 'testo') corpo.focus();
  }
  function elimina(p) { const i = pezzi.indexOf(p); if (i < 0) return; pezzi.splice(i, 1); p.el.remove(); if (attuale === p) seleziona(null); cambiato(); }
  const tasti = e => { if (attuale && (e.key === 'Delete' || e.key === 'Backspace') && !e.target.isContentEditable && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); elimina(attuale); } if (e.key === 'Escape') { attrezzo = null; cont.classList.remove('posa'); seleziona(null); } };
  addEventListener('keydown', tasti);

  return {
    campi, pagine: V.pagine.length,
    usa(a) { attrezzo = a; seleziona(null); cont.classList.toggle('posa', !!a); },
    ingrandisci(k) { if (!attuale) return; if (attuale.tipo === 'firma') { attuale.w *= k; attuale.h *= k; } else attuale.corpo = Math.max(6, Math.min(72, attuale.corpo * k)); attuale.agg(); cambiato(); },
    async salva({ blocca }) {
      const pdf = await PDFDocument.load(dati, { updateMetadata: false }); pdf.registerFontkit(fontkit);
      let font; const F = async () => font ??= await pdf.embedFont(await (await fetch(url('sans', 'r'))).arrayBuffer(), { subset: false });
      if (valori.size || (blocca && campi)) {
        const form = pdf.getForm();
        for (const [n, v] of valori) {
          const f = form.getFieldMaybe(n); if (!f) continue;
          if (f instanceof PDFTextField) f.setText(v.testo || undefined);
          else if (f instanceof PDFCheckBox) v.spunta ? f.check() : f.uncheck();
          else if (f instanceof PDFRadioGroup) { const o = f.getOptions(); f.select(o.includes(v.radio) ? v.radio : o[+v.radio] ?? o[0]); }
          else if (f instanceof PDFDropdown || f instanceof PDFOptionList) v.scelta?.length ? f.select(v.scelta) : f.clear();
        }
        form.updateFieldAppearances(await F()); 
        if (blocca) {
          form.flatten({ updateFieldAppearances: false });
          for (const g of pdf.getPages()) { const a = g.node.Annots(); if (a) for (let i = a.size() - 1; i >= 0; i--) if (!a.lookup(i)) a.remove(i); }
        }
      }
      const pp = pdf.getPages(), firme = new Map();
      for (const p of pezzi) {
        const i = V.pagine.indexOf(p.g), pag = pp[i], sc = p.g.vp.scale, rot = degrees(pag.getRotation().angle), P = (x, y) => { const [a, b] = p.g.vp.convertToPdfPoint(x, y); return { x: a, y: b }; };
        if (p.tipo === 'firma') {
          if (!firme.has(p.src)) firme.set(p.src, await pdf.embedPng(await (await fetch(p.src)).arrayBuffer()));
          pag.drawImage(firme.get(p.src), { ...P(p.x, p.y + p.h), width: p.w / sc, height: p.h / sc, rotate: rot });
        } else if (p.tipo === 'spunta') {
          const q = p.corpo * sc, l = p.testo === '✗' ? [[.15, .2, .75, .95], [.75, .2, .15, .95]] : [[.1, .6, .33, .9], [.33, .9, .82, .2]];
          for (const [a, b, c, d] of l) pag.drawLine({ start: P(p.x + 3 + a * q, p.y + b * q), end: P(p.x + 3 + c * q, p.y + d * q), thickness: p.corpo * .1, color: rgb(.05, .1, .3), lineCap: 1 });
        } else {
          const f = await F(), al = p.corpo * 1.25 * sc; let r = 0; const ha = new Set(f.getCharacterSet());
          for (const t of (p.dentro.innerText || '').replace(/\n$/, '').split('\n')) { pag.drawText([...t].map(c => ha.has(c.codePointAt(0)) ? c : c === '\t' || c === '\u00a0' ? ' ' : '?').join(''), { ...P(p.x + 3, p.y + 1 + al * r + p.corpo * sc * 1.03), size: p.corpo, font: f, rotate: rot, color: rgb(.05, .1, .3) }); r++; }
        }
      }
      return pdf.save();
    },
    chiudi() { removeEventListener('keydown', tasti); delete cont.dataset.moduli; cont.classList.remove('posa'); V.chiudi(); },
  };
}
