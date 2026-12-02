
/* ==========================================
   METRA-IA
   MODULO 02: VISOR DE PLANOS DXF
   Version 1.0
========================================== */

class VisorDXF {

    constructor(contenedor) {

        this.contenedor = contenedor;
        this.lector = null;
        this.figuras = [];
        this.escala = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.arrastrando = false;

        this.colores = {
            MUROS: "#e2e8f0",
            PUERTAS: "#fbbf24",
            VENTANAS: "#38bdf8",
            PISOS: "#4ade80",
            VANOS: "#c084fc",
            COTAS: "#94a3b8",
            EJES: "#64748b",
            MOBILIARIO: "#fb923c",
            TEXTOS: "#ffffff",
            "SIN CLASIFICAR": "#cbd5e1"
        };

        this.crearVisor();
    }

    crearVisor() {

        this.contenedor.replaceChildren();
        this.contenedor.style.display = "block";

        const panel = document.createElement("div");

        panel.style.cssText =
            "width:100%;background:#101b2d;" +
            "border-radius:10px;overflow:hidden;";

        const barra = document.createElement("div");

        barra.style.cssText =
            "display:flex;flex-wrap:wrap;gap:8px;" +
            "padding:10px;background:#172b45;";

        const controles = [
            ["+", () => this.zoom(1.25)],
            ["-", () => this.zoom(0.8)],
            ["Ajustar plano", () => this.ajustar()],
            ["Seleccionar para metrar", () => {this.seleccionar=!this.seleccionar;this.canvas.style.cursor=this.seleccionar?"crosshair":"grab";if(this.onModo)this.onModo(this.seleccionar);}]
        ];

        controles.forEach(([texto, accion]) => {

            const boton = document.createElement("button");

            boton.textContent = texto;
            boton.onclick = accion;

            barra.appendChild(boton);
        });

        this.canvas = document.createElement("canvas");

        this.canvas.style.cssText =
            "display:block;width:100%;height:550px;" +
            "cursor:grab;touch-action:none;";

        this.ctx = this.canvas.getContext("2d");

        panel.appendChild(barra);
        panel.appendChild(this.canvas);

        this.contenedor.appendChild(panel);

        this.observador = new ResizeObserver(() => {
            this.redimensionar();
            this.ajustar();
        });

        this.observador.observe(this.canvas);

        this.redimensionar();
        this.eventos();
    }

    redimensionar() {

        this.canvas.width =
            this.canvas.clientWidth || 800;

        this.canvas.height =
            this.canvas.clientHeight || 550;
    }

    cargar(lector) {

        this.lector = lector;
        this.figuras = [];

        for (const e of lector.entidades) {

            const n = codigo =>
                lector.numero(e, codigo);

            const color =
                this.colores[e.categoria] || "#cbd5e1";

            let puntos = [];

            if (e.tipo === "LINE") {

                puntos = [
                    {x:n(10), y:n(20)},
                    {x:n(11), y:n(21)}
                ];

            } else if (
                e.tipo === "CIRCLE" ||
                e.tipo === "ARC"
            ) {

                const radio = n(40);

                if (radio <= 0) continue;

                const inicio = e.tipo === "CIRCLE"
                    ? 0 : n(50);

                const fin = e.tipo === "CIRCLE"
                    ? 360 : n(51);

                let angulo = fin - inicio;

                if (angulo < 0) angulo += 360;

                const segmentos = Math.max(
                    12, Math.ceil(angulo / 5)
                );

                for (
                    let i = 0;
                    i <= segmentos;
                    i++
                ) {

                    const a = (
                        inicio +
                        angulo * i / segmentos
                    ) * Math.PI / 180;

                    puntos.push({
                        x: n(10) + radio * Math.cos(a),
                        y: n(20) + radio * Math.sin(a)
                    });
                }

            } else if (e.tipo === "LWPOLYLINE") {

                const vertices =
                    lector.obtenerVertices(e);

                const cerrada =
                    (n(70) & 1) === 1;

                const total = cerrada
                    ? vertices.length
                    : vertices.length - 1;

                for (let i = 0; i < total; i++) {

                    const a = vertices[i];

                    const b = vertices[
                        (i + 1) % vertices.length
                    ];

                    puntos.push(
                        ...this.segmentoCurvo(a, b)
                    );
                }

                if (!cerrada && vertices.length) {

                    puntos.push(
                        vertices[vertices.length - 1]
                    );
                }
            }

            if (
                puntos.length >= 2 &&
                puntos.every(p =>
                    Number.isFinite(p.x) &&
                    Number.isFinite(p.y)
                )
            ) {

                this.figuras.push({
                    puntos,
                    entidad:e,
                    color,
                    capa: e.capa,
                    categoria: e.categoria
                });
            }
        }

        this.ajustar();

        return this.figuras.length;
    }

    segmentoCurvo(a, b) {

        const bulge = a.curva || 0;

        if (Math.abs(bulge) < 0.000001) {
            return [a, b];
        }

        const dx = b.x - a.x;
        const dy = b.y - a.y;

        const cuerda = Math.hypot(dx, dy);

        if (cuerda === 0) return [a];

        const theta = 4 * Math.atan(bulge);

        const distancia =
            cuerda * (1 - bulge * bulge) /
            (4 * bulge);

        const cx =
            (a.x + b.x) / 2 -
            dy / cuerda * distancia;

        const cy =
            (a.y + b.y) / 2 +
            dx / cuerda * distancia;

        const radio =
            Math.hypot(a.x - cx, a.y - cy);

        const inicio =
            Math.atan2(a.y - cy, a.x - cx);

        const pasos = Math.max(
            8, Math.ceil(Math.abs(theta) * 12)
        );

        const puntos = [];

        for (let i = 0; i <= pasos; i++) {

            const t =
                inicio + theta * i / pasos;

            puntos.push({
                x: cx + radio * Math.cos(t),
                y: cy + radio * Math.sin(t)
            });
        }

        return puntos;
    }

    ajustar() {

        if (!this.figuras.length) {

            this.dibujar();
            return;
        }

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const figura of this.figuras) {

            for (const p of figura.puntos) {

                minX = Math.min(minX, p.x);
                minY = Math.min(minY, p.y);
                maxX = Math.max(maxX, p.x);
                maxY = Math.max(maxY, p.y);
            }
        }

        const ancho =
            Math.max(maxX - minX, 0.000001);

        const alto =
            Math.max(maxY - minY, 0.000001);

        this.escala = Math.max(
            0.000000001,
            Math.min(
                (this.canvas.width - 60) / ancho,
                (this.canvas.height - 60) / alto
            )
        );

        this.offsetX =
            this.canvas.width / 2 -
            (minX + maxX) / 2 * this.escala;

        this.offsetY =
            this.canvas.height / 2 +
            (minY + maxY) / 2 * this.escala;

        this.dibujar();
    }

    dibujar() {

        const ctx = this.ctx;

        const w = this.canvas.width;
        const h = this.canvas.height;

        ctx.fillStyle = "#101b2d";
        ctx.fillRect(0, 0, w, h);

        // Cuadricula visual

        ctx.strokeStyle = "#1e3047";
        ctx.lineWidth = 0.5;

        for (let x = 0; x < w; x += 25) {

            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }

        for (let y = 0; y < h; y += 25) {

            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Geometria del plano

        for (const figura of this.figuras) {

            ctx.strokeStyle = figura.entidad===this.elegida?"#4ade80":figura.color;
            ctx.lineWidth = figura.entidad===this.elegida?3:1;
            ctx.beginPath();

            figura.puntos.forEach((p, i) => {

                const x =
                    p.x * this.escala +
                    this.offsetX;

                const y =
                    -p.y * this.escala +
                    this.offsetY;

                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            });

            ctx.stroke();
        }

        ctx.fillStyle = "#94a3b8";
        ctx.font = "12px Arial";

        ctx.fillText(
            "METRA-IA | VISOR DXF",
            15, h - 15
        );

        if (!this.figuras.length) {

            ctx.fillText(
                "Sin geometria compatible para mostrar",
                15, 25
            );
        }
    }

    zoom(factor, x, y) {

        x = x ?? this.canvas.width / 2;
        y = y ?? this.canvas.height / 2;

        const nuevaEscala = Math.min(
            1e9,
            Math.max(1e-12, this.escala * factor)
        );

        factor = nuevaEscala / this.escala;

        this.offsetX =
            x - (x - this.offsetX) * factor;

        this.offsetY =
            y - (y - this.offsetY) * factor;

        this.escala = nuevaEscala;

        this.dibujar();
    }

    eventos() {

        this.canvas.addEventListener(
            "wheel", e => {

                e.preventDefault();

                const r =
                    this.canvas.getBoundingClientRect();

                this.zoom(
                    e.deltaY < 0 ? 1.15 : 0.87,
                    e.clientX - r.left,
                    e.clientY - r.top
                );
            },
            {passive:false}
        );

        this.canvas.addEventListener(
            "pointerdown", e => {

                if(this.seleccionar){
 const r=this.canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 let best=null,min=9;
 for(const f of this.figuras)for(let i=1;i<f.puntos.length;i++){
 const a=f.puntos[i-1],b=f.puntos[i],ax=a.x*this.escala+this.offsetX,ay=-a.y*this.escala+this.offsetY,bx=b.x*this.escala+this.offsetX,by=-b.y*this.escala+this.offsetY,dx=bx-ax,dy=by-ay;
 const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-ax-t*dx,y-ay-t*dy);
 if(d<min){min=d;best=f.entidad;}
 }
 this.elegida=best;this.dibujar();if(this.onSeleccion)this.onSeleccion(best);return;
 }
 this.arrastrando = true;

                this.ultimoX = e.clientX;
                this.ultimoY = e.clientY;

                this.canvas.style.cursor =
                    "grabbing";

                this.canvas.setPointerCapture(
                    e.pointerId
                );
            }
        );

        this.canvas.addEventListener(
            "pointermove", e => {

                if (!this.arrastrando) return;

                this.offsetX +=
                    e.clientX - this.ultimoX;

                this.offsetY +=
                    e.clientY - this.ultimoY;

                this.ultimoX = e.clientX;
                this.ultimoY = e.clientY;

                this.dibujar();
            }
        );

        const detener = () => {

            this.arrastrando = false;
            this.canvas.style.cursor = this.seleccionar?"crosshair":"grab";
        };

        this.canvas.addEventListener(
            "pointerup", detener
        );

        this.canvas.addEventListener(
            "pointercancel", detener
        );

        this.canvas.addEventListener(
            "lostpointercapture", detener
        );
    }

    destruir() {

        this.observador.disconnect();
        this.contenedor.replaceChildren();
    }
}

window.VisorDXF = VisorDXF;

console.log("METRA-IA: Visor DXF disponible.");
