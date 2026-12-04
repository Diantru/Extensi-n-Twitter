const KEY = "artistas";

//Cola para que las escrituras se hagan una por una y no se pisen entre sí.
let cola = Promise.resolve();

const DIRECTORIO = "X-Imagenes"; //Subcarpeta dentro de tu carpeta de descargas.

async function obtenerConfig() {
    const { config = { descargar: true } } = await chrome.storage.local.get("config");
    return config;
}

function extension(url) {
    const u = new URL(url);
    return u.searchParams.get("format") || u.pathname.match(/\.(\w+)$/)?.[1] || "jpg";
}

async function descargar(url, handle, tweetId, indice) {
    const archivo = `${DIRECTORIO}/${handle}/${handle}_${tweetId}_${indice + 1}.${extension(url)}`;
    try {
        await chrome.downloads.download({
            url,
            filename: archivo,    //ruta relativa a la carpeta de descargas
            conflictAction: "uniquify",   //si existe agrega (1), (2)...
            saveAs: false
        });
        return archivo;
    } catch (e) {
        console.error("Descarga fallida", e);
        return null;
    }
}

async function guardar({ handle, nombre, avatar, texto, tweetId, tweetUrl, imagenes, accion }) {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);
    const config = await obtenerConfig();

    const id = handle.toLowerCase();
    const artista = artistas[id] || { handle, nombre, imagenes: [] };
    artista.nombre = nombre; //Por si el artista cambió su nombre visible
    if (avatar) artista.avatar = avatar;

    for (const [i, url] of imagenes.entries()) {
        const mediaId = new URL(url).pathname; //identifica la imagen sin parámetros
        const existente = artista.imagenes.find((x) => x.id === mediaId);
        if (existente) {
            if (!existente.texto && texto) existente.texto = texto; //completa guardados antiguos
            if (!existente.archivo && config.descargar) {
                existente.archivo = await descargar(url, handle, tweetId, i);
            }
            continue; //evita duplicados
        }
        const archivo = config.descargar ? await descargar(url, handle, tweetId, i) : null;
        artista.imagenes.unshift({
            id: mediaId,
            url,
            texto,
            archivo, //ruta relativa donde se descargo (o null).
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