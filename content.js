//URLs de videos que el interceptor descubró, por id de tweet
const videosPorTweet = new Map();

window.addEventListener("message", (e) => {
    if (e.source !== window || e.data?.fuente !== "x-imagenes") return;
    videosPorTweet.set(e.data.tweetId, e.data.medios);
});

//Extrae del tweet (article) el autor y los medios (imágenes, GIFs y videos)
function extraerDatos(article) {
    //El primer <time> con enlace a /status/ pertenece al tweet principal (no al citado)
    const enlaceTweet = article.querySelector('a[href*="/status/"] time')?.closest("a");
    if (!enlaceTweet) return null;

    const m = new URL(enlaceTweet.href).pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    if (!m) return null;
    const [, handle, tweetId] = m;

    const nombre =
    article.querySelector('[data-testid="User-Name"] span')?.textContent?.trim() || handle;

    //Foto de perfil del artista (ignora la de un tweet citado)
    const avatar =
    [...article.querySelectorAll('[data-testid="Tweet-User-Avatar"] img')]
    .find((img) => !img.closest('div[role="link"]') && img.src.includes("profile_images"))
    ?.src.replace("_normal", "_bigger") || "";

    //Texto de la publicación (ignora el texto de un tweet citado)
    const texto =
    [...article.querySelectorAll('[data-testid="tweetText"]')]
    .find((el) => !el.closest('div[role="link"]'))
    ?.innerText?.trim() || "";

    // Imágenes
    const imagenes = [...article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')]
    .filter((img) => !img.closest('div[role="link"]')) //descarta las de tweets citados
    .map((img) => {
        const u = new URL(img.src);
        u.searchParams.set("name", "orig"); //Máxima calidad
        return { tipo: "imagen", id: u.pathname, url: u.toString() };
    });

    //GIFs: X los sirve como mp4 con la URL directa en el <video>
    const gifs = [...article.querySelectorAll("video")]
    .filter((v) => !v.closest('div[role="link"]'))
    .map((v) => ({ v, src: v.currentSrc || v.src }))
    .filter(({ src }) => src.includes("video.twimg.com/tweet_video/"))
    .map(({ v, src }) => ({
        tipo: "gif",
        id: new URL(src).pathname,
        url: src,
        poster: v.poster || ""
    }));

    //Videos: sus URLs mp4 las aportó el interceptor
    const videos = videosPorTweet.get(tweetId) || [];

    return {
        handle,
        nombre,
        avatar,
        texto,
        tweetId,
        tweetUrl: `https://x.com/${handle}/status/${tweetId}`,
        medios: [...imagenes, ...gifs, ...videos]
    };
}

//Delegación de eventos en fase de captura: se ejecuta ANTES de que X cambie el botón de "like" a "unlike", así sabemos que fue un Me gusta nuevo.

document.addEventListener(
    "click",
    (e) => {
        const boton = e.target.closest('[data-testid="like"], [data-testid="bookmark"]');
        if (!boton) return;

        const article = boton.closest('article[data-testid="tweet"]');
        if (!article) return;

        const datos = extraerDatos(article);
        if (!datos || !datos.medios.length) return;

        chrome.runtime.sendMessage({
            tipo: "guardar",
            accion: boton.getAttribute("data-testid"), //"like" o "bookmark"
            ...datos
        });
    },
    true
);