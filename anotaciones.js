
/* ==========================================
   METRA-IA
   MODULO 03: COTAS Y TEXTOS DXF
   Version 1.0
========================================== */

(function () {

    const procesarOriginal =
        LectorDXF.prototype.procesar;

    LectorDXF.prototype.procesar = function(contenido) {

        const resumen =
            procesarOriginal.call(this, contenido);

        this.bloques = new Map();

        const lineas = contenido.split(/\r?\n/);

        let dentro = false;
        let bloque = null;
        let entidad = null;

        const guardar = () => {

            if (entidad && bloque) {

                if (entidad.tipo === "BLOCK") {

                    bloque.nombre =
                        this.valor(entidad, 2);

                } else {

                    bloque.entidades.push(entidad);

                }
            }

            entidad = null;
        };

        for (let i = 0; i + 1 < lineas.length; i += 2) {

            const codigo = Number(lineas[i].trim());
            const valor = lineas[i + 1].trim();

            if (
                codigo === 0 &&
                valor === "SECTION" &&
                lineas[i + 3]?.trim() === "BLOCKS"
            ) {
                dentro = true;
                i += 2;
                continue;
            }

            if (!dentro) continue;

            if (codigo === 0) {

                guardar();

                if (valor === "ENDSEC") break;

                if (valor === "BLOCK") {

                    bloque = {
                        nombre: "",
                        entidades: []
                    };

                } else if (valor === "ENDBLK") {

                    if (bloque) {

                        this.bloques.set(
                            bloque.nombre,
                            bloque.entidades
                        );
                    }

                    bloque = null;
                    continue;
                }

                if (bloque) {

                    entidad = {
                        tipo: valor,
                        datos: []
                    };
                }

            } else if (entidad) {

                entidad.datos.push({
                    codigo,
                    valor
                });
            }
        }

        return resumen;
    };

    const cargarOriginal =
        VisorDXF.prototype.cargar;

    VisorDXF.prototype.cargar = function(lector) {

        this.anotaciones = [];
        this.lineasCotas = [];

        const agregarTexto = (e, color) => {

            const n = codigo =>
                lector.numero(e, codigo);

            let texto = e.datos
                .filter(d =>
                    d.codigo === 1 ||
                    d.codigo === 3
                )
                .map(d => d.valor)
                .join("");

            texto = texto
                .replace(/\\P/g, "\n")
                .replace(/\\~/g, " ")
                .replace(/%%c/gi, "Ø")
                .replace(/%%d/gi, "°")
                .replace(/%%p/gi, "±")
                .replace(/\\[A-Za-z][^;]*;/g, "")
                .replace(/[{}]/g, "");

            if (!texto.trim()) return;

            let angulo = n(50) * Math.PI / 180;

            if (
                e.tipo === "MTEXT" &&
                e.datos.some(d => d.codigo === 11)
            ) {

                angulo = Math.atan2(
                    n(21), n(11)
                );
            }

            let x = n(10);
            let y = n(20);

            const alineacion = n(72);

            if (
                e.tipo === "TEXT" &&
                (alineacion !== 0 || n(73) !== 0) &&
                e.datos.some(d => d.codigo === 11)
            ) {

                x = n(11);
                y = n(21);
            }

            const adjunto = n(71) || 1;

            let alinear = "left";

            if (e.tipo === "MTEXT") {

                if ([2,5,8].includes(adjunto)) {
                    alinear = "center";
                }

                if ([3,6,9].includes(adjunto)) {
                    alinear = "right";
                }

            } else {

                if ([1,4].includes(alineacion)) {
                    alinear = "center";
                }

                if (alineacion === 2) {
                    alinear = "right";
                }
            }

            this.anotaciones.push({

                texto,
                x,
                y,
                altura: Math.abs(n(40)) || 0.10,
                angulo,
                color,
                alinear

            });
        };

        for (const e of lector.entidades) {

            if (
                e.tipo === "TEXT" ||
                e.tipo === "MTEXT"
            ) {

                agregarTexto(e, "#e2e8f0");

            } else if (e.tipo === "DIMENSION") {

                const nombreBloque =
                    lector.valor(e, 2);

                const elementos =
                    lector.bloques?.get(nombreBloque);

                if (!elementos) continue;

                for (const elemento of elementos) {

                    if (
                        elemento.tipo === "TEXT" ||
                        elemento.tipo === "MTEXT"
                    ) {

                        agregarTexto(
                            elemento,
                            "#86efac"
                        );

                    } else if (elemento.tipo === "LINE") {

                        const n = codigo =>
                            lector.numero(
                                elemento,
                                codigo
                            );

                        this.lineasCotas.push({

                            x1: n(10),
                            y1: n(20),
                            x2: n(11),
                            y2: n(21)

                        });
                    }
                }
            }
        }

        return cargarOriginal.call(this, lector);
    };

    const dibujarOriginal =
        VisorDXF.prototype.dibujar;

    VisorDXF.prototype.dibujar = function() {

        dibujarOriginal.call(this);

        const ctx = this.ctx;

        ctx.save();

        // Lineas originales de las cotas

        ctx.strokeStyle = "#86efac";
        ctx.lineWidth = 0.8;

        for (const cota of this.lineasCotas || []) {

            ctx.beginPath();

            ctx.moveTo(

                cota.x1 * this.escala + this.offsetX,
                -cota.y1 * this.escala + this.offsetY

            );

            ctx.lineTo(

                cota.x2 * this.escala + this.offsetX,
                -cota.y2 * this.escala + this.offsetY

            );

            ctx.stroke();
        }

        // Textos y valores de las dimensiones

        for (const a of this.anotaciones || []) {

            const x =
                a.x * this.escala + this.offsetX;

            const y =
                -a.y * this.escala + this.offsetY;

            const tamano =
                a.altura * this.escala;

            // Evita saturar el plano cuando
            // se visualiza desde muy lejos.

            if (tamano < 3) continue;

            if (
                x < -200 ||
                x > this.canvas.width + 200 ||
                y < -200 ||
                y > this.canvas.height + 200
            ) {
                continue;
            }

            ctx.save();

            ctx.translate(x, y);
            ctx.rotate(-a.angulo);

            const fuente = Math.max(6, tamano);

            ctx.font = fuente + "px Arial";
            ctx.fillStyle = a.color;
            ctx.textAlign = a.alinear;
            ctx.textBaseline = "middle";

            const filas = a.texto.split("\n");

            filas.forEach((fila, i) => {

                ctx.fillText(
                    fila,
                    0,
                    i * fuente * 1.25
                );
            });

            ctx.restore();
        }

        ctx.restore();
    };

    console.log(
        "METRA-IA: Modulo de cotas y textos activado."
    );

})();
