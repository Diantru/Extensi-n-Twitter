const KEY = "artistas";
const cont = document.getElementById("lista");
const buscador = document.getElementById("buscar");
const selOrden = document.getElementById("orden");
const chkDescargar = document.getElementById("descargar");
const stats = document.getElementById("stats");
const abiertos = new Set(); //reuerda que artistas estaban desplegados al re-renderizar

//Si se abre como pestaña completa (popup.html?pagina=1) usa todo el espacio
if (new URLSearchParams(location.search).has("pagina")) {
    document.body.classList.add("pagina");
    document.getElementById("pestana").hidden = true;
}

const ORDENES = {
    reciente: (A, B) => B.actualizado.localeCompare(A.actualizado),
    antiguo: (A, B) => A.actualizado.localeCompare(B.actualizado),
    "nombre-asc": (A, B) => A.nombre.localeCompare(B.nombre, "es", { sensitivity: "base"}),
    "nombre-desc": (A, B) => B.nombre.localeCompare(A.nombre, "es", { sensitivity: "base"}),
    "handle-asc": (A, B) => A.handle.localeCompare(B.handle, "es", { sensitivity: "base"}),
    "cantidad-desc": (A, B) => B.imagenes.length - A.imagenes.length || A.nombre.localeCompare(B.nombre, "es"),
    "cantidad-asc": (A, B) => A.imagenes.length - B.imagenes.length || A.nombre.localeCompare(B.nombre, "es")
};

const miniatura = (url, tam = "small") => {
    const u = new URL(url);
    u.searchParams.set("name", tam);
    return u.toString();
};

//Miniatura de un medio: el poster si es GIF/video; si es imagen, la version reducida
const urlMiniatura = (m, tam = "small") => m.poster || miniatura(m.url, tam);

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

//Crea un elemento con clase y texto (el texto va con textContent, nunca como HTML)
function el(tag, clase = "", texto = "") {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    return e;
}

function btn(texto, onclick, clase = "btn", titulo = "") {
    const b = el("button", clase, texto);
    b.title = titulo;
    b.onclick = onclick;
    return b;
}

//Foto de perfil redonda; si no hay (o falla) muestra la inicial del @usuario
function avatar(artista, chico = false) {
    const caja = el("div", chico ? "avatar chico" : "avatar");
    const inicial = () => (caja.textContent = artista.handle[0].toUpperCase());
    if (artista.avatar) {
        const img = el("img");
        img.src = artista.avatar;
        img.alt = "";
        img.onerror = () => {
            img.remove();
            inicial();
        };
        caja.append(img);
    } else {
        inicial();
    }
    return caja;
}

function bloqueNombre(artista) {
    const quien = el("div", "quien");
    quien.append(el("span", "nombre", artista.nombre), el("span", "handle", `@${artista.handle}`));
    return quien;
}

//Elemento grande de la vista previa: <video> para GIFs y videos, <img> para imágenes
function elementoMedia(m) {
    if (m.tipo === "gif" || m.tipo === "video") {
        const v = el("video", "foto");
        v.src = m.url;
        v.poster = m.poster || "";
        v.playsInline = true;
        v.preload = "metadata";
        v.controls = m.tipo === "video";
        v.muted = m.tipo === "gif";
        v.loop = m.tipo === "gif";
        v.autoplay = m.tipo === "gif";
        return v;
    }
    const foto = el("img", "foto");
    foto.src = miniatura(m.url, "medium");
    foto.alt = "Imagen de la publicación";
    return foto;
}

//Dibuja la "vista previa de la publicacion" a partir de los datos guardados
function pintarVista(panel, artista, img) {
    panel.innerHTML = "";
    const esBookmark = img.accion === "bookmark";

    const cab = el("div", "vista-cab");
    cab.append(
        avatar(artista, true),
        bloqueNombre(artista),
        el("span", `chip ${esBookmark ? "bookmark" : "like"}`, esBookmark ? "Guardado" : "Me gusta")
    );

    const texto = el("p", img.texto ? "texto" : "texto sin", img.texto || "(Sin texto guardado)");

    const foto = elementoMedia(img);

    const fecha = new Date(img.fecha).toLocaleDateString("es", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
    const pie = el("div", "vista-pie");
    pie.append(
        el("span", "", fecha),
        btn("Abrir publicación", () => chrome.tabs.create({ url: img.tweetUrl }), "btn azul")
    );

    panel.append(cab, texto, foto, pie);
}

async function leer() {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);
    return artistas;
}

//Solo guarda: el redibujado lo dispara chrome.storage.onChanged (ver al final)
async function escribir(artistas) {
    await chrome.storage.local.set({ [KEY]: artistas});
}

async function render() {
    const artistas = await leer();
    const filtro = buscador.value.trim().toLowerCase();
    cont.innerHTML = "";

    const total = Object.keys(artistas).length;
    const totalImg = Object.values(artistas).reduce((suma, a) => suma + a.imagenes.length, 0);
    stats.textContent = `${plural(total, "artista", "artistas")} · ${plural(totalImg, "medio", "medios")}`;
    
    const comparar = ORDENES[selOrden.value] || ORDENES.reciente;
    const ids = Object.keys(artistas)
    .filter((id) => id.includes(filtro) || artistas[id].nombre.toLowerCase().includes(filtro))
    .sort((a, b) => comparar(artistas[a], artistas[b]));

    if (!ids.length) {
        cont.append(el("p", "vacio", total ? "Sin resultados." : "Aún no hay artistas guardados"));
        return;
    }

    ids.forEach((id) => {
        const artista = artistas[id];
        const n = artista.imagenes.length;

        const det = el("details", "artista");
        det.open = abiertos.has(id);
        det.ontoggle = () => (det.open ? abiertos.add(id) : abiertos.delete(id));

        const sum = el("summary");
        sum.append(avatar(artista), bloqueNombre(artista), el("span", "contador", plural(n, "medio", "medios")));

        const detalle = el("div", "detalle");

        const barra = el("div", "barra");
        barra.append(
            btn("Ver perfil", () => chrome.tabs.create({ url: `https://x.com/${artista.handle}` })),
            btn(
                "Borrar artista",
                async () => {
                    if (!confirm(`¿Quitar a @${artista.handle} y sus ${n} elementos de la lista?`)) return;
                    delete artistas[id];
                    await escribir(artistas);
                },
                "btn peligro"
            )
        );

        const vista = el("div", "vista");
        const grid = el("div", "grid");

        artista.imagenes.forEach((img) => {
            const celda = el("div", "celda");

            //Miniatura: clic abre la imagen; al pasar el cursor actualiza la vista previa
            const enlace = el("a");
            enlace.href = img.url;
            enlace.target = "_blank";
            enlace.onmouseenter = () => pintarVista(vista, artista, img);
            const imagen = el("img");
            imagen.src = urlMiniatura(img);
            imagen.loading = "lazy";
            imagen.alt = "Vista previa";
            imagen.onerror = () => {
                enlace.classList.add("roto");
                enlace.textContent = "Sin vista previa";
            };
            enlace.append(imagen);

            const acciones = el("div", "acciones");
            acciones.append(
                btn("↗", () => chrome.tabs.create( { url: img.tweetUrl}), "icono", "Abrir el tweet original"),
                btn(
                    "⧉",
                    () => chrome.windows.create({ url: img.url , type: "popup", width: 900, height: 700 }),
                    "icono",
                    "Abrir en ventana aparte"   
                ),
                btn("🔗", () => navigator.clipboard.writeText(img.url), "icono", "Copiar enlace de la imagen"),
                btn(
                    "✕",
                    async () => {
                        artista.imagenes = artista.imagenes.filter((i) => i.id !== img.id);
                        if (!artista.imagenes.length) delete artistas[id];
                        await escribir(artistas);
                    },
                    "icono peligro",
                    "Quitar de la lista"
                )
            );

            celda.append(enlace, acciones);
            if (img.archivo) celda.append(el("span", "badge", "⬇")); //Ya descargada
            if (img.tipo === "gif" || img.tipo === "video") {
                celda.append(el("span", "tipo", img.tipo === "gif" ? "GIF" : "▶ Video"));
            }
            grid.append(celda);
        });

        pintarVista(vista, artista, artista.imagenes[0]); //Por defecto: La más reciente
        detalle.append(barra, vista, grid);
        det.append(sum, detalle);
        cont.append(det);
    });
}

buscador.oninput = render;

selOrden.onchange = () => {
    chrome.storage.local.set({ orden: selOrden.value });
    render();
};

chkDescargar.onchange = () =>
    chrome.storage.local.set({ config: { descargar: chkDescargar.checked } });

document.getElementById("limpiar").onclick = () => {
    if(confirm("¿Borrar todos los artistas e imagenes guardados?")) escribir({});
};

document.getElementById("exportar").onclick = () =>
    chrome.runtime.sendMessage({ tipo: "exportar" });

document.getElementById("pestana").onclick = () =>
    chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?pagina=1") });

//Si cambian los datos (p. ej. das Me gusta en X con la pestaña abierta), se redibuja solo
chrome.storage.onChanged.addListener((cambios, area) => {
    if (area === "local" && cambios[KEY]) render();
});

//Arranque: restaura el orden y la opcion de descarga, y recién entonces dibuja
chrome.storage.local.get(["orden", "config"])
.then(({ orden = "reciente", config = { descargar: true } }) => {
    selOrden.value = orden;
    chkDescargar.checked = config.descargar;
    render();
});