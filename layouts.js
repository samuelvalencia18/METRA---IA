
/* ==========================================
   METRA-IA
   MODULO DE PRESENTACIONES AUTOCAD
   Version 3.4
========================================== */

(function () {

    "use strict";

    function leer(texto) {

        const lineas = texto.split(/\r?\n/);

        const layouts = [];
        const entidades = [];

        let seccion = "";
        let entidad = null;

        const valor = (datos, codigo, defecto = "") =>
            datos.find(p => p.codigo === codigo)
                ?.valor ?? defecto;

        const numero = (datos, codigo, defecto = 0) =>
            Number(valor(datos, codigo, defecto));

        function guardar() {

            if (!entidad) return;

            const datos = entidad.datos;

            if (
                seccion === "OBJECTS" &&
                entidad.tipo === "LAYOUT"
            ) {

                const inicio = datos.findIndex(p =>
                    p.codigo === 100 &&
                    p.valor === "AcDbLayout"
                );

                if (inicio >= 0) {

                    const d = datos.slice(inicio);

                    const nombre = valor(d, 1);

                    if (
                        nombre &&
                        nombre.toLowerCase() !== "model"
                    ) {

                        layouts.push({

                            name: nombre,

                            order: numero(d, 71),

                            owner: valor(d, 330),

                            x: numero(d, 10),

                            y: numero(d, 20),

                            w: numero(d, 11) -
                               numero(d, 10),

                            h: numero(d, 21) -
                               numero(d, 20),

                            entities: [],

                            views: []

                        });

                    }
                }
            }

            if (
                seccion === "ENTITIES" ||
                (
                    seccion === "BLOCKS" &&
                    !["BLOCK", "ENDBLK"]
                        .includes(entidad.tipo)
                )
            ) {

                entidades.push(entidad);

            }

            entidad = null;

        }

        /* LEER ESTRUCTURA DEL DXF */

        for (
            let i = 0;
            i + 1 < lineas.length;
            i += 2
        ) {

            const codigo =
                Number(lineas[i].trim());

            const contenido =
                lineas[i + 1].trim();

            if (codigo === 0) {

                guardar();

                if (contenido === "SECTION") {

                    seccion =
                        lineas[i + 3]?.trim() || "";

                    i += 2;

                } else if (contenido === "ENDSEC") {

                    seccion = "";

                } else if (

                    ["OBJECTS", "ENTITIES", "BLOCKS"]
                        .includes(seccion)

                ) {

                    entidad = {

                        tipo: contenido,

                        datos: []

                    };

                }

            } else if (entidad) {

                entidad.datos.push({

                    codigo,

                    valor: contenido

                });

            }

        }

        guardar();

        /* ASOCIAR ENTIDADES A CADA LAYOUT */

        for (const e of entidades) {

            const d = e.datos;

            const nombre = valor(d, 410);

            const owner = valor(d, 330);

            const layout = layouts.find(l =>

                l.name === nombre ||

                (
                    l.owner &&
                    l.owner === owner
                )

            );

            if (!layout) continue;

            e.capa = valor(d, 8, "0");

            e.categoria = "SIN CLASIFICAR";

            if (e.tipo !== "VIEWPORT") {

                layout.entities.push(e);

                continue;

            }

            /* PROPIEDADES DE VENTANA GRAFICA */

            const v = {

                id: numero(d, 69),

                status: numero(d, 68),

                x: numero(d, 10),

                y: numero(d, 20),

                w: numero(d, 40),

                h: numero(d, 41),

                cx: numero(d, 12),

                cy: numero(d, 22),

                tx: numero(d, 17),

                ty: numero(d, 27),

                vh: numero(d, 45),

                twist: numero(d, 51),

                dx: numero(d, 16),

                dy: numero(d, 26),

                dz: numero(d, 36, 1),

                flags: numero(d, 90)

            };

            if (

                v.id <= 1 ||
                v.status === 0 ||
                v.status === -1 ||
                v.w <= 0 ||
                v.h <= 0 ||
                v.vh <= 0

            ) continue;

            /* IGNORAR VENTANAS FUERA DE LA HOJA */

            const dentro =

                v.x + v.w / 2 > layout.x &&

                v.x - v.w / 2 <
                    layout.x + layout.w &&

                v.y + v.h / 2 > layout.y &&

                v.y - v.h / 2 <
                    layout.y + layout.h;

            if (dentro) {

                layout.views.push(v);

            }

        }

        return layouts

            .filter(l =>

                l.w > 0 &&
                l.h > 0 &&
                (
                    l.views.length > 0 ||
                    l.entities.length > 0
                )

            )

            .sort((a, b) => a.order - b.order);

    }

    /* ==========================================
       EXTRAER GEOMETRIA DEL VISOR EXISTENTE
    ========================================== */

    function geometria(lector, entidades) {

        const temporal =
            Object.create(VisorDXF.prototype);

        temporal.colores = {};

        temporal.ajustar = function () {};
        temporal.dibujar = function () {};

        const copia = Object.create(lector);

        copia.entidades = entidades;

        temporal.cargar(copia);

        return {

            figuras: temporal.figuras || [],

            anotaciones:
                temporal.anotaciones || [],

            cotas:
                temporal.lineasCotas || []

        };

    }

    /* ==========================================
       VISOR DE PRESENTACIONES
    ========================================== */

    class VisorLayout extends VisorDXF {

        constructor(contenedor, lector, layout) {

            super(contenedor);

            this.layout = layout;
            this.canvas.style.setProperty("height", "100%", "important");
            this.canvas.style.flex = "1 1 0";
            this.canvas.style.minHeight = "0";
            this.redimensionar();

            this.modelo = geometria(

                lector,

                lector.entidades

            );

            this.papel = geometria(

                lector,

                layout.entities

            );

            this.ajustar();

        }

        ajustar() {

            if (!this.layout) return;

            const p = this.layout;

            const ancho =
                Math.max(1, this.canvas.width - 40);

            const alto =
                Math.max(1, this.canvas.height - 40);

            this.escala = Math.min(

                ancho / p.w,

                alto / p.h

            );

            this.offsetX =

                this.canvas.width / 2 -

                (p.x + p.w / 2) * this.escala;

            this.offsetY =

                this.canvas.height / 2 +

                (p.y + p.h / 2) * this.escala;

            this.dibujar();

        }

        dibujarGeometria(
            geometria,
            transformar,
            escala,
            rotacion = 0
        ) {

            const ctx = this.ctx;

            /* LINEAS Y POLILINEAS */

            ctx.strokeStyle = "#263449";

            ctx.lineWidth = 0.8;

            for (const figura of geometria.figuras) {

                ctx.beginPath();

                figura.puntos.forEach((p, i) => {

                    const punto =
                        transformar(p.x, p.y);

                    if (i === 0) {

                        ctx.moveTo(
                            punto[0],
                            punto[1]
                        );

                    } else {

                        ctx.lineTo(
                            punto[0],
                            punto[1]
                        );

                    }

                });

                ctx.stroke();

            }

            /* COTAS */

            ctx.strokeStyle = "#52765b";

            ctx.lineWidth = 0.7;

            for (const cota of geometria.cotas) {

                const a = transformar(
                    cota.x1,
                    cota.y1
                );

                const b = transformar(
                    cota.x2,
                    cota.y2
                );

                ctx.beginPath();

                ctx.moveTo(a[0], a[1]);

                ctx.lineTo(b[0], b[1]);

                ctx.stroke();

            }

            /* TEXTOS */

            for (
                const texto of geometria.anotaciones
            ) {

                const tamano =
                    texto.altura * escala;

                if (tamano < 2) continue;

                const punto = transformar(

                    texto.x,

                    texto.y

                );

                ctx.save();

                ctx.translate(punto[0], punto[1]);

                ctx.rotate(
                    -texto.angulo - rotacion
                );

                ctx.font =

                    Math.max(3, tamano) +
                    "px Arial";

                ctx.fillStyle = "#263449";

                ctx.textAlign =
                    texto.alinear || "left";

                ctx.textBaseline = "middle";

                texto.texto.split("\n")
                    .forEach((linea, i) => {

                        ctx.fillText(

                            linea,

                            0,

                            i * tamano * 1.25

                        );

                    });

                ctx.restore();

            }

        }

        /* ======================================
           DIBUJAR LAMINA
        ====================================== */

        dibujar() {

            if (
                !this.layout ||
                !this.modelo ||
                !this.papel
            ) return;

            const ctx = this.ctx;

            const p = this.layout;

            const s = this.escala;

            const X = x =>

                x * s + this.offsetX;

            const Y = y =>

                -y * s + this.offsetY;

            /* FONDO DEL VISOR */

            ctx.fillStyle = "#263548";

            ctx.fillRect(

                0,

                0,

                this.canvas.width,

                this.canvas.height

            );

            /* HOJA BLANCA */

            ctx.save();

            ctx.beginPath();

            ctx.rect(

                X(p.x),

                Y(p.y + p.h),

                p.w * s,

                p.h * s

            );

            ctx.clip();

            ctx.fillStyle = "#ffffff";

            ctx.fillRect(

                X(p.x),

                Y(p.y + p.h),

                p.w * s,

                p.h * s

            );

            /* VENTANAS GRAFICAS DEL LAYOUT */

            for (const v of p.views) {

                const direccion = Math.hypot(
                    v.dx,
                    v.dy,
                    v.dz
                );

                if (!direccion) continue;

                // Admitir vistas superiores 2D,
                // aunque la direccion Z no sea 1.

                if (

                    Math.abs(v.dx / direccion)
                        > 0.000001 ||

                    Math.abs(v.dy / direccion)
                        > 0.000001 ||

                    v.dz <= 0 ||

                    (v.flags & 1)

                ) continue;

                const factor = v.h / v.vh;

                const angulo =

                    v.twist * Math.PI / 180;

                const cos = Math.cos(angulo);

                const sin = Math.sin(angulo);

                /* CENTRO REAL DE LA VISTA */

                const centroX =

                    v.tx +
                    v.cx * cos +
                    v.cy * sin;

                const centroY =

                    v.ty -
                    v.cx * sin +
                    v.cy * cos;

                ctx.save();

                /* RECORTAR A LA VENTANA GRAFICA */

                ctx.beginPath();

                ctx.rect(

                    X(v.x - v.w / 2),

                    Y(v.y + v.h / 2),

                    v.w * s,

                    v.h * s

                );

                ctx.clip();

                // No cubrir una ventana previa con un rectangulo blanco.

                const transformar = (x, y) => {

                    const dx = x - centroX;

                    const dy = y - centroY;

                    const px =

                        v.x + factor *
                        (dx * cos - dy * sin);

                    const py =

                        v.y + factor *
                        (dx * sin + dy * cos);

                    return [

                        X(px),

                        Y(py)

                    ];

                };

                this.dibujarGeometria(

                    this.modelo,

                    transformar,

                    factor * s,

                    angulo

                );

                ctx.restore();

            }

            /* ELEMENTOS DEL ESPACIO PAPEL */

            this.dibujarGeometria(

                this.papel,

                (x, y) => [X(x), Y(y)],

                s

            );

            ctx.restore();

            /* BORDE DE LA HOJA */

            ctx.strokeStyle = "#94a3b8";

            ctx.lineWidth = 1;

            ctx.strokeRect(

                X(p.x),

                Y(p.y + p.h),

                p.w * s,

                p.h * s

            );

            /* NOMBRE DE PRESENTACION */

            ctx.font = "12px Arial";

            ctx.fillStyle = "#e2e8f0";

            ctx.fillText(

                "METRA-IA | " +
                p.name +
                " | " +
                p.views.length +
                " ventanas graficas",

                12,

                this.canvas.height - 8

            );

        }

    }

    window.MetraLayouts = {

        leer,

        VisorLayout

    };

    console.log(
        "METRA-IA: Modulo Layout V3.4 activo."
    );

})();
