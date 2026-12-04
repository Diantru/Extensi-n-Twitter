const KEY = "artistas";
const cont = document.getElementById("lista");
const buscador = document.getElementById("buscar");
const abiertos = new Set(); //reuerda que artistas estaban desplegados al re-renderizar
const selOrden = document.getElementById("orden");

const miniatura = (url, tam = "small") => {
    const u = new URL(url);
    u.searchParams.set("name", tam);
    return u.toString();
};

const ORDENES = {
    reciente: (A, B) => B.actualizado.localeCompare(A.actualizado),
    antiguo: (A, B) => A.actualizado.localeCompare(B.actualizado),
    "nombre-asc": (A, B) => A.nombre.localeCompare(B.nombre, "es", { sensitivity: "base "}),
    "nombre-desc": (A, B) => B.nombre.localeCompare(A.nombre, "es", { sensitivity: "base"}),
    "handle-asc": (A, B) => A.handle.localeCompare(B.handle, "es", { sensitivity: "base"}),
    "cantidad-desc": (A, B) => B.imagenes.length - A.imagenes.length || A.nombre.localeCompare(B.nombre, "es"),
    "cantidad-asc": (A, B) => A.imagenes.length - B.imagenes.length || A.nombre.localeCompare(B.nombre, "es")
};

function btn(texto, onclick, titulo = "") {
    const b = document.createElement("button");
    b.textContent = texto;
    b.title = titulo;
    b.onclick = onclick;
    return b;
}

//Dibuja la "vista previa de la publicacion" a partir de los datos guardados
function pintarVista(panel, artista, img) {
    panel.innerHTML = "";

    const cab = document.createElement("div");
    cab.className = "cab";
    const quien = document.createElement("strong");
    quien.textContent = `${artista.nombre} @${artista.handle}`;
    const meta = document.createElement("span");
    const accion = img.accion === "bookmark" ? "Guardado" : "Me gusta";
    meta.textContent = `${accion} · ${new Date(img.fecha).toLocaleDateString()}`;
    cab.append(quien, meta);

    const texto = document.createElement("div");
    texto.className = img.texto ? "texto" : "texto sin";
    texto.textContent = img.texto || "(Sin texto guardado)";

    const imagen = document.createElement("img");
    imagen.src = miniatura(img.url, "medium");
    imagen.alt = "Imagen de la publicación";

    panel.append(
        cab,
        texto,
        imagen,
        btn("Abrir publicación", () => chrome.tabs.create({ url: img.tweetUrl }))
    );
}

async function leer() {
    const { [KEY]: artistas = {} } = await chrome.storage.local.get(KEY);
    return artistas;
}

async function escribir(artistas) {
    await chrome.storage.local.set({ [KEY]: artistas});
    render();
}

async function render() {
    const artistas = await leer();
    const filtro = buscador.value.trim().toLocaleLowerCase();
    cont.innerHTML = "";
    
    const comparar = ORDENES[selOrden.value] || ORDENES.reciente;
    const ids = Object.keys(artistas)
    .filter((id) => id.includes(filtro) || artistas[id].nombre.toLowerCase().includes(filtro))
    .sort((a, b) => comparar(artistas[a], artistas[b]));

    if (!ids.length) {
        cont.innerHTML = '<p class="vacio">Aún no hay artistas guardados.</p>';
        return;
    }

    ids.forEach((id) => {
        const artista = artistas[id];

        const det = document.createElement("details");
        det.open = abiertos.has(id);
        det.ontoggle = () => (det.open ? abiertos.add(id) : abiertos.delete(id));

        const sum = document.createElement("summary");
        sum.textContent = `${artista.nombre} (@${artista.handle}) · ${artista.imagenes.length}`;

        const barra = document.createElement("div");
        barra.className = "barra";
        barra.append(
            btn("Ver perfil", () => chrome.tabs.create({ url: `https://x.com/${artista.handle}` })),
            btn("Borrar artista", async () => {
                delete artistas[id];
                await escribir(artistas);
            })
        );

        const vista = document.createElement("div");
        vista.className = "vista";

        const grid = document.createElement("div");
        grid.className = "grid";

        artista.imagenes.forEach((img) => {
            const celda = document.createElement("div");
            celda.className = "celda";

            //Vista previa: clic abre la imagen en una pestaña nueva
            const enlace = document.createElement("a");
            enlace.href = img.url;
            enlace.target = "_blank";
            enlace.onmouseenter = () => pintarVista(vista, artista, img); //al pasar el cursor
            const imagen = document.createElement("img");
            imagen.src = miniatura(img.url);
            imagen.loading = "lazy";
            imagen.alt = "Vista previa";
            enlace.append(imagen);

            const acciones = document.createElement("div");
            acciones.className = "acciones";
            acciones.append(
                btn("Tweet", () => chrome.tabs.create({ url:img.tweetUrl }), "Abrir el tweet original"),
                btn(
                    "Ventana",
                    () => chrome.windows.create({ url: img.url, type: "popup", width: 900, height: 700}), "Abrir en ventana aparte"
                ),
                btn("Copiar", () => navigator.clipboard.writeText(img.url)),
                btn("X", async () => {
                    artista.imagenes = artista.imagenes.filter((i) => i.id !== img.id);
                    if (!artista.imagenes.length) delete artistas[id];
                    await escribir(artistas);
                })
            );

            celda.append(enlace, acciones);
            grid.append(celda);
        });

        pintarVista(vista, artista, artista.imagenes[0]); //Por defecto: la más reciente.
        det.append(sum, barra, vista, grid);
        cont.append(det);
    });
}

buscador.oninput = render;
document.getElementById("limpiar").onclick = () => {
    if (confirm("¿Borrar todos los artistas e imágenes guardados?")) escribir({});
};

chrome.storage.local.get("orden").then(({ orden = "reciente "}) => {
    selOrden.value = orden;
    render();
});

selOrden.onchange = () => {
    chrome.storage.local.set({ orden:selOrden.value });
    render();
};

const chkDescargar = document.getElementById("descargar");
chrome.storage.local.get("config").then(({ config = { descargar: true } }) => {
    chkDescargar.checked = config.descargar;
});
chkDescargar.onchange = () => chrome.storage.local.set({ config: { descargar: chkDescargar.checked } });