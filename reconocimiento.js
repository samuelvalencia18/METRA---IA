
/* ==========================================
   METRA-IA
   MODULO 04: RECONOCIMIENTO ARQUITECTONICO
   Version 1.0
========================================== */

class ReconocimientoArquitectonico {

    constructor(lector) {

        this.lector = lector;
        this.resultados = [];
    }

    normalizar(texto) {

        return texto
            .replace(/\\P/g, " ")
            .replace(/\\[A-Za-z][^;]*;/g, "")
            .replace(/[{}]/g, "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();
    }

    extraerTextos() {

        const textos = [];

        for (const e of this.lector.entidades) {

            if (
                e.tipo !== "TEXT" &&
                e.tipo !== "MTEXT"
            ) continue;

            const contenido = e.datos
                .filter(d =>
                    d.codigo === 1 ||
                    d.codigo === 3
                )
                .map(d => d.valor)
                .join("");

            const texto =
                this.normalizar(contenido);

            if (!texto) continue;

            textos.push({

                texto,

                x: this.lector.numero(e, 10),

                y: this.lector.numero(e, 20),

                altura:
                    this.lector.numero(e, 40),

                capa: e.capa

            });
        }

        return textos;
    }

    clasificar(texto) {

        if (
            /^(PRIMER|PRIMERO|1ER|1RO|1)\s+(PISO|NIVEL)$/.test(texto) ||
            /^(PRIMERA PLANTA|PLANTA BAJA|PLANTA 1)$/.test(texto)
        ) {

            return {
                tipo: "PLANTA",
                nombre: "Primer piso",
                nivel: 1
            };
        }

        if (
            /^(SEGUNDO|2DO|2)\s+(PISO|NIVEL)$/.test(texto) ||
            /^(SEGUNDA PLANTA|PLANTA 2)$/.test(texto)
        ) {

            return {
                tipo: "PLANTA",
                nombre: "Segundo piso",
                nivel: 2
            };
        }

        if (/^(TERCER|TERCERO|3ER|3)\s+PISO$/.test(texto)) {

            return {
                tipo: "PLANTA",
                nombre: "Tercer piso",
                nivel: 3
            };
        }

        if (
            /^(AZOTEA|PLANTA DE AZOTEA|PLANTA DE TECHOS|COBERTURA)$/.test(texto)
        ) {

            return {
                tipo: "AZOTEA",
                nombre: "Azotea",
                nivel: null
            };
        }

        if (/^(ELEVACION|FACHADA)\b/.test(texto)) {

            return {
                tipo: "ELEVACION",
                nombre: texto,
                nivel: null
            };
        }

        if (/^(CORTE|SECCION)\s+[A-Z0-9]/.test(texto)) {

            return {
                tipo: "CORTE",
                nombre: texto,
                nivel: null
            };
        }

        if (/CUADRO\s+DE\s+VANOS/.test(texto)) {

            let nombre = "Cuadro general de vanos";

            if (/VENTANAS BAJAS/.test(texto)) {
                nombre = "Ventanas bajas";
            } else if (/VENTANAS ALTAS/.test(texto)) {
                nombre = "Ventanas altas";
            } else if (/MAMPARA/.test(texto)) {
                nombre = "Mamparas";
            } else if (/PUERTA/.test(texto)) {
                nombre = "Puertas";
            } else if (/VENTANA/.test(texto)) {
                nombre = "Ventanas";
            }

            return {
                tipo: "CUADRO DE VANOS",
                nombre,
                nivel: null
            };
        }

        return null;
    }

   
    esTituloDeBase(t) {

        const h = t.altura;

        if (!Number.isFinite(h) || h <= 0) {
            return false;
        }

        for (const e of this.lector.entidades) {

            if (e.tipo !== "LINE") continue;

            const x1 = this.lector.numero(e, 10);
            const y1 = this.lector.numero(e, 20);

            const x2 = this.lector.numero(e, 11);
            const y2 = this.lector.numero(e, 21);

            // Verificar que sea una linea horizontal.

            if (Math.abs(y2 - y1) > h * 0.20) {
                continue;
            }

            const largo = Math.abs(x2 - x1);

            // Verificar longitud del subrayado.

            if (largo < h * 3) continue;

            const yLinea = (y1 + y2) / 2;
            const distancia = t.y - yLinea;

            // La linea debe estar debajo del titulo.

            if (
                distancia < h * 0.5 ||
                distancia > h * 2.5
            ) continue;

            const izquierda = Math.min(x1, x2);
            const derecha = Math.max(x1, x2);

            // Comprobar posicion horizontal.

            if (
                t.x < izquierda - h ||
                t.x > derecha + h
            ) continue;

            return true;
        }

        return false;
    }

    analizar() {

        const textos = this.extraerTextos();

        this.resultados = [];

        for (const t of textos) {

            const clasificacion =
                this.clasificar(t.texto);

            if (!clasificacion) continue;
           
            if (
                clasificacion.tipo !== "CUADRO DE VANOS" &&
                !this.esTituloDeBase(t)
               ) continue;


            this.resultados.push({

                ...clasificacion,

                tituloOriginal: t.texto,

                x: t.x,
                y: t.y,

                alturaTexto: t.altura,

                estado: "Por verificar"

            });
        }

        const grupos = {

            plantas: [],
            azoteas: [],
            elevaciones: [],
            cortes: [],
            cuadros: []

        };

        for (const r of this.resultados) {

            switch (r.tipo) {

                case "PLANTA":
                    grupos.plantas.push(r);
                    break;

                case "AZOTEA":
                    grupos.azoteas.push(r);
                    break;

                case "ELEVACION":
                    grupos.elevaciones.push(r);
                    break;

                case "CORTE":
                    grupos.cortes.push(r);
                    break;

                case "CUADRO DE VANOS":
                    grupos.cuadros.push(r);
                    break;
            }
        }

        grupos.plantas.sort(
            (a,b) => a.nivel - b.nivel
        );

        return {

            ...grupos,

            totalTextos: textos.length,

            totalDetectados:
                this.resultados.length,

            advertencias: [

                "Reconocimiento preliminar por titulos.",

                "Verificar titulos repetidos.",

                "Aun no se delimitan las plantas.",

                "Los cuadros de vanos aun no se interpretan.",

                "No se han calculado metrados."

            ]
        };
    }

    mostrar(contenedor) {

 
mostrar(contenedor) {

    const resultado = this.analizar();
    const entidades = this.lector.entidades;

    const panel = document.createElement("div");

    panel.style.cssText =
        "background:#f0f7ff;padding:12px;" +
        "border:1px solid #bfd7ed;" +
        "border-radius:10px;font-size:12px;";

    const titulo = document.createElement("h2");

    titulo.textContent =
        "Reconocimiento y validación";

    titulo.style.cssText =
        "font-size:16px;margin:0 0 10px;";

    panel.appendChild(titulo);

    // SIMBOLOS DE VALIDACION

    const simbolos = {

        cumple: `
        <svg viewBox="0 0 32 32" width="22" height="22">
            <path d="M27 14 A12 12 0 1 1 21 5"
                stroke="#75b900" stroke-width="3"
                fill="none" stroke-linecap="round"/>
            <path d="M10 15 L15 21 L28 7"
                stroke="#75b900" stroke-width="4"
                fill="none" stroke-linecap="round"
                stroke-linejoin="round"/>
        </svg>`,

        pendiente: `
        <svg viewBox="0 0 24 24" width="22" height="22">
            <path d="M12 3 L22 21 H2 Z"
                fill="none" stroke="#d97706"
                stroke-width="2"/>
            <path d="M12 9 V14 M12 17 V18"
                stroke="#d97706" stroke-width="2"
                stroke-linecap="round"/>
        </svg>`,

        falta: `
        <svg viewBox="0 0 24 24" width="22" height="22">
            <circle cx="12" cy="12" r="9"
                fill="none" stroke="#dc2626"
                stroke-width="2"/>
            <path d="M8 8 L16 16 M16 8 L8 16"
                stroke="#dc2626" stroke-width="2"
                stroke-linecap="round"/>
        </svg>`
    };

    const registros = [];

    // CREAR GRUPOS

    const grupo = (nombre) => {

        const h = document.createElement("h3");

        h.textContent = nombre;

        h.style.cssText =
            "font-size:13px;margin:12px 0 5px;";

        panel.appendChild(h);
    };

    // CREAR FILAS DE VALIDACION

    const fila = (nombre, estado, detalle) => {

        const caja = document.createElement("div");

        caja.style.cssText =
            "background:white;padding:7px 9px;" +
            "margin:4px 0;border-radius:6px;" +
            "display:flex;align-items:center;" +
            "justify-content:space-between;gap:8px;";

        const texto = document.createElement("span");

        texto.textContent = nombre;

        const icono = document.createElement("span");

        icono.style.cssText =
            "display:flex;flex-shrink:0;";

        icono.innerHTML = simbolos[estado];

        icono.title = detalle;

        icono.setAttribute("role", "img");

        icono.setAttribute(
            "aria-label", detalle
        );

        caja.title = detalle;

        caja.appendChild(texto);
        caja.appendChild(icono);

        panel.appendChild(caja);

        registros.push({
            nombre,
            estado,
            detalle
        });

        return icono;
    };

    // PLANTAS ARQUITECTONICAS

    grupo(
        "Plantas arquitectónicas (" +
        resultado.plantas.length + ")"
    );

    if (resultado.plantas.length) {

        for (const p of resultado.plantas) {

            fila(
                p.nombre,
                "cumple",
                "Título de planta localizado"
            );
        }

    } else {

        fila(
            "Plantas no identificadas",
            "falta",
            "Se requiere una planta arquitectónica"
        );
    }

    // AZOTEAS

    grupo("Azoteas (" + resultado.azoteas.length + ")");

    if (resultado.azoteas.length) {

        for (const a of resultado.azoteas) {

            fila(
                a.nombre,
                "cumple",
                "Título de azotea localizado"
            );
        }

    } else {

        fila(
            "No identificada",
            "pendiente",
            "Verificar si corresponde al proyecto"
        );
    }

    // CORTES Y ELEVACIONES

    grupo("Cortes y elevaciones");

    for (const e of resultado.elevaciones) {

        fila(
            e.nombre,
            "cumple",
            "Título de elevación localizado"
        );
    }

    for (const c of resultado.cortes) {

        fila(
            c.nombre,
            "cumple",
            "Título de corte localizado"
        );
    }

    if (!resultado.cortes.length) {

        fila(
            "Cortes arquitectónicos",
            "pendiente",
            "Verificar alturas mediante otra fuente"
        );
    }

    if (!resultado.elevaciones.length) {

        fila(
            "Elevaciones",
            "pendiente",
            "Verificar si son necesarias"
        );
    }

    // CUADROS DE VANOS

    const cuadros = resultado.cuadros.filter(
        c => c.nombre !== "Cuadro general de vanos"
    );

    grupo("Cuadros de vanos (" + cuadros.length + ")");

    if (cuadros.length) {

        for (const c of cuadros) {

            fila(
                c.nombre,
                "cumple",
                "Título del cuadro localizado"
            );
        }

    } else {

        fila(
            "Cuadros de puertas y ventanas",
            "pendiente",
            "Dimensiones de vanos por verificar"
        );
    }

    // INFORMACION TECNICA

    grupo("Información técnica");

    const cotas = entidades.filter(
        e => e.tipo === "DIMENSION"
    );

    let horizontales = 0;
    let verticales = 0;

    for (const c of cotas) {

        const tipo =
            this.lector.numero(c, 70) & 7;

        // Solo cotas lineales y alineadas.

        if (tipo !== 0 && tipo !== 1) continue;

        const dx =
            this.lector.numero(c, 14) -
            this.lector.numero(c, 13);

        const dy =
            this.lector.numero(c, 24) -
            this.lector.numero(c, 23);

        const longitud = Math.hypot(dx, dy);

        if (longitud <= 0) continue;

        const angulo = tipo === 0
            ? this.lector.numero(c, 50) *
                Math.PI / 180
            : Math.atan2(dy, dx);

        if (Math.abs(Math.sin(angulo)) < 0.1) {
            horizontales++;
        }

        if (Math.abs(Math.cos(angulo)) < 0.1) {
            verticales++;
        }
    }

    fila(
        "Cotas horizontales",
        horizontales ? "cumple" : "pendiente",
        horizontales + " cotas horizontales localizadas"
    );

    fila(
        "Cotas verticales",
        verticales ? "cumple" : "pendiente",
        verticales + " cotas verticales localizadas"
    );

    // CONFIRMACION DE UNIDADES

    const unidadIcono = fila(
        "Unidades del dibujo",
        "pendiente",
        "Confirma la unidad geométrica real"
    );

    const unidad = document.createElement("select");

    unidad.style.cssText =
        "width:100%;padding:8px;" +
        "border:1px solid #bfd7ed;" +
        "border-radius:6px;background:white;";

    unidad.setAttribute(
        "aria-label", "Unidad del dibujo"
    );

    unidad.innerHTML = `
        <option value="">Confirmar unidades</option>
        <option value="m">Metros (m)</option>
        <option value="cm">Centímetros (cm)</option>
        <option value="mm">Milímetros (mm)</option>
    `;

    panel.appendChild(unidad);

    // ALTURAS DE MUROS

    fila(
        "Alturas de muros",
        "pendiente",
        "Extraer y verificar alturas de cada nivel"
    );

    // CUADRO DE ACABADOS

    const textos = this.extraerTextos();

    const acabados = textos.some(
        t => /CUADRO\s+DE\s+ACABADOS/.test(t.texto)
    );

    fila(
        "Cuadro de acabados",
        acabados ? "cumple" : "pendiente",
        acabados
            ? "Título del cuadro localizado"
            : "Materiales y acabados por confirmar"
    );

    // LEYENDA

    const leyenda = document.createElement("div");

    leyenda.style.cssText =
        "display:flex;flex-wrap:wrap;gap:9px;" +
        "margin:12px 0;font-size:10px;";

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

    // ESTADO GENERAL

    const estadoGeneral = document.createElement("div");

    estadoGeneral.style.cssText =
        "background:#fff7df;color:#805b10;" +
        "padding:10px;border-radius:7px;" +
        "font-size:12px;margin-top:8px;";

    panel.appendChild(estadoGeneral);

    const boton = document.createElement("button");

    boton.textContent = "Generar metrados";
    boton.disabled = true;

    boton.style.cssText =
        "width:100%;margin-top:10px;" +
        "opacity:0.5;cursor:not-allowed;";

    panel.appendChild(boton);

    // ACTUALIZACION DINAMICA

    const actualizar = () => {

        unidadIcono.innerHTML = unidad.value
            ? simbolos.cumple
            : simbolos.pendiente;

        unidadIcono.setAttribute(
            "aria-label",
            unidad.value
                ? "Unidad confirmada por el usuario"
                : "Unidad pendiente de confirmación"
        );

        unidadIcono.title = unidad.value
            ? "Unidad confirmada por el usuario"
            : "Unidad pendiente de confirmación";

        this.lector.unidadConfirmada =
            unidad.value || null;

        if (!resultado.plantas.length) {

            estadoGeneral.textContent =
                "No se identificaron plantas. " +
                "Revisar el archivo arquitectónico.";

        } else if (!unidad.value) {

            estadoGeneral.textContent =
                "Proyecto reconocido. " +
                "Confirma las unidades del dibujo.";

        } else {

            estadoGeneral.textContent =
                "Unidades confirmadas. " +
                "Pendiente verificar geometría, " +
                "alturas y dimensiones de vanos.";
        }
    };

    unidad.addEventListener("change", actualizar);

    actualizar();

    contenedor.appendChild(panel);

    return resultado;
}
];

        for (const [nombre, elementos] of grupos) {

            const encabezado =
                document.createElement("h3");

            encabezado.textContent =
                nombre + " (" + elementos.length + ")";

            panel.appendChild(encabezado);

            if (!elementos.length) {

                const aviso =
                    document.createElement("p");

                aviso.textContent =
                    "No se encontraron titulos compatibles.";

                panel.appendChild(aviso);

                continue;
            }

            for (const elemento of elementos) {

                const fila =
                    document.createElement("div");

                fila.style.cssText =
                    "background:white;padding:12px;" +
                    "margin:7px 0;border-radius:7px;" +
                    "border-left:4px solid #1769bd;";

                fila.textContent =
                    elemento.nombre +
                    " | Titulo detectado";

                panel.appendChild(fila);
            }
        }

        const aviso = document.createElement("p");

        aviso.style.cssText =
            "background:#fff7df;padding:12px;" +
            "border-radius:7px;color:#805b10;";

        aviso.textContent =
            "Deteccion preliminar. " +
            "Se requiere validar la geometria " +
            "antes de generar metrados.";

        panel.appendChild(aviso);

        contenedor.appendChild(panel);

        return resultado;
    }
}

window.ReconocimientoArquitectonico =
    ReconocimientoArquitectonico;

console.log(
    "METRA-IA: Reconocimiento arquitectonico disponible."
);
