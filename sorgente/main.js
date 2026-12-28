import '@eigenpal/docx-editor-react/styles.css';
import { apriWord } from './word.jsx';
import { apriPdf, mostra } from './pdf.js';
import { prepara } from './prepara.js';
import { creaFirma, firmaSalvata } from './firma.js';
import { leggi, scrivi, togli, svuota, ricorda } from './archivio.js';
import { scegli, dove, scriviFile, permesso, annullato, nativo } from './file.js';

const $ = s => document.querySelector(s), MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf' };
let D = null; // documento aperto: {tipo, nome, handle, dati, ed, sporco}
const base = n => n.replace(/\.[^.]+$/, '');
const vista = v => { document.body.dataset.vista = v; };
const attesa = t => { $('#attesa').hidden = !t; if (t) $('#attesa p').textContent = t; };
let tt; function toast(t, azione, f) {
  const e = $('#toast'); clearTimeout(tt); e.replaceChildren(Object.assign(document.createElement('span'), { textContent: t }));
  if (azione) { const b = Object.assign(document.createElement('button'), { className: 'testo', textContent: azione }); b.onclick = () => { e.hidden = true; f(); }; e.append(b); }
  e.hidden = false; tt = setTimeout(() => { e.hidden = true; }, azione ? 9000 : 4500);
}
function chiedi(titolo, corpo, azioni) {
  return new Promise(ok => {
    const d = $('#dlg'); d.querySelector('h2').textContent = titolo; const c = d.querySelector('.testo-dlg'); c.innerHTML = corpo; // solo testi fissi dell'app
    const f = d.querySelector('.fila'); f.replaceChildren(...azioni.map(([t, v, k]) => { const b = Object.assign(document.createElement('button'), { textContent: t, className: k || 'chiaro' }); b.onclick = () => { d._v = v; d.close(); }; return b; }));
    d._v = null; d.onclose = () => ok(d._v); d.showModal();
  });
}
const stato = t => { $('#stato').textContent = t; };
function sporco() {
  if (!D) return; D.sporco = true; D.versione = (D.versione || 0) + 1; stato('Modifiche da salvare');
  if (D.tipo === 'word') { clearTimeout(D.tb); D.tb = setTimeout(bozza, 4000); clearTimeout(D.tp); D.tp = setTimeout(contaPagine, 700); }
}
async function bozza() { const d = D; if (d?.tipo !== 'word' || !d.sporco) return; try { const b = await d.ed.salva(); if (b && D === d && d.sporco) { await scrivi('bozza', { nome: d.nome, dati: b, handle: d.handle, quando: Date.now() }); stato('Modifiche da salvare · bozza al sicuro'); } } catch { /* riprova al prossimo cambiamento */ } }
function contaPagine() {
  if (D?.tipo !== 'word') return; const n = D.ed.pagine(); if (!n) return;
  $('#pagine').textContent = n === 1 ? '1 pagina' : n + ' pagine';
  if (!D.pag0) { D.pag0 = n; return; }
  if (document.body.dataset.modo === 'semplice' && n !== D.pag0) { if (D.avv !== n) { D.avv = n; $('#avviso span').textContent = `Attenzione all'impaginazione: il documento aveva ${D.pag0} ${D.pag0 === 1 ? 'pagina' : 'pagine'}, ora ne ha ${n}.`; $('#avviso').hidden = false; } }
  else { $('#avviso').hidden = true; D.avv = 0; }
}

async function chiudi(forza) {
  if (D?.sporco && !forza) {
    const v = await chiedi('Salvare le modifiche?', '<p>Se esci senza salvare, le ultime modifiche vanno perse.</p>', [['Resta qui', null], ['Esci senza salvare', 'no'], [D.tipo === 'word' ? 'Salva Word' : 'Salva PDF', 'si', 'rosso']]);
    if (!v) return false; if (v === 'si' && !await (D.tipo === 'word' ? salvaWord() : salvaPdf())) return false;
  }
  if (D) { clearTimeout(D.tb); clearTimeout(D.tp); D.ed?.chiudi(); if (D.tipo === 'word') await togli('bozza'); }
  D = null; $('#avviso').hidden = true; $('#prova').hidden = true; vista('casa'); document.title = 'Foglio'; aggiorna(); return true;
}

async function apri({ file, handle, dati, nome, sporcoSubito }) {
  nome ||= file.name; const est = nome.split('.').pop().toLowerCase();
  if (!['docx', 'pdf'].includes(est)) {
    await chiedi('Questo file non si può aprire', est === 'doc' ? '<p>È un Word nel vecchio formato .doc. Aprilo in Word, LibreOffice o Google Documenti e salvalo come <b>.docx</b>.</p>' : '<p>L\'app apre file Word (.docx) e PDF.</p>', [['Ho capito', 1, 'blu']]); return;
  }
  if (D && !await chiudi()) return;
  $('#toast').hidden = true; attesa('Apro ' + nome + '…');
  try {
    dati ||= await file.arrayBuffer(); const u8 = new Uint8Array(dati);
    if (est === 'docx' && !(u8[0] === 0x50 && u8[1] === 0x4b)) throw new Error(u8[0] === 0xd0 ? 'password' : 'rovinato');
    $('#nome').textContent = nome; document.title = nome + ' – Foglio'; stato('');
    if (est === 'docx') await iniziaWord(nome, await prepara(dati), handle, sporcoSubito); else await iniziaPdf(nome, u8, handle, sporcoSubito);
    ricorda(nome, handle);
  } catch (e) {
    console.error(e); D?.ed?.chiudi(); D = null; vista('casa');
    const pw = e.message === 'password' || e.name === 'PasswordException';
    chiedi('Non riesco ad aprire il file', pw ? '<p>È protetto da password. Togli la protezione e riprova.</p>' : '<p>Il file sembra danneggiato o non completo. Prova a scaricarlo di nuovo.</p>', [['Ho capito', 1, 'blu']]);
  } finally { attesa(); }
}
function iniziaWord(nome, dati, handle, sp) {
  vista('word'); document.body.dataset.modo = localStorage.modo || 'semplice'; modi();
  return new Promise((ok, no) => {
    const lim = setTimeout(ok, 15000); let fatto = false;
    D = { tipo: 'word', nome, handle, sporco: false };
    D.ed = apriWord($('#editor'), { dati, semplice: document.body.dataset.modo === 'semplice', cambiato: sporco, errore: e => { clearTimeout(lim); no(e); }, pronto() {
      if (fatto) return; fatto = true; const d = D;
      const w = async () => { for (let i = 0; i < 100 && !$('#editor .layout-page'); i++) await new Promise(r => setTimeout(r, 60)); await document.fonts.ready; clearTimeout(lim); $('#zoom').textContent = '100%'; $('#pagine').textContent = ''; ok(); setTimeout(() => D === d && contaPagine(), 1100); if (sp) sporco(); };
      w();
    } });
  });
}
async function iniziaPdf(nome, dati, handle, sp) {
  vista('pdf'); D = { tipo: 'pdf', nome, handle, dati, sporco: false };
  D.ed = await apriPdf($('#pdf'), dati, { cambiato: sporco, scelto: () => {} });
  $('#blocca').closest('label').hidden = !D.ed.campi; if (D.ed.campi) stato('Compila i campi azzurri'); if (sp) sporco();
}
const nuovo = async () => { if (D && !await chiudi()) return; $('#nome').textContent = 'Nuovo documento.docx'; stato(''); attesa('Preparo il foglio…'); try { await iniziaWord('Nuovo documento.docx', null, null); } finally { attesa(); } };

async function esegui(f) { try { return await f(); } catch (e) { attesa(); if (annullato(e)) return false; console.error(e); await chiedi('Non è andata a buon fine', e.name === 'NoModificationAllowedError' || e.name === 'InvalidStateError' || e.name === 'NotReadableError' ? '<p>Il file è aperto in un altro programma. Chiudilo lì e riprova.</p>' : '<p>Riprova; se succede ancora, salva con un altro nome o in un\'altra cartella.</p>', [['Ho capito', 1, 'blu']]); return false; } }
const salvaWord = () => esegui(async () => {
  if (D?.tipo !== 'word') return false; const d = D;
  if (!d.handle || !await permesso(d.handle, 'readwrite')) { const q = await dove(d.nome, 'docx', d.handle); d.handle = q.handle; d.nome = q.nome; $('#nome').textContent = q.nome; }
  const v = d.versione, b = await d.ed.salva(); if (!b) throw new Error('vuoto');
  await scriviFile({ nome: d.nome, handle: d.handle }, b, MIME.docx); if (d.versione === v) { d.sporco = false; stato('Salvato'); clearTimeout(d.tb); await togli('bozza'); } ricorda(d.nome, d.handle); toast('Word salvato'); return true;
});
async function creaPdf() {
  attesa('Creo il PDF…');
  try { return D.tipo === 'word' ? await D.ed.pdf(base(D.nome), (i, n) => n > 1 && attesa(`Creo il PDF… pagina ${i} di ${n}`)) : await D.ed.salva({ blocca: $('#blocca').checked }); }
  finally { attesa(); }
}
const salvaPdf = pronto => esegui(async () => {
  if (!D) return false; const d = D, nome = base(d.nome) + (d.tipo === 'pdf' ? ' - firmato' : '') + '.pdf', q = await dove(nome, 'pdf', d.handle);
  const v = d.versione, b = pronto instanceof Uint8Array ? pronto : await creaPdf(); await scriviFile(q, b, MIME.pdf);
  ricorda(q.nome, q.handle); $('#prova').hidden || chiudiProva();
  if (d.tipo === 'pdf') { if (v === d.versione) d.sporco = false; stato('PDF salvato'); toast('PDF salvato: ' + q.nome); }
  else toast('PDF salvato: ' + q.nome, 'Aggiungi la firma', async () => { apri({ nome: q.nome, dati: b.slice().buffer, handle: q.handle }); });
  return true;
});

let prova = null;
const anteprima = () => esegui(async () => {
  if (!D || prova) return; const b = await creaPdf(); $('#prova').hidden = false; prova = { b }; prova.v = await mostra(b, $('#provaPagine'), Math.min(innerWidth - 60, 900));
  const n = prova.v.pagine.length; $('#provaInfo').textContent = `${n} ${n === 1 ? 'pagina' : 'pagine'} · così uscirà il PDF`; $('#provaNo').focus();
});
function chiudiProva() { prova?.v?.chiudi(); prova = null; $('#prova').hidden = true; }
$('#provaNo').onclick = chiudiProva; $('#provaSalva').onclick = () => salvaPdf(prova.b);
$('#provaStampa').onclick = () => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;border:0'; f.src = URL.createObjectURL(new Blob([prova.b], { type: MIME.pdf })); f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { toast('Salva il PDF e stampalo da lì'); } }; document.body.append(f); setTimeout(() => { URL.revokeObjectURL(f.src); f.remove(); }, 180000); };

function modi() { const s = document.body.dataset.modo === 'semplice'; $('#mSemplice').setAttribute('aria-pressed', s); $('#mCompleta').setAttribute('aria-pressed', !s); }
for (const [id, m] of [['#mSemplice', 'semplice'], ['#mCompleta', 'completa']]) $(id).onclick = () => { document.body.dataset.modo = m; localStorage.modo = m; modi(); D?.ed.modo(m === 'semplice'); contaPagine(); };
$('#mini').onmousedown = e => e.preventDefault();
$('#mini').onclick = e => {
  const c = e.target.closest('button')?.dataset.c; if (!c || !D) return;
  if (c === 'trova') $('#editor .ProseMirror').dispatchEvent(new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', ctrlKey: true, bubbles: true, cancelable: true }));
  else if (c === 'meno' || c === 'piu') { const z = Math.max(.5, Math.min(2, Math.round((D.ed.leggiZoom() + (c === 'piu' ? .1 : -.1)) * 10) / 10)); D.ed.zoom(z); $('#zoom').textContent = Math.round(z * 100) + '%'; }
  else D.ed[c]();
};
const [avAnn, avOk] = $('#avviso').querySelectorAll('button'); avAnn.onclick = () => { D?.ed.annulla(); $('#avviso').hidden = true; }; avOk.onclick = () => { $('#avviso').hidden = true; };

$('#strumenti').onclick = async e => {
  const b = e.target.closest('button'), a = b?.dataset.a; if (!a || !D) return;
  if (a === 'meno' || a === 'piu') return D.ed.ingrandisci(a === 'piu' ? 1.12 : 1 / 1.12);
  let x;
  if (a === 'firma' || a === 'cambia') { const f = (a === 'firma' && await firmaSalvata()) || await creaFirma(); if (!f) return; x = { tipo: 'firma', ...f }; }
  else if (a === 'testo') x = { tipo: 'testo' };
  else if (a === 'data') x = { tipo: 'testo', testo: new Date().toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) };
  else x = { tipo: 'spunta', testo: a === 'si' ? '✓' : '✗', corpo: 16 };
  D.ed.usa(x); toast(a === 'testo' ? 'Clicca sul foglio dove vuoi scrivere' : 'Clicca sul foglio nel punto giusto');
};

// ---- Inizio ----
function voce(nome, info, clic, primo) {
  const b = document.createElement('button'), p = /\.pdf$/i.test(nome); b.className = 'voce' + (primo ? ' primo' : '');
  const i = Object.assign(document.createElement('i'), { className: p ? 'p' : '', textContent: p ? 'PDF' : 'W' }), s = Object.assign(document.createElement('span'), { textContent: nome, title: nome }), m = Object.assign(document.createElement('small'), { textContent: info });
  b.append(i, s, m); b.onclick = clic; return b;
}
const vuoto = t => Object.assign(document.createElement('p'), { className: 'vuoto', textContent: t });
function quando(t) { const m = Math.floor((Date.now() - t) / 60000); if (m < 1) return 'adesso'; if (m < 60) return m + ' min fa'; const d = new Date(t), o = new Date(); const g = Math.round((new Date(o.getFullYear(), o.getMonth(), o.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5), h = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); return g === 0 ? 'oggi ' + h : g === 1 ? 'ieri ' + h : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); }
const daHandle = h => esegui(async () => { if (!await permesso(h)) return; let f; try { f = await h.getFile(); } catch { await chiedi('File non trovato', '<p>È stato spostato, rinominato o eliminato.</p>', [['Ho capito', 1, 'blu']]); return; } await apri({ file: f, handle: h }); });

async function cercaWord(dir, liv = 0, out = []) {
  for await (const h of dir.values()) {
    if (h.kind === 'file' && /\.docx$/i.test(h.name) && !h.name.startsWith('~$')) { try { const f = await h.getFile(); out.push({ h, nome: h.name, t: f.lastModified }); } catch { /* in uso */ } }
    else if (h.kind === 'directory' && liv < 1) await cercaWord(h, liv + 1, out).catch(() => {});
  }
  return out;
}
let visti = '', primaVolta = true, inCorso = false;
async function scaricati() {
  if (inCorso || !nativo) return; inCorso = true;
  try {
    const dir = await leggi('cartella'), box = $('#scaricati');
    if (!dir) { box.replaceChildren(vuoto('Collega una volta la cartella dei download: qui comparirà da solo l\'ultimo Word arrivato.')); return; }
    $('#cartella').textContent = 'Cambia cartella';
    if (!await permesso(dir, 'read', false)) { const b = Object.assign(document.createElement('button'), { className: 'blu', textContent: `Mostra i Word in "${dir.name}"` }); b.onclick = async () => { if (await permesso(dir)) { visti = ''; scaricati(); } }; box.replaceChildren(b); visti = ''; return; }
    const l = (await cercaWord(dir)).sort((a, b) => b.t - a.t).slice(0, 4), k = l.map(x => x.nome + x.t).join('|');
    if (k !== visti || document.body.dataset.vista === 'casa') box.replaceChildren(...(l.length ? l.map((x, i) => voce(x.nome, quando(x.t), () => daHandle(x.h), !i)) : [vuoto(`Nessun Word in "${dir.name}" per ora.`)]));
    if (!primaVolta && l[0] && k !== visti && !visti.includes(l[0].nome + l[0].t) && Date.now() - l[0].t < 120000 && l[0].nome !== D?.nome) toast('Nuovo Word: ' + l[0].nome, 'Apri', () => daHandle(l[0].h));
    visti = k; primaVolta = false;
  } catch { $('#scaricati').replaceChildren(vuoto('Non trovo più la cartella collegata: scegline un\'altra.')); } finally { inCorso = false; }
}
$('#cartella').onclick = async () => {
  if (!await chiedi('Collega la cartella', '<p>Chrome non lascia collegare la cartella Download intera, ma una cartella <b>dentro</b> Download sì. Si fa una volta sola:</p><ol><li>In Chrome o Edge apri Impostazioni → Download e cambia il percorso in una nuova cartella, per esempio <b>Download\\Arrivi</b>.</li><li>Premi qui sotto e scegli la stessa cartella.</li></ol><p>Da quel momento ogni Word scaricato compare qui da solo.</p><p>In alternativa, su Windows usa <b>Apri ultimo Word.bat</b>: funziona sulla cartella Download normale.</p>', [['Non ora', null], ['Scegli la cartella', 1, 'blu']])) return;
  try { const d = await showDirectoryPicker({ id: 'arrivi', startIn: 'downloads', mode: 'read' }); await scrivi('cartella', d); visti = ''; primaVolta = true; scaricati(); } catch (e) { if (!annullato(e)) toast('Questa cartella non si può collegare'); }
};
async function aggiorna() {
  const r = (await leggi('recenti')) || []; $('#recenti').replaceChildren(...(r.length ? r.slice(0, 5).map(x => voce(x.nome, quando(x.quando), () => daHandle(x.handle))) : [vuoto(nativo ? 'I file che apri compariranno qui.' : 'Con Chrome o Edge qui trovi i file recenti.')]));
  const b = await leggi('bozza'); $('#bozza').hidden = !b; if (b) $('#bozzaNome').textContent = `${b.nome}, ${quando(b.quando)}`;
  $('#cartella').hidden = !nativo; if (!nativo) $('#scaricati').replaceChildren(vuoto('Il rilevamento automatico funziona con Chrome o Edge su PC.')); else scaricati();
}
$('#bozzaSi').onclick = async () => { const b = await leggi('bozza'); if (b) apri({ nome: b.nome, dati: b.dati, handle: b.handle, sporcoSubito: true }); };
$('#bozzaNo').onclick = async () => { await togli('bozza'); aggiorna(); };
setInterval(() => document.visibilityState === 'visible' && scaricati(), 5000); addEventListener('focus', scaricati);
$('#datiBtn').onclick = async () => {
  const v = await chiedi('I miei dati', '<p>Word e PDF sono normali file nelle tue cartelle. L\'app non ne invia copie a nessuno.</p><p>Su questo computer l\'app ricorda:</p><ul><li>l\'elenco dei file recenti e la cartella collegata</li><li>la bozza non salvata del Word aperto</li><li>la tua firma, se hai scelto di ricordarla</li></ul>', [['Chiudi', null], ['Cancella questi dati', 1, 'rosso']]);
  if (v) { await svuota(); localStorage.removeItem('modo'); visti = ''; $('#cartella').textContent = 'Collega la cartella'; aggiorna(); toast('Dati dell\'app cancellati. I tuoi file sono intatti.'); }
};
const daScelta = t => esegui(async () => apri(await scegli(t)));
$('#apriW').onclick = () => daScelta('docx'); $('#apriP').onclick = () => daScelta('pdf'); $('#nuovoW').onclick = nuovo;
$('#indietro').onclick = () => chiudi(); $('#salvaW').onclick = salvaWord; $('#salvaP').onclick = () => salvaPdf(); $('#anteprima').onclick = anteprima;

addEventListener('keydown', e => {
  if (e.key === 'Escape' && prova) return chiudiProva();
  if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase();
  if (!['s', 'p', 'o'].includes(k)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!$('#attesa').hidden) return;
  if (k === 'o') daScelta(); else if (!D) return; else if (k === 'p') salvaPdf(prova?.b); else D.tipo === 'word' && !prova ? salvaWord() : salvaPdf(prova?.b);
}, true);
addEventListener('beforeunload', e => { if (D?.sporco) e.preventDefault(); });
let liv = 0; const conFile = e => e.dataTransfer?.types.includes('Files') && !document.querySelector('dialog[open]') && !prova;
addEventListener('dragenter', e => { if (conFile(e)) { liv++; if (document.body.dataset.vista !== 'word') $('#trascina').hidden = false; } }, true);
addEventListener('dragleave', e => { if (conFile(e) && --liv <= 0) { liv = 0; $('#trascina').hidden = true; } }, true);
addEventListener('dragover', e => { if (conFile(e)) e.preventDefault(); }, true);
addEventListener('drop', async e => {
  liv = 0; $('#trascina').hidden = true; if (!conFile(e)) return; const it = [...e.dataTransfer.items].find(i => i.kind === 'file'), f = it?.getAsFile();
  if (!f || (document.body.dataset.vista === 'word' && f.type.startsWith('image/'))) return; // le immagini vanno nel documento
  e.preventDefault(); e.stopImmediatePropagation(); const h = await it.getAsFileSystemHandle?.().catch(() => null); if (h?.kind === 'directory') return; apri({ file: f, handle: h || null });
}, true);
window.launchQueue?.setConsumer(async p => { const h = p.files?.[0]; if (h) daHandle(h); });
let inst; addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; $('#installa').hidden = false; });
$('#installa').onclick = async () => { inst?.prompt(); if ((await inst?.userChoice)?.outcome === 'accepted') $('#installa').hidden = true; };
addEventListener('appinstalled', () => { $('#installa').hidden = true; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__foglio = { apri }; aggiorna();
