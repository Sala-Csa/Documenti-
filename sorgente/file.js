export const nativo = 'showOpenFilePicker' in window;
const TIPI = {
  docx: { description: 'Documento Word', accept: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] } },
  pdf: { description: 'PDF', accept: { 'application/pdf': ['.pdf'] } },
};
export const annullato = e => e?.name === 'AbortError';
export async function scegli(tipo) {
  if (nativo) {
    const types = tipo ? [TIPI[tipo]] : [{ description: 'Word o PDF', accept: { ...TIPI.docx.accept, ...TIPI.pdf.accept } }];
    const [h] = await showOpenFilePicker({ id: 'apri', startIn: 'downloads', types });
    return { file: await h.getFile(), handle: h };
  }
  return new Promise((ok, no) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = tipo ? '.' + tipo : '.docx,.pdf';
    i.onchange = () => i.files[0] ? ok({ file: i.files[0], handle: null }) : no(new DOMException('', 'AbortError'));
    i.oncancel = () => no(new DOMException('', 'AbortError')); i.click();
  });
}
// Va chiamata subito dopo il clic: il file si crea dopo, quando i dati sono pronti.
export async function dove(nome, tipo, vicino) {
  if (!nativo) return { nome, handle: null };
  const o = { suggestedName: nome, types: [TIPI[tipo]] };
  let h;
  try { h = await showSaveFilePicker(vicino ? { ...o, startIn: vicino } : { ...o, id: 'salva' }); }
  catch (e) { if (annullato(e) || !vicino) throw e; h = await showSaveFilePicker(o); }
  return { nome: h.name, handle: h };
}
export async function scriviFile(d, dati, mime) {
  if (d.handle) { const w = await d.handle.createWritable(); await w.write(dati); await w.close(); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([dati], { type: mime })); a.download = d.nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function permesso(h, mode = 'read', chiedi = true) {
  if (!h?.queryPermission) return true;
  if (await h.queryPermission({ mode }) === 'granted') return true;
  return chiedi && await h.requestPermission({ mode }) === 'granted';
}
