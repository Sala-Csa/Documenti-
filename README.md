# Foglio

Apri un file Word, modificalo e salvalo in PDF. Compila e firma i PDF. Tutto resta sul tuo computer.

## Metterla online con GitHub Pages

1. Su GitHub crea un nuovo repository **pubblico**, per esempio `foglio`.
2. Premi **uploading an existing file** e trascina dentro **tutto il contenuto** di questa cartella (non la cartella stessa). Poi **Commit changes**.
3. Vai in **Settings → Pages**. In *Branch* scegli `main` e `/ (root)`, poi **Save**.
4. Dopo un paio di minuti l'app è su `https://TUO-NOME.github.io/foglio/`.

Nel repository c'è solo il codice dell'app. Non caricarci i tuoi documenti.

## Installarla sul PC

Apri l'indirizzo con **Chrome** o **Edge** e premi **Installa sul PC**.

Per aprire i Word con doppio clic: tasto destro su un file `.docx` → *Apri con* → *Scegli un'altra app* → **Foglio** → *Sempre*.

## Ultimo Word scaricato

Chrome non permette alle app web di leggere la cartella Download intera. Ci sono due modi:

- **Nell'app**: imposta il browser per scaricare in una sottocartella (per esempio `Download\Arrivi`) e collegala una volta con *Collega la cartella*.
- **Su Windows**: copia `Apri ultimo Word.bat` sul desktop. Apre l'ultimo `.docx` arrivato in Download con il programma predefinito, quindi con Foglio se l'hai impostato come sopra.

## Limiti

- Apre `.docx`, non il vecchio `.doc` né i file protetti da password.
- Documenti molto elaborati possono apparire un po' diversi rispetto a Word: controlla l'anteprima.
- La firma è un'immagine, non una firma digitale.

## Modificare il codice

I sorgenti sono in `sorgente/`. Serve Node.js: `cd sorgente && npm install --legacy-peer-deps && npm run build`.
