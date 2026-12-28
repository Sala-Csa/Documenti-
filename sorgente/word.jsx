import React, { createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { DocxEditor, createEmptyDocument } from '@eigenpal/docx-editor-react';
import { undo, redo } from 'prosemirror-history';
import { toggleMark } from 'prosemirror-commands';
import testi from './italiano.txt';
import { FONTS } from './font.js';
import { nuovoPdf, aggiungiPagina } from './esporta-pdf.js';

const i18n = { _lang: 'it' };
for (const r of testi.trim().split('\n')) {
  const p = r.indexOf('='), k = r.slice(0, p).split('.'); let o = i18n;
  k.slice(0, -1).forEach(x => { o = o[x] ??= {}; }); o[k.at(-1)] = r.slice(p + 1);
}
const FAMIGLIE = ['Calibri', 'Arial', 'Times New Roman', 'Cambria', 'Georgia', 'Courier New'];
const attendi = ms => new Promise(r => setTimeout(r, ms));
const quadro = () => new Promise(r => { let f = 0; const k = () => f++ || r(); requestAnimationFrame(k); setTimeout(k, 60); });

export function apriWord(contenitore, { dati, semplice, autore, cambiato, errore, pronto }) {
  const radice = createRoot(contenitore), ref = createRef(), vuoto = dati ? null : createEmptyDocument({ pageWidth: 11906, pageHeight: 16838 });
  let vista = null, facile = semplice, attivo = false;
  const disegna = () => radice.render(
    <DocxEditor ref={ref} documentBuffer={dati || undefined} document={vuoto || undefined} mode="editing" i18n={i18n} fonts={FONTS} fontFamilies={FAMIGLIE}
      showToolbar={!facile} showFileOpen={false} showHelpMenu={false} showRuler={!facile} rulerUnit="cm" showOutlineButton={false} colorMode="light" author={autore || 'Io'}
      documentNameEditable={false} renderTitleBarRight={() => null} renderLogo={() => null}
      onEditorViewReady={v => { vista = v; pronto?.(); }} onChange={() => attivo && cambiato()} onError={errore} />);
  disegna();
  const t = setTimeout(() => { attivo = true; }, 1200);
  const incolla = e => { // modalità semplice: si incolla solo il testo, con lo stile del punto in cui ci si trova
    if (!facile || !vista) return;
    const s = e.clipboardData?.getData('text/plain'); if (!s) return;
    e.preventDefault(); e.stopImmediatePropagation(); vista.pasteText(s);
  };
  contenitore.addEventListener('paste', incolla, true);
  const pagine = () => [...contenitore.querySelectorAll('.layout-page')];
  const marchio = n => { const m = vista?.state.schema.marks; if (m?.[n]) toggleMark(m[n])(vista.state, vista.dispatch); vista?.focus(); };
  return {
    modo(s) { facile = s; disegna(); },
    pagine: () => ref.current?.getTotalPages() || pagine().length,
    salva: () => ref.current.save(),
    annulla() { undo(vista.state, vista.dispatch); vista.focus(); },
    ripeti() { redo(vista.state, vista.dispatch); vista.focus(); },
    grassetto: () => marchio('bold'), corsivo: () => marchio('italic'), sottolineato: () => marchio('underline'),
    zoom: z => ref.current.setZoom(z), leggiZoom: () => ref.current.getZoom(),
    async pdf(titolo, avanza) {
      await document.fonts.ready;
      const st = await nuovoPdf(titolo), qui = ref.current.getCurrentPage?.() || 1, n = pagine().length;
      contenitore.classList.add('esporta');
      try {
        for (let i = 0; i < n; i++) {
          avanza?.(i + 1, n);
          let p = pagine()[i]; p.scrollIntoView({ block: 'center' }); await quadro();
          for (let k = 0; k < 40 && !(p = pagine()[i]).childElementCount; k++) await attendi(25);
          if (n > 6) await attendi(30);
          await Promise.all([...p.querySelectorAll('img')].map(im => im.complete || im.decode().catch(() => {})));
          await aggiungiPagina(st, p);
        }
        return await st.pdf.save();
      } finally { contenitore.classList.remove('esporta'); ref.current?.scrollToPage(qui); }
    },
    chiudi() { clearTimeout(t); contenitore.removeEventListener('paste', incolla, true); radice.unmount(); contenitore.replaceChildren(); },
  };
}
