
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

        const resultado = this.analizar();

        const panel = document.createElement("div");

        panel.style.cssText =
            "background:#f0f7ff;" +
            "padding:22px;margin-top:20px;" +
            "border:1px solid #bfd7ed;" +
            "border-radius:12px;";

        const titulo =
            document.createElement("h2");

        titulo.textContent =
            "Reconocimiento arquitectonico";

        panel.appendChild(titulo);

        const descripcion =
            document.createElement("p");

        descripcion.textContent =
            "Elementos detectados a partir " +
            "de los titulos del plano DXF.";

        panel.appendChild(descripcion);

        const grupos = [

            ["Plantas arquitectonicas",
             resultado.plantas],

            ["Azoteas",
             resultado.azoteas],

            ["Elevaciones",
             resultado.elevaciones],

            ["Cortes arquitectonicos",
             resultado.cortes],

            ["Cuadros de vanos",
             resultado.cuadros]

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
