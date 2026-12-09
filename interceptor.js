//Corre en el contexto de la PÁGINA (world: "MAIN"), antes que los scripts de X.
//Lee en silencio las respuestas GraphQL qu X ya recibe y extrae las URLs mp4 de los videos.
(() => {
    function mejorMp4(media) {
        return (media.video_info?.variants || [])
        .filter((v) => v.content_type === "video/mp4")
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0]?.url; //Mayor calidad
    }

    //Recorre el JSON buscando tweets (objetos con rest_id) que tengan videos
    function recorrer(nodo) {
        if (!nodo || typeof nodo !== "object") return;

        const medios = nodo.legacy?.extended_entities?.media;
        if (nodo.rest_id && Array.isArray(medios)) {
            const videos = medios
            .filter((m) => m.type === "video")
            .map((m) => ({
                tipo: "video",
                id: `video:${m.id_str}`,
                url: mejorMp4(m),
                poster: m.media_url_https
            }))
            .filter((m) => m.url);
            if(videos.length) {
                window.postMessage({ fuente: "x-imagenes", tweetId: nodo.rest_id, medios: videos }, "*");
            }
        }

        for (const valor of Object.values(nodo)) recorrer(valor);
    }

    const fetchOriginal = window.fetch;
    window.fetch = async function (...args) {
        const respuesta = await fetchOriginal.apply(this, args);
        try {
            const url = typeof args[0] === "string" ? args[0] : args[0]?.url;
            if (url && url.includes("/graphql/")) {
                respuesta.clone().json().then(recorrer).catch(() => {}); //clone: la página sigue leyendo la original
            }
        } catch {}
        return respuesta;
    };
})();