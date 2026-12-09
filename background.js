const KEY = "artistas";
const DIRECTORIO = "X-Imagenes"; //Subcarpeta dentro de tu carpeta de descargas
const HOSTS_PERMITIDOS = ["pbs.twimg.com", "video.twimg.com"];

//Cola para que las escrituras se hagam una por una y no se pisen entre sí
let cola = Promise.resolve();

//Los mensajes vienen de una página web: solo se aceptan URLs de los servidores de medios de X
function urlPermitida(url) {
    try {
        const u = new URL(url);
        return u.protocol === "https:" && HOSTS_PERMITIDOS.includes(u.hostname);
    } catch {
        return false;
    }
}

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
            filename: archivo, //ruta relativa a la carpeta de descargas
            conflictAction: "uniquify", //Si existe, agrega (1), (2)...
            saveAs: false
        });
        return archivo;
    } catch (e) {
        console.error("Descarga fallida: ", e);
        return null;
    }
}

async function guardar({ handle, nombre, avatar, texto, tweetId, tweetUrl, medios, accion }) {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);
    const config = await obtenerConfig();

    const id = handle.toLowerCase();
    const artista = artistas[id] || { handle, nombre, imagenes: [] }; //"imagenes" guarda tambien GIFs y videos
    artista.nombre = nombre; //Por si el artista cambió su nombre visible
    if (avatar && urlPermitida(avatar)) artista.avatar = avatar;

    for (const [i, medio] of medios.entries()) {
        if (!urlPermitida(medio.url)) continue;
        const poster = medio.poster && urlPermitida(medio.poster) ? medio.poster : "";

        const existente = artista.imagenes.find((x) => x.id === medio.id);
        if (existente) {
            if (!existente.texto && texto) existente.texto = texto; //Completa guardados antiguos
            if (!existente.archivo && config.descargar) {
                existente.archivo = await descargar(medio.url, handle, tweetId, i);
            }
            continue; //Evita duplicados
        }

        const archivo = config.descargar ? await descargar(medio.url, handle, tweetId, i) : null;
        artista.imagenes.unshift({
            id: medio.id,
            tipo: medio.tipo, //"imagen" | "gif" | "video"
            url: medio.url,
            poster,
            texto,
            archivo,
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

async function exportar() {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);
    const json = JSON.stringify(artistas, null, 2);
    await chrome.downloads.download({
        url: "data:application/json;charset=utf-8," + encodeURIComponent(json),
        filename: "x-imagenes-respaldo.json",
        saveAs: true
    });
}

chrome.runtime.onMessage.addListener((msg) => {
    if (msg.tipo === "guardar") {
        cola = cola.then(() => guardar(msg)).catch(console.error);
    }
    if (msg.tipo === "exportar") exportar();
});