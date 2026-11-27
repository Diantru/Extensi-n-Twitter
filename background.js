const KEY = "artistas";

//Cola para que las escrituras se hagan una por una y no se pisen entre sí.
let cola = Promise.resolve();

async function guardar({ handle, nombre, texto, tweetId, tweetUrl, imagenes, accion }) {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);

    const id = handle.toLowerCase();
    const artista = artistas[id] || { handle, nombre, imagenes: [] };
    artista.nombre = nombre; //Por si el artista cambió su nombre visible

    for (const url of imagenes) {
        const mediaId = new URL(url).pathname; //identifica la imagen sin parámetros
        const existente = artista.imagenes.find((i) => i.id === mediaId);
        if (existente) {
            if (!existente.texto && texto) existente.texto = texto; //completa guardados antiguos
            continue; //evita duplicados
        }
        artista.imagenes.unshift({
            id: mediaId,
            url,
            texto,
            tweetUrl,
            tweetId,
            accion,
            fecha: new Date().toISOString()
        });
    }

    artista.actualizado = new Date().toISOString();
    artistas[id] = artista;
    await chrome.storage.local.set({ [KEY]: artistas });
}

chrome.runtime.onMessage.addListener((msg) => {
    if (msg.tipo === "guardar") {
        cola = cola.then(() => guardar(msg)).catch(console.error);
    }
});