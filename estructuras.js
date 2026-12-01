
/* =============================================
   METRA-IA
   MODULO 05: RECONOCIMIENTO ESTRUCTURAL
   Version 1.0
============================================= */

class ReconocimientoEstructural {

    constructor(lector) {
        this.lector = lector;
        this.resultados = [];
    }

    /* NORMALIZACION DE TEXTOS */

    normalizar(texto) {

        return String(texto || "")
            .replace(/\\P/g, " ")
            .replace(/\\~/g, " ")
            .replace(/\\[A-Za-z][^;]*;/g, "")
            .replace(/%%[uUoO]/g, "")
            .replace(/%%[cC]/g, "Ø")
            .replace(/[{}]/g, "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();

    }

    /* EXTRAER TEXTOS DEL PLANO */

    extraerTextos() {

        const textos = [];

        for (const e of this.lector.entidades) {

            if (
                !["TEXT", "MTEXT", "ATTRIB"]
                    .includes(e.tipo)
            ) continue;

            const original = e.datos
                .filter(d =>
                    d.codigo === 1 ||
                    d.codigo === 3
                )
                .map(d => d.valor)
                .join("");

            const texto = this.normalizar(original);

            if (!texto) continue;

            textos.push({

                texto,
                original,

                x: this.lector.numero(e, 10),

                y: this.lector.numero(e, 20),

                altura: Math.abs(
                    this.lector.numero(e, 40)
                ),

                capa: e.capa

            });
        }

        return textos;
    }

    /* CLASIFICACION ESTRUCTURAL */

    clasificar(texto) {

        if (
            /^PLANTA\s+DE\s+CIMENTACION/.test(texto) ||
            /^PLANO\s+DE\s+CIMENTACION/.test(texto)
        ) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Planta de cimentación"
            };
        }

        if (/^CUADRO\s+DE\s+ZAPATAS/.test(texto)) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Cuadro de zapatas"
            };
        }

        if (
            /^DETALLES?\s+DE\s+ZAPATAS?/.test(texto)
        ) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Detalles de zapatas"
            };
        }

        if (
            /^DETALLES?\s+DE\s+CIMIENTOS/.test(texto)
        ) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Detalles de cimientos corridos"
            };
        }

        if (
            /^(PLANTA|PLANO|CUADRO|DETALLES?)\s+DE\s+SOBRECIMIENTOS/.test(texto)
        ) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Sobrecimientos"
            };
        }

        if (
            /^(PLANTA|PLANO|DETALLES?|CUADRO)\s+DE\s+.*VIGAS?\s+DE\s+CIMENTACION/.test(texto)
        ) {
            return {
                grupo: "CIMENTACIONES",
                nombre: "Vigas de cimentación"
            };
        }

        if (
            /^(PLANTA|PLANO)\s+DE\s+COLUMNAS/.test(texto)
        ) {
            return {
                grupo: "COLUMNAS",
                nombre: "Planta de columnas"
            };
        }

        if (/^CUADRO\s+DE\s+COLUMNAS/.test(texto)) {
            return {
                grupo: "COLUMNAS",
                nombre: "Cuadro de columnas"
            };
        }

        if (
            /^DETALLES?\s+DE\s+COLUMNAS/.test(texto)
        ) {
            return {
                grupo: "COLUMNAS",
                nombre: "Detalles de columnas"
            };
        }

        if (
            /^(PLANTA|PLANO)\s+DE\s+VIGAS/.test(texto)
        ) {
            return {
                grupo: "VIGAS",
                nombre: "Planta de vigas"
            };
        }

        if (/^CUADRO\s+DE\s+VIGAS/.test(texto)) {
            return {
                grupo: "VIGAS",
                nombre: "Cuadro de vigas"
            };
        }

        if (
            /^DETALLES?\s+DE\s+VIGAS/.test(texto)
        ) {
            return {
                grupo: "VIGAS",
                nombre: "Detalles de vigas"
            };
        }

        if (
            /^LOSAS?\s+ALIGERADAS?/.test(texto) ||
            /^PLANTA\s+DE\s+LOSAS?\s+ALIGERADAS?/.test(texto)
        ) {
            return {
                grupo: "LOSAS",
                nombre: "Losa aligerada"
            };
        }

        if (
            /^LOSAS?\s+MACIZAS?/.test(texto) ||
            /^PLANTA\s+DE\s+LOSAS?\s+MACIZAS?/.test(texto)
        ) {
            return {
                grupo: "LOSAS",
                nombre: "Losa maciza"
            };
        }

        if (
            /^PLANTA\s+DE\s+ESCALERAS?/.test(texto)
        ) {
            return {
                grupo: "ESCALERAS",
                nombre: "Planta de escalera"
            };
        }

        if (
            /^DETALLES?\s+DE\s+ESCALERAS?/.test(texto)
        ) {
            return {
                grupo: "ESCALERAS",
                nombre: "Detalle de escalera"
            };
        }

        if (
            /^ESPECIFICACIONES\s+TECNICAS/.test(texto) ||
            /^ESPECIFICACIONES\s+ESTRUCTUR/.test(texto)
        ) {
            return {
                grupo: "ESPECIFICACIONES",
                nombre: "Especificaciones técnicas"
            };
        }

        return null;
    }

    /* ANALISIS DEL PROYECTO */

    analizar() {

        const textos = this.extraerTextos();

        this.resultados = [];

        for (const t of textos) {

            const clasificacion =
                this.clasificar(t.texto);

            if (!clasificacion) continue;

            const repetido = this.resultados.some(r =>

                r.nombre === clasificacion.nombre &&

                Math.hypot(
                    r.x - t.x,
                    r.y - t.y
                ) < Math.max(t.altura, 0.000001)

            );

            if (repetido) continue;

            this.resultados.push({

                ...clasificacion,

                tituloOriginal: t.original,

                x: t.x,

                y: t.y,

                estado: "Localizado"

            });
        }

        /* RECONOCER NOMENCLATURAS */

        const detectarCodigos = expresion => {

            const codigos = new Set();

            for (const t of textos) {

                const coincidencias =
                    t.texto.match(expresion) || [];

                for (const codigo of coincidencias) {

                    codigos.add(
                        codigo.replace(/\s+/g, "")
                    );

                }
            }

            return Array.from(codigos).sort();
        };

        const columnas = detectarCodigos(
            /\bC\s*-\s*\d+[A-Z]?\b/g
        );

        const zapatas = detectarCodigos(
            /\bZ\s*-\s*\d+[A-Z]?\b/g
        );

        const vigas = detectarCodigos(
            /\b(?:V|VP|VS|VC)\s*-\s*\d+[A-Z]?\b/g
        );

        const cotas = this.lector.entidades.filter(
            e => e.tipo === "DIMENSION"
        );

        const acero = textos.some(t =>
            /ESTRIBOS?|REFUERZO|ACERO|Ø|DOBLEZ/.test(t.texto)
        );

        const concreto = textos.some(t =>
            /CONCRETO|HORMIGON|F\s*['’´]?\s*C\s*=/.test(t.texto)
        );

        const recubrimiento = textos.some(t =>
            /RECUBRIMIENTO/.test(t.texto)
        );

        return {

            elementos: this.resultados,

            columnas,

            zapatas,

            vigas,

            cantidadCotas: cotas.length,

            acero,

            concreto,

            recubrimiento,

            totalTextos: textos.length

        };
    }

    /* DETECTAR SI EXISTE INFORMACION ESTRUCTURAL */

    esPlanoEstructural() {

        const resultado = this.analizar();

        return resultado.elementos.some(e =>
            e.grupo !== "ESPECIFICACIONES"
        );
    }

    /* SIMBOLOS DE VALIDACION */

    obtenerSimbolo(estado) {

        const simbolos = {

            cumple: `
                <svg viewBox="0 0 32 32"
                     width="22" height="22">

                    <path
                        d="M27 14 A12 12 0 1 1 21 5"
                        stroke="#75b900"
                        stroke-width="3"
                        fill="none"
                        stroke-linecap="round"/>

                    <path
                        d="M10 15 L15 21 L28 7"
                        stroke="#75b900"
                        stroke-width="4"
                        fill="none"
                        stroke-linecap="round"
                        stroke-linejoin="round"/>

                </svg>`,

            pendiente: `
                <svg viewBox="0 0 24 24"
                     width="22" height="22">

                    <path d="M12 3 L22 21 H2 Z"
                        stroke="#d97706"
                        stroke-width="2"
                        fill="none"
                        stroke-linejoin="round"/>

                    <path d="M12 9 V14 M12 17 V18"
                        stroke="#d97706"
                        stroke-width="2"
                        stroke-linecap="round"/>

                </svg>`,

            falta: `
                <svg viewBox="0 0 24 24"
                     width="22" height="22">

                    <circle cx="12" cy="12" r="9"
                        fill="none"
                        stroke="#dc2626"
                        stroke-width="2"/>

                    <path d="M8 8 L16 16 M16 8 L8 16"
                        stroke="#dc2626"
                        stroke-width="2"
                        stroke-linecap="round"/>

                </svg>`

        };

        return simbolos[estado] || simbolos.pendiente;
    }

    /* PANEL DE RECONOCIMIENTO Y VALIDACION */

    mostrar(contenedor) {

        const resultado = this.analizar();

        const anterior = contenedor.querySelector(
            "#validacionEstructural"
        );

        if (anterior) anterior.remove();

        const panel = document.createElement("div");

        panel.id = "validacionEstructural";

        panel.style.cssText =

            "background:#f0f7ff;" +
            "border:1px solid #bfd7ed;" +
            "border-radius:10px;" +
            "padding:12px;" +
            "margin-bottom:10px;" +
            "font-size:12px;";

        const titulo = document.createElement("h2");

        titulo.textContent =
            "Reconocimiento y validación";

        titulo.style.cssText =
            "font-size:16px;margin:0 0 10px;";

        panel.appendChild(titulo);

        const especialidad =
            document.createElement("div");

        especialidad.textContent = "ESTRUCTURAS";

        especialidad.style.cssText =

            "background:#12375d;" +
            "color:white;" +
            "padding:8px;" +
            "font-weight:bold;" +
            "border-radius:6px;";

        panel.appendChild(especialidad);

        /* ENCABEZADOS */

        const grupo = nombre => {

            const h = document.createElement("h3");

            h.textContent = nombre;

            h.style.cssText =
                "font-size:13px;margin:10px 0 5px;";

            panel.appendChild(h);
        };

        /* FILAS DE VALIDACION */

        const fila = (nombre, estado, detalle) => {

            const caja = document.createElement("div");

            caja.style.cssText =

                "background:white;" +
                "padding:6px 9px;" +
                "margin:4px 0;" +
                "border-radius:6px;" +
                "display:flex;" +
                "align-items:center;" +
                "justify-content:space-between;" +
                "gap:8px;";

            const texto = document.createElement("span");

            texto.textContent = nombre;

            const icono = document.createElement("span");

            icono.innerHTML =
                this.obtenerSimbolo(estado);

            icono.style.cssText =
                "display:flex;flex-shrink:0;";

            icono.setAttribute("role", "img");

            icono.setAttribute(
                "aria-label", detalle
            );

            caja.title = detalle;

            caja.appendChild(texto);
            caja.appendChild(icono);

            panel.appendChild(caja);

            return icono;
        };

        /* VALIDACION DE ELEMENTOS */

        const comprobar = nombre => {

            const encontrados =
                resultado.elementos.filter(
                    e => e.nombre === nombre
                );

            const cantidad = encontrados.length;

            fila(

                nombre + (
                    cantidad > 1
                        ? " (" + cantidad + ")"
                        : ""
                ),

                cantidad === 1
                    ? "cumple"
                    : "pendiente",

                cantidad > 1

                    ? "Verificar dibujos repetidos"

                    : cantidad === 1

                        ? "Título localizado"

                        : "Información por verificar"

            );
        };

        /* CIMENTACIONES */

        grupo("Cimentaciones");

        comprobar("Planta de cimentación");
        comprobar("Cuadro de zapatas");
        comprobar("Detalles de zapatas");
        comprobar("Detalles de cimientos corridos");
        comprobar("Sobrecimientos");
        comprobar("Vigas de cimentación");

        /* COLUMNAS */

        grupo("Columnas");

        comprobar("Planta de columnas");
        comprobar("Cuadro de columnas");
        comprobar("Detalles de columnas");

        if (resultado.columnas.length) {

            fila(

                "Tipos: " + resultado.columnas.join(", "),

                "pendiente",

                "Nomenclaturas localizadas. " +
                "No representan cantidades físicas."

            );
        }

        /* VIGAS */

        grupo("Vigas");

        comprobar("Planta de vigas");
        comprobar("Cuadro de vigas");
        comprobar("Detalles de vigas");

        /* LOSAS */

        grupo("Losas");

        comprobar("Losa aligerada");
        comprobar("Losa maciza");

        /* ESCALERAS */

        grupo("Escaleras");

        comprobar("Planta de escalera");
        comprobar("Detalle de escalera");

        /* INFORMACION TECNICA */

        grupo("Información técnica");

        comprobar("Especificaciones técnicas");

        fila(

            "Cotas y dimensiones",

            resultado.cantidadCotas
                ? "cumple"
                : "pendiente",

            resultado.cantidadCotas +
                " entidades de acotación localizadas"

        );

        fila(

            "Detalles de acero",

            "pendiente",

            resultado.acero

                ? "Anotaciones de acero localizadas. " +
                  "Verificar diámetros y distribución."

                : "Información de acero por localizar"

        );

        fila(

            "Resistencia del concreto",

            "pendiente",

            resultado.concreto

                ? "Referencias al concreto localizadas. " +
                  "Verificar resistencia y unidades."

                : "Especificaciones por localizar"

        );

        fila(

            "Recubrimientos",

            "pendiente",

            resultado.recubrimiento

                ? "Referencia a recubrimientos localizada"

                : "Recubrimientos por verificar"

        );

        /* CONFIRMAR UNIDADES */

        const unidadIcono = fila(

            "Unidades del dibujo",

            "pendiente",

            "Confirmar escala geométrica real"

        );

        const unidad = document.createElement("select");

        unidad.style.cssText =

            "width:100%;" +
            "padding:8px;" +
            "font-size:12px;" +
            "border:1px solid #bfd7ed;" +
            "border-radius:6px;" +
            "background:white;";

        unidad.setAttribute(
            "aria-label",
            "Unidades del plano estructural"
        );

        unidad.innerHTML = `

            <option value="">
                Confirmar unidades
            </option>

            <option value="m">
                Metros (m)
            </option>

            <option value="cm">
                Centímetros (cm)
            </option>

            <option value="mm">
                Milímetros (mm)
            </option>

        `;

        unidad.value =
            this.lector.unidadConfirmada || "";

        panel.appendChild(unidad);

        /* LEYENDA */

        const leyenda = document.createElement("div");

        leyenda.style.cssText =

            "display:flex;" +
            "flex-wrap:wrap;" +
            "gap:8px;" +
            "font-size:10px;" +
            "margin:12px 0;";

        leyenda.innerHTML = `

            <span style="color:#659b00">
                ✓ Localizado
            </span>

            <span style="color:#d97706">
                △ Por verificar
            </span>

            <span style="color:#dc2626">
                × No localizado
            </span>

        `;

        panel.appendChild(leyenda);

        /* ESTADO GENERAL */

        const estado = document.createElement("div");

        estado.style.cssText =

            "background:#fff7df;" +
            "color:#805b10;" +
            "padding:10px;" +
            "border-radius:7px;" +
            "font-size:11px;";

        estado.setAttribute("aria-live", "polite");

        panel.appendChild(estado);

        /* BOTON DE METRADOS */

        const boton = document.createElement("button");

        boton.id = "generarMetradosEstructuras";

        boton.textContent =
            "Generar metrados estructurales";

        boton.disabled = true;

        boton.style.cssText =

            "width:100%;" +
            "margin-top:10px;" +
            "padding:10px;" +
            "background:#1769bd;" +
            "color:white;" +
            "border:none;" +
            "border-radius:6px;" +
            "opacity:0.5;" +
            "cursor:not-allowed;";

        panel.appendChild(boton);

        /* ACTUALIZACION DINAMICA */

        const actualizar = () => {

            const confirmado = Boolean(unidad.value);

            this.lector.unidadConfirmada =
                unidad.value || null;

            unidadIcono.innerHTML =
                this.obtenerSimbolo(

                    confirmado
                        ? "cumple"
                        : "pendiente"

                );

            const detalle = confirmado

                ? "Unidad confirmada por el usuario"

                : "Unidad pendiente de confirmación";

            unidadIcono.setAttribute(
                "aria-label", detalle
            );

            unidadIcono.parentElement.title = detalle;

            if (!resultado.elementos.length) {

                estado.textContent =

                    "No se identificaron títulos " +
                    "estructurales compatibles.";

            } else if (!confirmado) {

                estado.textContent =

                    "Información estructural localizada. " +
                    "Confirma las unidades del dibujo.";

            } else {

                estado.textContent =

                    "Unidades confirmadas. " +
                    "Pendiente validar dimensiones, " +
                    "cantidades y detalles de refuerzo.";

            }
        };

        unidad.addEventListener("change", actualizar);

        actualizar();

        contenedor.appendChild(panel);

        this.lector.reconocimientoEstructural =
            resultado;

        return resultado;
    }
}

window.ReconocimientoEstructural =
    ReconocimientoEstructural;

console.log(
    "METRA-IA: Reconocimiento estructural V1.0 activo."
);
