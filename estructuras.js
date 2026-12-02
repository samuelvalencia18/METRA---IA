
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


    // Las etiquetas son referencias, nunca cantidades físicas.
    inventarioGeometrico() {
        const L=this.lector, etiquetas=[], rectangulos=[], cotas=[];
        const n=(e,k)=>L.numero(e,k), v=(e,k)=>L.valor(e,k);
        const familia=code=>code.startsWith("C")?"Columna":code.startsWith("Z")?"Zapata":"Viga";
        const num=s=>Number(s.replace(",","."));
        for(const e of L.entidades){
            const id=v(e,5), capa=e.capa||v(e,8);
            if(["TEXT","MTEXT","ATTRIB"].includes(e.tipo)){
                const original=e.datos.filter(d=>d.codigo===1||d.codigo===3).map(d=>d.valor).join("");
                const texto=this.normalizar(original);
                // Aceptar únicamente dimensiones explícitas contiguas a la nomenclatura.
                const m=texto.match(/^((?:C|Z|VP|VS|VC|V)\s*-\s*\d+[A-Z]?)\s*[:=]?\s*(?:\(\s*)?(\d+(?:[.,]\d+)?)?\s*(?:[X×]\s*(\d+(?:[.,]\d+)?))?\s*(?:[X×]\s*(\d+(?:[.,]\d+)?))?\s*(M|CM|MM)?\s*\)?$/);
                if(!m)continue;
                const codigo=m[1].replace(/\s/g,"");
                const dimensiones=m[2]&&m[3]?[num(m[2]),num(m[3]),...(m[4]?[num(m[4])]:[])]:null;
                etiquetas.push({codigo,familia:familia(codigo),dimensiones,unidad:m[5]?.toLowerCase()||null,id,capa,x:n(e,10),y:n(e,20),original});
            }else if(e.tipo==="LWPOLYLINE"&&(n(e,70)&1)){
                let puntos=L.obtenerVertices(e);
                if(puntos.length===5&&Math.hypot(puntos[0].x-puntos[4].x,puntos[0].y-puntos[4].y)<1e-8)puntos=puntos.slice(0,4);
                if(puntos.length!==4||puntos.some(p=>p.curva))continue;
                const lados=puntos.map((p,i)=>({x:puntos[(i+1)%4].x-p.x,y:puntos[(i+1)%4].y-p.y}));
                const d=lados.map(p=>Math.hypot(p.x,p.y));
                if(d.some(x=>!Number.isFinite(x)||x<=0))continue;
                if(lados.some((p,i)=>Math.abs(p.x*lados[(i+1)%4].x+p.y*lados[(i+1)%4].y)/(d[i]*d[(i+1)%4])>.005))continue;
                if(Math.abs(d[0]-d[2])>d[0]*.005||Math.abs(d[1]-d[3])>d[1]*.005)continue;
                const cat=this.normalizar(capa);
                if(!/COLUM|ZAPAT|VIGA|BEAM|FOOTING|COLUMN/.test(cat))continue;
                rectangulos.push({id,capa,familia:/ZAPAT|FOOTING/.test(cat)?"Zapata":/COLUM/.test(cat)?"Columna":"Viga",lados:[d[0],d[1]],x:puntos.reduce((s,p)=>s+p.x,0)/4,y:puntos.reduce((s,p)=>s+p.y,0)/4});
            }else if(e.tipo==="DIMENSION"){
                const tipo=n(e,70)&7;
                if(![0,1].includes(tipo)||![13,23,14,24].every(k=>e.datos.some(d=>d.codigo===k)))continue;
                const dx=n(e,14)-n(e,13),dy=n(e,24)-n(e,23);
                const a=tipo===0?n(e,50)*Math.PI/180:Math.atan2(dy,dx);
                const medida=Math.abs(dx*Math.cos(a)+dy*Math.sin(a));
                if(Number.isFinite(medida)&&medida>0)cotas.push({id,capa,medida,x:(n(e,13)+n(e,14))/2,y:(n(e,23)+n(e,24))/2,texto:v(e,1)});
            }
        }
        return {etiquetas,rectangulos,cotas};
    }

    mostrarInventario(panel,unidad){
        const datos=this.inventarioGeometrico(), L=this.lector;
        L.inventarioEstructural=datos;
        const box=document.createElement("details");
        box.style.cssText="background:white;padding:8px;margin:8px 0;border-radius:6px;font-size:11px";
        panel.appendChild(box);
        const render=()=>{
            box.replaceChildren();
            const h=document.createElement("summary");h.textContent="Inventario preliminar de elementos";h.style.fontWeight="bold";box.appendChild(h);
            const f={m:1,cm:.01,mm:.001}[unidad.value];
            const tabla=(headers,rows)=>{const t=document.createElement("table");const head=t.insertRow();for(const x of headers){const th=document.createElement("th");th.textContent=x;head.appendChild(th);}for(const row of rows){const tr=t.insertRow();for(const x of row)tr.insertCell().textContent=x;}box.appendChild(t);};
            const nota=document.createElement("p");nota.textContent="Referencias y contornos candidatos de todo el modelo, incluidos detalles. No son cantidades de obra.";box.appendChild(nota);
            tabla(["Elemento","Etiquetas","Contornos"],["Columna","Viga","Zapata"].map(k=>[k,datos.etiquetas.filter(e=>e.familia===k).length,datos.rectangulos.filter(e=>e.familia===k).length]));
            const p=document.createElement("p");p.textContent=datos.cotas.length+" cotas lineales geométricas extraídas.";box.appendChild(p);
            const refs=datos.etiquetas.filter(e=>e.dimensiones);
            if(refs.length){
                const title=document.createElement("strong");title.textContent="Dimensiones escritas junto al código";box.appendChild(title);
                const grupos=new Map();
                for(const e of refs){const k=[e.codigo,e.dimensiones.join(" × "),e.unidad||"sin unidad"].join("|");if(!grupos.has(k))grupos.set(k,e);}
                tabla(["Código","Dimensiones","Unidad"],[...grupos.values()].slice(0,100).map(e=>[e.codigo,e.dimensiones.join(" × "),e.unidad||"Verificar"]));
            }
            if(datos.rectangulos.length){
                const title=document.createElement("strong");title.textContent="Contornos rectangulares candidatos";box.appendChild(title);
                tabla(["Tipo / ID","Lados"+(f?" (m)":" (dibujo)")],datos.rectangulos.slice(0,100).map(e=>[e.familia+" / "+(e.id||"—"),e.lados.map(x=>f?(x*f).toFixed(3):Number(x.toPrecision(5))).join(" × ")]));
            }
            const n=document.createElement("p");n.textContent="Pendiente asociar a planta, nivel y sección real; no se asignan alturas arquitectónicas sin comprobar correspondencia. Se muestran hasta 100 filas por detalle.";n.style.color="#805b10";box.appendChild(n);
        };
        unidad.addEventListener("change",render);render();
    }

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

        this.mostrarInventario(panel, unidad);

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
