/* METRA CAD V1: explicit measurement records, dimensions in metres. */
(function(){
"use strict";
const spec={COLUMNA:["Columnas","m³",3],ZAPATA:["Zapatas","m³",3],VIGA:["Vigas","m³",3],LOSA:["Losas","m³",2],MURO:["Muros","m²",3],PISO:["Pisos","m²",1],PUERTA:["Puertas","und",2],VENTANA:["Ventanas","und",2],MAMPARA:["Mamparas","und",2],TARRAJEO:["Tarrajeos","m²",3],ACERO:["Acero","kg",2],EXCAVACION:["Excavaciones","m³",3],CONTRAZOCALO:["Contrazócalos","m",1]};
function extraer(L){
const rows=[],errors=[],seen=new Set();
for(const e of L?.entidades||[]){
 if(e.tipo!=="TEXT"||String(L.valor(e,8)).toUpperCase()!=="METRA_DATOS")continue;
 const id=L.valor(e,5),s=String(L.valor(e,1)).split("|");
 if(s[0]!=="METRA1"||s.length!==9){errors.push(id+": registro incorrecto");continue;}
 const [,tipo,codigo,nivel,ns,as,bs,cs,ref]=s;
 const rule=spec[tipo],n=Number(ns),a=Number(as),b=Number(bs),c=Number(cs);
 if(!rule||!codigo||!nivel||!ref||!Number.isSafeInteger(n)||n!==1||![as,bs,cs].every(v=>v!==""&&Number.isFinite(Number(v)))||a<=0||b<0||c<0||(rule[2]>=2&&b<=0)||(rule[2]===3&&tipo!=="MURO"&&tipo!=="TARRAJEO"&&c<=0)||seen.has(ref)){errors.push(id+": dimensiones incorrectas o referencia duplicada");continue;}
 let v=rule[2]===1?a:rule[2]===2?a*b:a*b*c;
 if(tipo==="MURO"||tipo==="TARRAJEO")v=a*b-c;
 if(["PUERTA","VENTANA","MAMPARA"].includes(tipo))v=1;
 if(tipo==="ACERO")v=a*b*b/162;
 if(!Number.isFinite(v)||v<=0){errors.push(id+": metrado no positivo");continue;}
 seen.add(ref);rows.push({partida:rule[0],tipo,codigo,nivel,n,a,b,c,metrado:v,unidad:rule[1],fuente:"DXF "+id+"; entidad "+ref});
}
return {rows,errors};
}
function medir(L,e,tipo){
 const f={m:1,cm:.01,mm:.001}[L.unidadConfirmada];if(!f)throw Error("Confirma la unidad real del DXF.");
 if(tipo==="PISO"||tipo==="LOSA"){const a=L.obtenerArea(e);if(!(a>0))throw Error("Selecciona una polilínea cerrada recta o círculo sin huecos.");return [a*f*f,null,null];}
 if(["MURO","VIGA","TARRAJEO","CONTRAZOCALO","ACERO"].includes(tipo)){if(e.tipo!=="LINE")throw Error("Selecciona una línea que represente la longitud neta.");return [L.obtenerLongitud(e)*f,null,null];}
 if(["COLUMNA","ZAPATA"].includes(tipo)){
 const p=L.obtenerVertices(e);if(p.length!==4||!(L.numero(e,70)&1)||p.some(v=>v.curva))throw Error("Selecciona un rectángulo cerrado de cuatro vértices.");
 const v=p.map((a,i)=>({x:p[(i+1)%4].x-a.x,y:p[(i+1)%4].y-a.y})),d=v.map(a=>Math.hypot(a.x,a.y));
 if(d.some((a,i)=>!(a>0)||Math.abs(v[i].x*v[(i+1)%4].x+v[i].y*v[(i+1)%4].y)>1e-6*a*d[(i+1)%4]||Math.abs(a-d[(i+2)%4])>1e-6*a))throw Error("El contorno no es rectangular.");
 return [d[0]*f,d[1]*f,null];
 }throw Error("Tipo no compatible con medición gráfica.");
}
function registrar(L,e,tipo,codigo,nivel,d){
 const ref=L.valor(e,5);if(!ref||!codigo||!nivel||[codigo,nivel].some(s=>s.includes("|")))throw Error("Falta referencia, código o nivel.");
 const record={tipo:"TEXT",datos:[{codigo:8,valor:"METRA_DATOS"},{codigo:5,valor:"WEB-"+ref},{codigo:1,valor:["METRA1",tipo,codigo,nivel,1,...d,ref].join("|")}]};
 const test=extraer({entidades:[...L.entidades,record],valor:(e,k)=>L.valor(e,k)});
 if(!test.rows.some(r=>r.fuente==="DXF WEB-"+ref+"; entidad "+ref))throw Error("Dimensiones inválidas o elemento ya registrado.");
 L.entidades.push(record);return test.rows.find(r=>r.fuente==="DXF WEB-"+ref+"; entidad "+ref);
}
window.MetraCAD={extraer,medir,registrar};
})();