// Le tabelle di Word prendono spesso la spaziatura dallo stile di tabella, che l'editor non applica.
// La scriviamo sui paragrafi interessati: l'aspetto è identico in Word e le righe restano alte uguali.
import JSZip from 'jszip';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const figlio = (n, t) => n && [...n.children].find(c => c.localName === t && c.namespaceURI === W);
const val = n => n?.getAttributeNS(W, 'val');
export async function prepara(dati) {
  try {
    const z = await JSZip.loadAsync(dati), fs = z.file('word/styles.xml'), fd = z.file('word/document.xml'); if (!fs || !fd) return dati;
    const testo = await fd.async('string'); if (!testo.includes('<w:tbl>')) return dati;
    const X = s => new DOMParser().parseFromString(s, 'application/xml'), st = X(await fs.async('string')), doc = X(testo), stili = new Map();
    if (doc.querySelector('parsererror')) return dati;
    let normale; for (const s of st.getElementsByTagNameNS(W, 'style')) { const id = s.getAttributeNS(W, 'styleId'); stili.set(id, s); if (s.getAttributeNS(W, 'type') === 'paragraph' && /1|true/.test(s.getAttributeNS(W, 'default') || '')) normale = id; }
    const spazi = (id, n = 0) => { const s = stili.get(id); if (!s || n > 12) return {}; const o = spazi(val(figlio(s, 'basedOn')), n + 1), e = figlio(figlio(s, 'pPr'), 'spacing'); if (e) for (const a of e.attributes) o[a.localName] = a.value; return o; };
    let toccati = 0;
    for (const t of doc.getElementsByTagNameNS(W, 'tbl')) {
      const ts = spazi(val(figlio(figlio(t, 'tblPr'), 'tblStyle'))); if (!Object.keys(ts).length) continue;
      for (const r of t.children) if (r.localName === 'tr') for (const c of r.children) if (c.localName === 'tc') for (const p of c.children) {
        if (p.localName !== 'p') continue;
        let pr = figlio(p, 'pPr'); const own = figlio(pr, 'spacing'), ps = spazi(val(figlio(pr, 'pStyle')) || normale), add = {};
        for (const k in ts) if (!(k in ps) && !own?.hasAttributeNS(W, k)) add[k] = ts[k];
        if (!Object.keys(add).length) continue;
        if (!pr) p.insertBefore(pr = doc.createElementNS(W, 'w:pPr'), p.firstChild);
        let e = own; if (!e) { e = doc.createElementNS(W, 'w:spacing'); const dopo = ['ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange']; pr.insertBefore(e, [...pr.children].find(x => dopo.includes(x.localName)) || null); }
        for (const k in add) e.setAttributeNS(W, 'w:' + k, add[k]); toccati++;
      }
    }
    if (!toccati) return dati;
    let s = new XMLSerializer().serializeToString(doc); if (!s.startsWith('<?xml')) s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s;
    z.file('word/document.xml', s); return await z.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  } catch { return dati; }
}
