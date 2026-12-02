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
window.MetraCAD={extraer};
})();