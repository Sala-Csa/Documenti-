// Finestra per creare la firma: disegnata, scritta o da foto. Restituisce un PNG trasparente.
import { leggi, scrivi, togli } from './archivio.js';
const $ = s => document.querySelector(s);
function ritaglia(c) {
  const x = c.getContext('2d'), { width: w, height: h } = c, d = x.getImageData(0, 0, w, h).data; let a = w, b = h, e = 0, f = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 12) { if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j; }
  if (e <= a || f <= b) return null;
  const o = document.createElement('canvas'), m = 6; o.width = e - a + 2 * m; o.height = f - b + 2 * m; o.getContext('2d').drawImage(c, m - a, m - b);
  return { src: o.toDataURL('image/png'), rap: o.height / o.width };
}
export function creaFirma() {
  return new Promise(async fine => {
    const dlg = $('#dlgFirma'), tela = $('#tela'), x = tela.getContext('2d', { willReadFrequently: true }), INK = '#12275c'; let modo = 'disegna', foto = null, esito = null;
    tela.width = 1200; tela.height = 440; let ult = null;
    const vai = m => { modo = m; dlg.querySelectorAll('[data-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === m)); dlg.querySelectorAll('[data-vista]').forEach(v => v.hidden = v.dataset.vista !== m); $('#firmaErr').textContent = ''; };
    vai('disegna'); $('#firmaTesto').value = ''; $('#fotoEsito').hidden = true;
    dlg.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => vai(b.dataset.modo));
    const pt = e => { const r = tela.getBoundingClientRect(); return [(e.clientX - r.left) * 1200 / r.width, (e.clientY - r.top) * 440 / r.height]; };
    tela.onpointerdown = e => { tela.setPointerCapture(e.pointerId); const p = pt(e); ult = { p, m: p, s: 8 }; x.fillStyle = INK; x.beginPath(); x.arc(...p, 4, 0, 7); x.fill(); };
    tela.onpointermove = e => { if (!ult) return; for (const v of e.getCoalescedEvents?.() || [e]) { const p = pt(v), m = [(p[0] + ult.p[0]) / 2, (p[1] + ult.p[1]) / 2], vel = Math.hypot(p[0] - ult.p[0], p[1] - ult.p[1]); const s = ult.s * .7 + Math.max(4, 11 - vel * .12) * .3; x.strokeStyle = INK; x.lineWidth = s; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(...ult.m); x.quadraticCurveTo(...ult.p, ...m); x.stroke(); ult = { p, m, s }; } };
    tela.onpointerup = tela.onpointercancel = () => { ult = null; };
    $('#telaPulisci').onclick = () => x.clearRect(0, 0, 1200, 440);
    $('#firmaFoto').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const b = await createImageBitmap(f), k = Math.min(1, 1400 / b.width), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; const q = c.getContext('2d'); q.drawImage(b, 0, 0, c.width, c.height);
        const d = q.getImageData(0, 0, c.width, c.height), a = d.data; // lo sfondo chiaro diventa trasparente
        for (let i = 0; i < a.length; i += 4) { const l = Math.min(a[i], a[i + 1], a[i + 2]); a[i + 3] = Math.min(a[i + 3], Math.max(0, Math.min(255, (175 - l) * 4))); }
        q.putImageData(d, 0, 0); foto = ritaglia(c); $('#fotoEsito').hidden = !foto; if (foto) $('#fotoEsito').src = foto.src; else $('#firmaErr').textContent = 'Non trovo la firma: usa una foto con inchiostro scuro su foglio bianco.';
      } catch { $('#firmaErr').textContent = 'Immagine non leggibile.'; }
      e.target.value = '';
    };
    $('#firmaOk').onclick = async () => {
      let r = null;
      if (modo === 'disegna') r = ritaglia(tela);
      else if (modo === 'foto') r = foto;
      else if ($('#firmaTesto').value.trim()) { const fam = dlg.querySelector('[name=stileFirma]:checked').value, c = document.createElement('canvas'); c.width = 1800; c.height = 360; const q = c.getContext('2d'); await document.fonts.load(`150px "${fam}"`); q.font = `150px "${fam}"`; q.fillStyle = INK; q.textBaseline = 'middle'; q.fillText($('#firmaTesto').value.trim(), 40, 180, 1720); r = ritaglia(c); }
      if (!r) { $('#firmaErr').textContent = 'La firma è vuota.'; return; }
      $('#firmaRicorda').checked ? await scrivi('firma', r) : await togli('firma'); esito = r; dlg.close();
    };
    $('#firmaNo').onclick = () => dlg.close();
    dlg.onclose = () => { x.clearRect(0, 0, 1200, 440); fine(esito); };
    dlg.showModal();
  });
}
export const firmaSalvata = () => leggi('firma');
