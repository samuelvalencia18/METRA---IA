
/* =================================================
   METRA-IA
   MODULO 04: RECONOCIMIENTO Y VALIDACION
   ARQUITECTONICA
   Version 2.0
================================================= */

class ReconocimientoArquitectonico {

    constructor(lector) {

        this.lector = lector;
        this.resultados = [];

    }

    /* =============================================
       01. NORMALIZACION DE TEXTOS
    ============================================= */

    normalizar(texto) {

        return String(texto || "")
            .replace(/\\P/g, " ")
            .replace(/\\~/g, " ")
            .replace(/\\[A-Za-z][^;]*;/g, "")
            .replace(/[{}]/g, "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();

    }

    /* =============================================
       02. EXTRACCION DE TEXTOS DEL DXF
    ============================================= */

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

            const texto = this.normalizar(contenido);

            if (!texto) continue;

            textos.push({

                texto,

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

    /* =============================================
       03. CLASIFICACION ARQUITECTONICA
    ============================================= */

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

        if (
            /^(TERCER|TERCERO|3ER|3)\s+(PISO|NIVEL)$/.test(texto) ||
            /^(TERCERA PLANTA|PLANTA 3)$/.test(texto)
        ) {

            return {
                tipo: "PLANTA",
                nombre: "Tercer piso",
                nivel: 3
            };

        }

        const ordinales = {
            CUARTO: 4,
            QUINTO: 5,
            SEXTO: 6,
            SEPTIMO: 7,
            OCTAVO: 8,
            NOVENO: 9,
            DECIMO: 10
        };

        const ordinal = texto.match(
            /^(CUARTO|QUINTO|SEXTO|SEPTIMO|OCTAVO|NOVENO|DECIMO)\s+(PISO|NIVEL)$/
        );

        if (ordinal) {

            const nivel = ordinales[ordinal[1]];

            return {
                tipo: "PLANTA",
                nombre: "Piso " + nivel,
                nivel
            };

        }

        const pisoNumerico = texto.match(
            /^(\d+)\s*(?:ER|RO|DO|TO|MO|VO)?\s+(PISO|NIVEL)$|^(PISO|NIVEL|PLANTA)\s+(\d+)$/
        );

        if (pisoNumerico) {

            const nivel = Number(
                pisoNumerico[1] || pisoNumerico[4]
            );

            return {
                tipo: "PLANTA",
                nombre: "Piso " + nivel,
                nivel
            };

        }

        if (/^SOTANO(?:\s+\d+)?$/.test(texto)) {

            return {
                tipo: "PLANTA",
                nombre: texto,
                nivel: -Number(
                    texto.match(/\d+/)?.[0] || 1
                )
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

        if (
            /CUADRO\s+(?:DE\s+)?(?:VANOS|PUERTAS|VENTANAS|MAMPARAS)/.test(texto)
        ) {

            let nombre = "Cuadro general de vanos";

            if (/VENTANAS?\s+BAJAS?/.test(texto)) {

                nombre = "Ventanas bajas";

            } else if (/VENTANAS?\s+ALTAS?/.test(texto)) {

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

    /* =============================================
       04. VERIFICACION DE TITULOS INFERIORES
    ============================================= */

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

            // Verificar horizontalidad.

            if (Math.abs(y2 - y1) > h * 0.20) {

                continue;

            }

            const largo = Math.abs(x2 - x1);

            if (largo < h * 3) continue;

            const yLinea = (y1 + y2) / 2;

            const distancia = t.y - yLinea;

            // La linea debe estar debajo del texto.

            if (
                distancia < h * 0.5 ||
                distancia > h * 2.5
            ) continue;

            const izquierda = Math.min(x1, x2);
            const derecha = Math.max(x1, x2);

            if (
                t.x < izquierda - h ||
                t.x > derecha + h
            ) continue;

            return true;

        }

        return false;

    }

    /* =============================================
       05. RECONOCIMIENTO AUTOMATICO
    ============================================= */

    analizar() {

        const textos = this.extraerTextos();

        this.resultados = [];

        for (const t of textos) {

            const clasificacion =
                this.clasificar(t.texto);

            if (!clasificacion) continue;

            // Ignorar anotaciones interiores.
            // Los cuadros de vanos tienen otro criterio.

            if (
                clasificacion.tipo !== "CUADRO DE VANOS" &&
                !this.esTituloDeBase(t)
            ) continue;

            // Evitar textos repetidos en el mismo lugar.

            const repetido = this.resultados.some(r =>

                r.tipo === clasificacion.tipo &&

                r.nombre === clasificacion.nombre &&

                Math.hypot(
                    r.x - t.x,
                    r.y - t.y
                ) < Math.max(t.altura, 0.000001)

            );

            if (repetido) continue;

            this.resultados.push({

                ...clasificacion,

                tituloOriginal: t.texto,

                x: t.x,
                y: t.y,

                alturaTexto: t.altura,

                estado: "Localizado"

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
            (a, b) => a.nivel - b.nivel
        );

        // Excluir encabezado general cuando
        // existen cuadros independientes.

        const cuadrosEspecificos =
            grupos.cuadros.filter(c =>
                c.nombre !== "Cuadro general de vanos"
            );

        if (cuadrosEspecificos.length) {

            grupos.cuadros = cuadrosEspecificos;

        }

        return {

            ...grupos,

            totalTextos: textos.length,

            totalDetectados:

                grupos.plantas.length +
                grupos.azoteas.length +
                grupos.elevaciones.length +
                grupos.cortes.length +
                grupos.cuadros.length,

            advertencias: [

                "Reconocimiento preliminar por títulos.",

                "Verificar geometría y dimensiones.",

                "Confirmar las unidades del dibujo.",

                "Los metrados todavía no se calculan."

            ]

        };

    }

    /* =============================================
       06. DETECCION DE COTAS
    ============================================= */

    analizarCotas() {

        const cotas = this.lector.entidades.filter(
            e => e.tipo === "DIMENSION"
        );

        let horizontales = 0;
        let verticales = 0;
        let inclinadas = 0;

        for (const c of cotas) {

            const tipo =
                this.lector.numero(c, 70) & 7;

            if (tipo !== 0 && tipo !== 1) {

                continue;

            }

            const dx =

                this.lector.numero(c, 14) -
                this.lector.numero(c, 13);

            const dy =

                this.lector.numero(c, 24) -
                this.lector.numero(c, 23);

            const longitud = Math.hypot(dx, dy);

            if (
                !Number.isFinite(longitud) ||
                longitud <= 0
            ) continue;

            const angulo = tipo === 0

                ? this.lector.numero(c, 50) *
                    Math.PI / 180

                : Math.atan2(dy, dx);

            if (Math.abs(Math.sin(angulo)) < 0.1) {

                horizontales++;

            } else if (
                Math.abs(Math.cos(angulo)) < 0.1
            ) {

                verticales++;

            } else {

                inclinadas++;

            }

        }

        return {

            total: cotas.length,
            horizontales,
            verticales,
            inclinadas

        };

    }

    /* =============================================
       07. SIMBOLOS DE VALIDACION
    ============================================= */


    // Lectura de cotas lineales sin alterar la geometría original.
    extraerDimensiones() {
        const L=this.lector, salida=[];
        for(const e of L.entidades) {
            if(e.tipo!=="DIMENSION") continue;
            const tipo=L.numero(e,70)&7;
            if(tipo!==0&&tipo!==1) continue;
            if(![13,23,14,24].every(k=>e.datos.some(d=>d.codigo===k))) continue;
            const x1=L.numero(e,13),y1=L.numero(e,23),x2=L.numero(e,14),y2=L.numero(e,24);
            const dx=x2-x1,dy=y2-y1;
            const a=tipo===0?L.numero(e,50)*Math.PI/180:Math.atan2(dy,dx);
            const medida=Math.abs(dx*Math.cos(a)+dy*Math.sin(a));
            if(!Number.isFinite(medida)||medida<=0) continue;
            salida.push({id:L.valor(e,5),x:(x1+x2)/2,y:(y1+y2)/2,x1,y1,x2,y2,medida,
                orientacion:Math.abs(Math.cos(a))<0.1?"vertical":Math.abs(Math.sin(a))<0.1?"horizontal":"inclinada",
                texto:L.valor(e,1),capa:e.capa});
        }
        return salida;
    }

    mostrarDimensiones(panel, resultado, unidad) {
        const L=this.lector;
        const caja=document.createElement("div");
        caja.style.cssText="background:white;border-radius:6px;padding:8px;margin:6px 0;font-size:11px";
        panel.appendChild(caja);
        const cotas=this.extraerDimensiones();
        L.dimensiones=cotas;
        const render=()=>{
            caja.replaceChildren();
            const p=document.createElement("p");
            p.style.margin="0 0 6px";
            const u=unidad.value;
            const f={m:1,cm:.01,mm:.001}[u];
            p.textContent=cotas.length+" cotas lineales leídas · "+cotas.filter(c=>c.orientacion==="vertical").length+" verticales.";
            caja.appendChild(p);
            if(!f){const n=document.createElement("span");n.textContent="Confirma la unidad para mostrar las medidas en metros.";caja.appendChild(n);return;}
            const verticales=cotas.filter(c=>c.orientacion==="vertical");
            const candidatos=verticales.map(c=>{
                const distancias=resultado.cortes.map(k=>({k,d:Math.hypot(c.x-k.x,c.y-k.y)*f})).sort((a,b)=>a.d-b.d);
                return {...c,metros:c.medida*f,corte:distancias[0]?.k.nombre||null,distancia:distancias[0]?.d??Infinity};
            }).filter(c=>c.metros>=1.8&&c.metros<=6&&c.corte&&c.distancia<=20).sort((a,b)=>a.distancia-b.distancia);
            L.alturasCandidatas=candidatos;
            const h=document.createElement("strong");
            h.textContent="Posibles alturas próximas a cortes ("+candidatos.length+")";caja.appendChild(h);
            const aviso=document.createElement("p");aviso.textContent="Asociación preliminar por cercanía (hasta 20 m). No distingue todavía altura libre, entrepiso o vanos. No se utiliza en metrados.";caja.appendChild(aviso);
            if(!candidatos.length){const n=document.createElement("p");n.textContent="No se identificaron candidatos con este criterio.";caja.appendChild(n);}
            const detalle=document.createElement("details");const s=document.createElement("summary");s.textContent="Ver cotas originales";detalle.appendChild(s);
            const t=document.createElement("table");const head=t.insertRow();for(const v of ["Corte cercano","m","ID DXF"])head.insertCell().textContent=v;
            for(const c of candidatos){const tr=t.insertRow();for(const v of [c.corte,c.metros.toFixed(3),c.id||"—"])tr.insertCell().textContent=v;tr.title="Texto de cota: "+(c.texto||"Automático")+" | Distancia al título: "+c.distancia.toFixed(2)+" m";}
            detalle.appendChild(t);caja.appendChild(detalle);
        };
        unidad.addEventListener("change",render);render();
    }


    analizarMuros() {
        const L=this.lector, capas=new Map();
        for(const e of L.entidades){
            if(!/MURO|PARED|TABIQUE|WALL/i.test(e.capa||""))continue;
            const nombre=e.capa;
            if(!capas.has(nombre))capas.set(nombre,{nombre,lineas:0,polilineas:0,otras:0,segmentos:[]});
            const g=capas.get(nombre);
            if(e.tipo==="LINE"){
                g.lineas++;
                const a={x:L.numero(e,10),y:L.numero(e,20)},b={x:L.numero(e,11),y:L.numero(e,21)};
                if(Math.hypot(b.x-a.x,b.y-a.y)>0)g.segmentos.push({a,b,id:L.valor(e,5)});
            }else if(e.tipo==="LWPOLYLINE"){
                g.polilineas++;
                const v=L.obtenerVertices(e), cerrado=(L.numero(e,70)&1)!==0;
                for(let i=0;i<(cerrado?v.length:v.length-1);i++){
                    const a=v[i],b=v[(i+1)%v.length];
                    if(!a.curva&&Math.hypot(b.x-a.x,b.y-a.y)>0)g.segmentos.push({a,b,id:L.valor(e,5)});
                }
            }else g.otras++;
        }
        return [...capas.values()];
    }

    mostrarMuros(panel, unidad) {
        const L=this.lector, grupos=this.analizarMuros();
        L.geometriaMuros=grupos;
        const caja=document.createElement("div");
        caja.style.cssText="background:white;padding:8px;border-radius:6px;margin:6px 0;font-size:11px";
        panel.appendChild(caja);
        const render=()=>{
            caja.replaceChildren();
            const h=document.createElement("strong");h.textContent="Geometría candidata de muros";caja.appendChild(h);
            const f={m:1,cm:.01,mm:.001}[unidad.value];
            const p=document.createElement("p");p.textContent=grupos.length?grupos.length+" capas con nombre asociado a muros. No incluye automáticamente la capa 0.":"No hay capas identificables por nombre; requiere reconocimiento geométrico adicional.";caja.appendChild(p);
            const t=document.createElement("table");const head=t.insertRow();for(const v of ["Capa","Líneas","Polilíneas"])head.insertCell().textContent=v;
            for(const g of grupos){const tr=t.insertRow();for(const v of [g.nombre,g.lineas,g.polilineas])tr.insertCell().textContent=v;}
            caja.appendChild(t);
            const pares=[];
            if(f){
                for(const g of grupos){
                    const s=g.segmentos;
                    if(s.length>2500)continue;
                    for(let i=0;i<s.length;i++){
                        const a=s[i],dx=a.b.x-a.a.x,dy=a.b.y-a.a.y,len=Math.hypot(dx,dy);
                        if(len*f<.5)continue;
                        const ux=dx/len,uy=dy/len;
                        for(let j=i+1;j<s.length;j++){
                            const b=s[j],bx=b.b.x-b.a.x,by=b.b.y-b.a.y,bl=Math.hypot(bx,by);
                            if(bl*f<.5||Math.abs(ux*by-uy*bx)/bl>.005)continue;
                            const d1=(b.a.x-a.a.x)*(-uy)+(b.a.y-a.a.y)*ux,d2=(b.b.x-a.a.x)*(-uy)+(b.b.y-a.a.y)*ux;
                            const e=Math.abs((d1+d2)/2)*f;
                            if(e<.07||e>.40||Math.abs(d1-d2)*f>.01)continue;
                            const t1=(b.a.x-a.a.x)*ux+(b.a.y-a.a.y)*uy,t2=(b.b.x-a.a.x)*ux+(b.b.y-a.a.y)*uy;
                            const solape=Math.max(0,Math.min(len,Math.max(t1,t2))-Math.max(0,Math.min(t1,t2)))*f;
                            if(solape<.5||solape<.6*Math.min(len,bl)*f)continue;
                            pares.push({capa:g.nombre,espesor:e,longitud:solape,ids:[a.id,b.id]});
                        }
                    }
                }
            }
            L.paresMurosCandidatos=pares;
            const m=document.createElement("p");m.textContent=f?pares.length+" pares paralelos candidatos (espesor 0.07–0.40 m).":"Confirma unidades para evaluar espesores.";caja.appendChild(m);
            if(pares.length){
                const d=document.createElement("details"),s=document.createElement("summary");s.textContent="Ver candidatos por espesor";d.appendChild(s);
                const bins=new Map();for(const a of pares){const k=a.espesor.toFixed(2);bins.set(k,(bins.get(k)||0)+1);}
                const tt=document.createElement("table");const rr=tt.insertRow();for(const v of ["Espesor aprox. (m)","Pares"])rr.insertCell().textContent=v;
                for(const [k,n] of [...bins].sort((a,b)=>Number(a[0])-Number(b[0]))){const row=tt.insertRow();row.insertCell().textContent=k;row.insertCell().textContent=n;}
                d.appendChild(tt);caja.appendChild(d);
            }
            const nota=document.createElement("p");nota.style.color="#805b10";nota.textContent="Candidatos sin validar por planta; pueden incluir cortes, duplicados o detalles. No sumar como longitud de muro ni calcular áreas todavía.";caja.appendChild(nota);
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

                </svg>

            `,

            pendiente: `

                <svg viewBox="0 0 24 24"
                     width="22" height="22">

                    <path
                        d="M12 3 L22 21 H2 Z"
                        fill="none"
                        stroke="#d97706"
                        stroke-width="2"
                        stroke-linejoin="round"/>

                    <path
                        d="M12 9 V14 M12 17 V18"
                        stroke="#d97706"
                        stroke-width="2"
                        stroke-linecap="round"/>

                </svg>

            `,

            falta: `

                <svg viewBox="0 0 24 24"
                     width="22" height="22">

                    <circle
                        cx="12" cy="12" r="9"
                        fill="none"
                        stroke="#dc2626"
                        stroke-width="2"/>

                    <path
                        d="M8 8 L16 16 M16 8 L8 16"
                        stroke="#dc2626"
                        stroke-width="2"
                        stroke-linecap="round"/>

                </svg>

            `

        };

        return simbolos[estado] || simbolos.pendiente;

    }

    /* =============================================
       08. PANEL DE RECONOCIMIENTO Y VALIDACION
    ============================================= */

    mostrar(contenedor) {

        const resultado = this.analizar();

        const cotas = this.analizarCotas();

        const anterior = contenedor.querySelector(
            "#validacionArquitectonica"
        );

        if (anterior) anterior.remove();

        const panel = document.createElement("div");

        panel.id = "validacionArquitectonica";

        panel.style.cssText =

            "background:#f0f7ff;" +
            "padding:12px;" +
            "border:1px solid #bfd7ed;" +
            "border-radius:10px;" +
            "font-size:12px;" +
            "margin:0 0 10px;";

        const titulo = document.createElement("h2");

        titulo.textContent =
            "Reconocimiento y validación";

        titulo.style.cssText =
            "font-size:16px;margin:0 0 10px;";

        panel.appendChild(titulo);

        /* CREAR ENCABEZADOS */

        const grupo = nombre => {

            const h = document.createElement("h3");

            h.textContent = nombre;

            h.style.cssText =
                "font-size:13px;" +
                "margin:10px 0 5px;";

            panel.appendChild(h);

        };

        /* CREAR FILAS */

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

            const texto =
                document.createElement("span");

            texto.textContent = nombre;

            texto.style.cssText =
                "font-size:12px;line-height:1.4;";

            const icono =
                document.createElement("span");

            icono.style.cssText =
                "display:flex;flex-shrink:0;";

            icono.innerHTML =
                this.obtenerSimbolo(estado);

            icono.title = detalle;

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

        /* =========================================
           PLANTAS ARQUITECTONICAS
        ========================================= */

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

                "Se requiere identificar las plantas"

            );

        }

        /* =========================================
           AZOTEAS
        ========================================= */

        grupo(
            "Azoteas (" +
            resultado.azoteas.length + ")"
        );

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

                "Azotea no identificada",

                "pendiente",

                "Verificar si corresponde al proyecto"

            );

        }

        /* =========================================
           CORTES Y ELEVACIONES
        ========================================= */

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

                "Verificar si corresponden al proyecto"

            );

        }

        /* =========================================
           CUADROS DE VANOS
        ========================================= */

        grupo(

            "Cuadros de vanos (" +
            resultado.cuadros.length + ")"

        );

        if (resultado.cuadros.length) {

            for (const c of resultado.cuadros) {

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

        /* =========================================
           INFORMACION TECNICA
        ========================================= */

        grupo("Información técnica");

        fila(

            "Cotas horizontales",

            cotas.horizontales
                ? "cumple"
                : "pendiente",

            cotas.horizontales +
                " cotas horizontales localizadas"

        );

        fila(

            "Cotas verticales",

            cotas.verticales
                ? "cumple"
                : "pendiente",

            cotas.verticales +
                " cotas verticales localizadas"

        );

        /* =========================================
           CONFIRMACION DE UNIDADES
        ========================================= */

        const unidadIcono = fila(

            "Unidades del dibujo",

            "pendiente",

            "Confirmar unidades geométricas reales"

        );

        const unidad =
            document.createElement("select");

        unidad.id = "unidadMetrado";

        unidad.style.cssText =

            "width:100%;" +
            "padding:8px;" +
            "font-size:12px;" +
            "border:1px solid #bfd7ed;" +
            "border-radius:6px;" +
            "background:white;" +
            "margin-bottom:6px;";

        unidad.setAttribute(
            "aria-label", "Unidad del dibujo"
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

        /* =========================================
           ALTURAS DE MUROS
        ========================================= */

        fila(

            "Alturas de muros",

            "pendiente",

            "Extraer y verificar alturas por nivel"

        );

        this.mostrarDimensiones(panel, resultado, unidad);
        this.mostrarMuros(panel, unidad);

        /* =========================================
           CUADRO DE ACABADOS
        ========================================= */

        const textos = this.extraerTextos();

        const acabados = textos.some(t =>

            /CUADRO\s+DE\s+ACABADOS/.test(t.texto)

        );

        fila(

            "Cuadro de acabados",

            acabados ? "cumple" : "pendiente",

            acabados

                ? "Título del cuadro localizado"

                : "Materiales y acabados por confirmar"

        );

        /* =========================================
           LEYENDA DE VALIDACION
        ========================================= */

        const leyenda =
            document.createElement("div");

        leyenda.style.cssText =

            "display:flex;" +
            "flex-wrap:wrap;" +
            "gap:9px;" +
            "margin:12px 0;" +
            "font-size:10px;";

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

        /* =========================================
           ESTADO GENERAL DEL PROYECTO
        ========================================= */

        const estadoGeneral =
            document.createElement("div");

        estadoGeneral.style.cssText =

            "background:#fff7df;" +
            "color:#805b10;" +
            "padding:10px;" +
            "border-radius:7px;" +
            "font-size:11px;" +
            "line-height:1.5;" +
            "margin-top:8px;";

        estadoGeneral.setAttribute(
            "aria-live", "polite"
        );

        panel.appendChild(estadoGeneral);

        /* =========================================
           BOTON GENERAR METRADOS
        ========================================= */

        const boton =
            document.createElement("button");

        boton.id = "generarMetrados";

        boton.textContent = "Generar metrados";

        boton.disabled = true;

        boton.title =
            "Motor de metrados pendiente de implementación";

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

        /* =========================================
           ACTUALIZACION DINAMICA
        ========================================= */

        const actualizar = () => {

            const confirmado = Boolean(unidad.value);

            unidadIcono.innerHTML =
                this.obtenerSimbolo(

                    confirmado
                        ? "cumple"
                        : "pendiente"

                );

            const detalle = confirmado

                ? "Unidad confirmada por el usuario"

                : "Unidad pendiente de confirmación";

            unidadIcono.title = detalle;

            unidadIcono.setAttribute(
                "aria-label", detalle
            );

            unidadIcono.parentElement.title = detalle;

            this.lector.unidadConfirmada =
                unidad.value || null;

            if (!resultado.plantas.length) {

                estadoGeneral.style.background =
                    "#fee2e2";

                estadoGeneral.style.color =
                    "#991b1b";

                estadoGeneral.textContent =

                    "No se identificaron plantas. " +
                    "Revisa los títulos arquitectónicos.";

            } else {

                estadoGeneral.style.background =
                    "#fff7df";

                estadoGeneral.style.color =
                    "#805b10";

                if (!confirmado) {

                    estadoGeneral.textContent =

                        "Proyecto reconocido. " +
                        "Confirma las unidades del dibujo.";

                } else {

                    estadoGeneral.textContent =

                        "Unidades confirmadas. " +
                        "Pendiente verificar geometría, " +
                        "alturas y dimensiones de vanos.";

                }

            }

        };

        unidad.addEventListener(
            "change", actualizar
        );

        actualizar();

        contenedor.appendChild(panel);

        this.lector.reconocimiento =
            resultado;

        return resultado;

    }

}

/* =============================================
   ACTIVAR MODULO METRA-IA
============================================= */

window.ReconocimientoArquitectonico =
    ReconocimientoArquitectonico;

console.log(
    "METRA-IA: Reconocimiento y validación V2.0 activo."
);
