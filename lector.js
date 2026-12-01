
/* ==================================================
   METRA-IA
   MODULO 01: LECTOR DE ARCHIVOS DXF
   Version 1.0
================================================== */

class LectorDXF {

    constructor() {
        this.entidades = [];
        this.capas = {};
        this.unidades = 0;
        this.version = "";
        this.advertencias = [];
    }

    async cargarArchivo(archivo) {

        if (!archivo.name.toLowerCase().endsWith(".dxf")) {
            throw new Error("El archivo debe tener formato DXF.");
        }

        const contenido = await archivo.text();

        return this.procesar(contenido);
    }

    procesar(contenido) {

        this.entidades = [];
        this.capas = {};
        this.unidades = 0;
        this.version = "";
        this.advertencias = [];

        if (contenido.startsWith("AutoCAD Binary DXF")) {
            throw new Error("Guarda el plano como DXF ASCII.");
        }

        const lineas = contenido.split(/\r?\n/);

        const pares = [];

        for (let i = 0; i + 1 < lineas.length; i += 2) {

            const codigo = Number(lineas[i].trim());

            const valor = lineas[i + 1].trim();

            pares.push({ codigo, valor });
        }

        this.leerCabecera(pares);
        this.leerEntidades(pares);
        this.clasificarCapas();

        return this.obtenerResumen();
    }

    leerCabecera(pares) {

        for (let i = 0; i < pares.length - 1; i++) {

            if (pares[i].codigo !== 9) continue;

            if (pares[i].valor === "$ACADVER") {
                this.version = pares[i + 1].valor;
            }

            if (pares[i].valor === "$INSUNITS") {
                this.unidades = Number(pares[i + 1].valor);
            }
        }
    }

    leerEntidades(pares) {

        let dentro = false;
        let actual = null;

        const guardar = () => {

            if (!actual) return;

            const espacio = this.valor(actual, 67, "0");
            const layout = this.valor(actual, 410, "Model");

            if (espacio !== "1" &&
                layout.toLowerCase() === "model") {

                this.entidades.push(actual);
            }

            actual = null;
        };

        for (let i = 0; i < pares.length; i++) {

            const p = pares[i];

            if (
                p.codigo === 0 &&
                p.valor === "SECTION" &&
                pares[i + 1]?.valor === "ENTITIES"
            ) {
                dentro = true;
                i++;
                continue;
            }

            if (!dentro) continue;

            if (p.codigo === 0) {

                guardar();

                if (p.valor === "ENDSEC") {
                    break;
                }

                actual = {
                    tipo: p.valor,
                    datos: []
                };

            } else if (actual) {

                actual.datos.push(p);
            }
        }

        guardar();
    }

    valor(entidad, codigo, defecto = "") {

        const dato = entidad.datos.find(
            d => d.codigo === codigo
        );

        return dato ? dato.valor : defecto;
    }

    numero(entidad, codigo) {

        return Number(
            this.valor(entidad, codigo, 0)
        );
    }

    clasificarCapas() {

        this.capas = Object.create(null);

        for (const entidad of this.entidades) {

            const capa = this.valor(entidad, 8, "0");

            if (!this.capas[capa]) {

                this.capas[capa] = {
                    nombre: capa,
                    categoria: this.detectarCategoria(capa),
                    cantidad: 0,
                    tipos: Object.create(null)
                };
            }

            const registro = this.capas[capa];

            registro.cantidad++;

            registro.tipos[entidad.tipo] =
                (registro.tipos[entidad.tipo] || 0) + 1;

            entidad.capa = capa;
            entidad.categoria = registro.categoria;
        }
    }

    detectarCategoria(nombre) {

        const capa = nombre.toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        if (/MURO|PARED|TABIQUE|WALL/.test(capa)) {
            return "MUROS";
        }

        if (/PUERTA|DOOR/.test(capa)) {
            return "PUERTAS";
        }

        if (/VENTANA|WINDOW/.test(capa)) {
            return "VENTANAS";
        }

        if (/PISO|FLOOR|PAVIMENTO/.test(capa)) {
            return "PISOS";
        }

        if (/VANO/.test(capa)) {
            return "VANOS";
        }

        if (/COTA|DIMENSION/.test(capa)) {
            return "COTAS";
        }

        if (/EJE|AXIS/.test(capa)) {
            return "EJES";
        }

        if (/MOBILIARIO|MUEBLE/.test(capa)) {
            return "MOBILIARIO";
        }

        if (/TEXTO|TEXT/.test(capa)) {
            return "TEXTOS";
        }

        return "SIN CLASIFICAR";
    }

    obtenerLongitud(entidad) {

        if (entidad.tipo === "LINE") {

            const dx = this.numero(entidad, 11)
                     - this.numero(entidad, 10);

            const dy = this.numero(entidad, 21)
                     - this.numero(entidad, 20);

            return Math.hypot(dx, dy);
        }

        if (entidad.tipo === "CIRCLE") {

            const radio = this.numero(entidad, 40);

            return 2 * Math.PI * radio;
        }

        if (entidad.tipo === "ARC") {

            const radio = this.numero(entidad, 40);
            const inicio = this.numero(entidad, 50);
            const fin = this.numero(entidad, 51);

            let angulo = (fin - inicio) % 360;

            if (angulo < 0) angulo += 360;

            return radio * angulo * Math.PI / 180;
        }

        return null;
    }

    obtenerVertices(entidad) {

        if (entidad.tipo !== "LWPOLYLINE") {
            return [];
        }

        const puntos = [];
        let punto = null;

        for (const dato of entidad.datos) {

            if (dato.codigo === 10) {

                if (punto) puntos.push(punto);

                punto = {
                    x: Number(dato.valor),
                    y: 0,
                    curva: 0
                };

            } else if (dato.codigo === 20 && punto) {

                punto.y = Number(dato.valor);

            } else if (dato.codigo === 42 && punto) {

                punto.curva = Number(dato.valor);
            }
        }

        if (punto) puntos.push(punto);

        return puntos;
    }

    obtenerArea(entidad) {

        if (entidad.tipo === "CIRCLE") {

            const radio = this.numero(entidad, 40);

            return Math.PI * radio * radio;
        }

        if (entidad.tipo !== "LWPOLYLINE") {
            return null;
        }

        const cerrada =
            (this.numero(entidad, 70) & 1) === 1;

        if (!cerrada) return null;

        const puntos = this.obtenerVertices(entidad);

        if (puntos.length < 3) return null;

        // Las polilineas curvas requieren otro algoritmo.
        if (puntos.some(p => p.curva !== 0)) {
            return null;
        }

        let area = 0;

        for (let i = 0; i < puntos.length; i++) {

            const a = puntos[i];
            const b = puntos[(i + 1) % puntos.length];

            area += a.x * b.y - b.x * a.y;
        }

        return Math.abs(area / 2);
    }

    obtenerFactor(unidad) {

        const factores = {
            m: 1,
            cm: 0.01,
            mm: 0.001
        };

        if (!(unidad in factores)) {
            throw new Error("Confirma la unidad del dibujo.");
        }

        return factores[unidad];
    }

    obtenerResumen() {

        const tipos = Object.create(null);

        for (const entidad of this.entidades) {

            tipos[entidad.tipo] =
                (tipos[entidad.tipo] || 0) + 1;
        }

        const unidadesDXF = {
            0: "Sin unidades",
            1: "Pulgadas",
            2: "Pies",
            4: "Milimetros",
            5: "Centimetros",
            6: "Metros"
        };

        return {

            version: this.version,

            unidadDeclarada:
                unidadesDXF[this.unidades] || "Otra",

            totalEntidades: this.entidades.length,

            totalCapas: Object.keys(this.capas).length,

            tipos: tipos,

            capas: Object.values(this.capas),

            advertencias: [
                "Confirmar las unidades reales del dibujo.",
                "Separar plantas, cortes y elevaciones.",
                "Las capas son una clasificacion preliminar.",
                "Los bloques internos aun no se descomponen.",
                "Las cantidades geometricas no son metrados finales."
            ]
        };
    }
}

window.LectorDXF = LectorDXF;

console.log("METRA-IA: Lector DXF disponible.");
