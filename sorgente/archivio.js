// Memoria locale del browser (IndexedDB): recenti, cartella collegata, bozza. Niente esce dal PC.
const db = new Promise((ok, no) => {
  const r = indexedDB.open('foglio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const op = async (modo, f) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('kv', modo), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
export const leggi = k => op('readonly', s => s.get(k)).catch(() => undefined);
export const scrivi = (k, v) => op('readwrite', s => s.put(v, k)).catch(() => {});
export const togli = k => op('readwrite', s => s.delete(k)).catch(() => {});
export const svuota = () => op('readwrite', s => s.clear()).catch(() => {});
export async function ricorda(nome, handle) {
  if (!handle) return;
  const l = (await leggi('recenti')) || [], out = [{ nome, handle, quando: Date.now() }];
  for (const r of l) { try { if (!(await r.handle.isSameEntry(handle))) out.push(r); } catch { /* voce non più valida */ } }
  await scrivi('recenti', out.slice(0, 8));
}
