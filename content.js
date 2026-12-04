//Extrae del tweet (article) el autor y las imágenes
function extraerDatos(article) {
    //El primer <time> enlace a /status/ pertenece al tweet principal (no al citado)
    const enlaceTweet = article.querySelector('a[href*="/status/"] time')?.closest("a");
    if(!enlaceTweet) return null;

    const m = new URL(enlaceTweet.href).pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    if (!m) return null;
    const [, handle, tweetId] = m;

    const nombre = article.querySelector('[data-testid="User-Name"] span')?.textContent?.trim() || handle;

    //Foto de perfil del artista (ignora la de un tweet citado)
    const avatar = 
        [...article.querySelectorAll('[data-testid="Tweet-User-Avatar"] img')]
        .find((img) => !img.closest('div[role="link"]') && img.src.includes("profile_images"))
        ?.src.replace("_normal", "_bigger") || "";

    //Texto de la publicación (ignora el texto de un tweet citado)
    const texto = [...article.querySelectorAll('[data-testid="tweetText"]')].find((el) => !el.closest('div[role="link"]'))?.innerText?.trim() || "";

    const imagenes = [...article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')].filter((img) => !img.closest('div[role="link"]')).map((img) => {
        const u = new URL(img.src);
        u.searchParams.set("name", "orig"); //máxima calidad
        return u.toString();
    });

    return {
        handle,
        nombre,
        avatar,
        texto,
        tweetId,
        tweetUrl: `https://x.com/${handle}/status/${tweetId}`,
        imagenes
    };
}

//Delegación de eventos en fase de captura: se ejecuta ANTES de que X cambie
//el botón de "like" a "unlike", así sabemos que fue un Me gusta de nuevo.
document.addEventListener(
    "click",
    (e) => {
        const boton = e.target.closest('[data-testid="like"], [data-testid="bookmark"]');
        if (!boton) return;

        const article = boton.closest('article[data-testid="tweet"]');
        if (!article) return;

        const datos = extraerDatos(article);
        if (!datos || !datos.imagenes.length) return;

        chrome.runtime.sendMessage({
            tipo: "guardar",
            accion: boton.getAttribute("data-testid"), //"like" o "bookmark"
            ...datos
        });
    },
    true
);
