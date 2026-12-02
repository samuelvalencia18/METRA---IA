/* METRA-IA: compatibilización preliminar de especialidades */
(function(){
"use strict";
const norm=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/%%[uUoO]/g,"").toUpperCase();
function analizar(arq,est){
 const A=arq?.reconocimiento, E=est?.reconocimientoEstructural;
 const niveles=[...new Set((A?.plantas||[]).map(p=>p.nivel).filter(Number.isFinite))].sort((a,b)=>a-b);
 const referencias=[];
 for(const e of E?.elementos||[]){
   if(!["LOSAS","VIGAS","COLUMNAS"].includes(e.grupo))continue;
   const t=norm(e.tituloOriginal);
   const m=t.match(/(\d+)\s*(?:°|º|ER|RO|DO|TO)?\s*(?:Y\s*(\d+)\s*(?:°|º|ER|RO|DO|TO)?\s*)?(?:PISOS?|NIVELES?)/);
   if(m)for(const n of [m[1],m[2]].filter(Boolean))referencias.push({nivel:Number(n),titulo:e.tituloOriginal,grupo:e.grupo});
 }
 const cruces=niveles.map(n=>({nivel:n,referencias:referencias.filter(r=>r.nivel===n)}));
 return {ambos:!!(A&&E),niveles,referencias,cruces,unidades:{arq:arq?.unidadConfirmada||null,est:est?.unidadConfirmada||null},alturas:(arq?.unidadConfirmada?arq.alturasCandidatas:[])||[],muros:(arq?.unidadConfirmada?arq.paresMurosCandidatos:[])||[],cotasArq:arq?.dimensiones?.length||0,cotasEst:E?.cantidadCotas||0,estado:"pendiente"};
}
function mostrar(contenedor,arq,est){
 const r=analizar(arq,est);contenedor.replaceChildren();
 const h=document.createElement("h3");h.textContent="Compatibilización del proyecto";contenedor.appendChild(h);
 function fila(t,d,ok=false){const el=document.createElement("div");el.style.cssText="background:white;padding:7px;margin:4px 0;border-radius:5px;border:1px solid #dbe4ee;font-size:11px";const b=document.createElement("strong");b.textContent=(ok?"✓ ":"△ ")+t;b.style.color=ok?"#187448":"#805b10";const p=document.createElement("div");p.textContent=d;p.style.marginTop="3px";el.append(b,p);contenedor.appendChild(el);}
 fila("Especialidades",r.ambos?"Ambos DXF reconocidos; arquitectura es referencia espacial.":"Carga ambos DXF para relacionarlos.",r.ambos);
 if(!r.ambos)return r;
 fila("Unidades independientes","Arquitectura: "+(r.unidades.arq||"pendiente")+" · Estructuras: "+(r.unidades.est||"pendiente")+". Se convertirán a metros.",!!(r.unidades.arq&&r.unidades.est));
 fila("Niveles de arquitectura",r.niveles.length?r.niveles.join(", "):"No localizados.");
 for(const c of r.cruces)fila("Nivel "+c.nivel,c.referencias.length?"Títulos estructurales relacionados: "+[...new Set(c.referencias.map(x=>x.titulo))].join(" / ")+". Coincidencia nominal; no geométrica.":"Sin correspondencia nominal localizada.");
 fila("Alturas",r.alturas.length?r.alturas.length+" cotas candidatas de arquitectura; falta identificar altura libre y entrepiso.":"Pendiente localizar y clasificar alturas.");
 fila("Anchos y espesores",r.muros.length?r.muros.length+" pares candidatos de muros; falta cruzar con elementos estructurales.":"Pendiente identificar caras y dimensiones.");
 fila("Longitudes",r.cotasArq+" cotas lineales arquitectónicas y "+r.cotasEst+" entidades de dimensión estructural; falta emparejar.");
 fila("Distribución y ejes","Pendiente registrar coordenadas comunes por nivel y verificar columnas, vigas, losas y vanos.");
 fila("Metrados","Bloqueados hasta validar geometría, niveles y dimensiones. No se transfieren medidas sin comprobación.");
 return r;
}
window.MetraCompatibilizacion={analizar,mostrar};
})();