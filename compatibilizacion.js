/* METRA-IA: compatibilización preliminar de especialidades */
(function(){
"use strict";
const norm=t=>String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/%%[uUoO]/g,"").toUpperCase();

const factor=L=>({m:1,cm:.01,mm:.001})[L?.unidadConfirmada];
function espacial(L,titulos){
 if(!L||!factor(L))return [];
 const f=factor(L), n=(e,k)=>L.numero(e,k), v=(e,k)=>L.valor(e,k);
 const bases=titulos.filter(t=>Number.isFinite(t.x)&&Number.isFinite(t.y));
 const grupos=bases.map(t=>({titulo:t.nombre,nivel:t.nivel??null,x:t.x,y:t.y,ejes:[],segmentos:[],limites:null}));
 // Delimitar únicamente mediante la ventana gráfica que contiene el título.
 // No usar una caja global del modelo ni asignar entidades por simple proximidad.
 const ventanas=(L.presentaciones||[]).flatMap(l=>(l.views||[]).map(a=>({...a,layout:l.name})));
 for(let i=0;i<bases.length;i++){
  const t=bases[i],g=grupos[i];
  const opciones=ventanas.filter(a=>{
   if(!a.vh||!a.h||!a.w||a.dz<=0||Math.abs(a.dx)>1e-8||Math.abs(a.dy)>1e-8||(a.flags&1))return false;
   const z=(a.twist||0)*Math.PI/180, co=Math.cos(z),si=Math.sin(z);
   const x=(t.x-a.tx)*co-(t.y-a.ty)*si-a.cx;
   const y=(t.x-a.tx)*si+(t.y-a.ty)*co-a.cy;
   return Math.abs(x)<=a.vh*a.w/a.h/2&&Math.abs(y)<=a.vh/2;
  }).sort((a,b)=>a.vh*a.vh*a.w/a.h-b.vh*b.vh*b.w/b.h);
  const a=opciones[0];if(!a)continue;
  const z=(a.twist||0)*Math.PI/180,co=Math.cos(z),si=Math.sin(z);
  const local=(x,y)=>({x:(x-a.tx)*co-(y-a.ty)*si-a.cx,y:(x-a.tx)*si+(y-a.ty)*co-a.cy});
  const hw=a.vh*a.w/a.h/2,hh=a.vh/2;
  const dentro=p=>Math.abs(p.x)<=hw&&Math.abs(p.y)<=hh;
  g.limites={layout:a.layout,ancho:2*hw*f,alto:2*hh*f,ventana:a.id};
  g.titulosEnVentana=bases.filter(q=>dentro(local(q.x,q.y))).length;
  for(const e of L.entidades){
   if(e.tipo==="LINE"&&/EJE|AXIS/i.test(e.capa||"")){
    const p=local(n(e,10),n(e,20)),q=local(n(e,11),n(e,21));
    if(dentro(p)&&dentro(q))g.segmentos.push({id:v(e,5),longitud:Math.hypot(q.x-p.x,q.y-p.y)*f});
   }
   if(["TEXT","MTEXT","ATTRIB"].includes(e.tipo)&&/EJE|AXIS/i.test(e.capa||"")){
    const label=norm(e.datos.filter(d=>d.codigo===1||d.codigo===3).map(d=>d.valor).join("")).trim();
    if(/^(?:[A-Z]{1,2}|\d{1,3})$/.test(label)&&dentro(local(n(e,10),n(e,20))))g.ejes.push(label);
   }
  }
  g.ejes=[...new Set(g.ejes)].sort();
 }
 return grupos;
}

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
 const espacioArq=espacial(arq,[...(A?.plantas||[]),...(A?.azoteas||[]),...(A?.cortes||[]),...(A?.elevaciones||[])]); const espacioEst=espacial(est,(E?.elementos||[]).filter(e=>/LOSAS|COLUMNAS|VIGAS|CIMENTACIONES/.test(e.grupo))); const ejesArq=new Set(espacioArq.flatMap(g=>g.ejes)); const ejesComunes=[...new Set(espacioEst.flatMap(g=>g.ejes))].filter(e=>ejesArq.has(e));
 return {espacioArq,espacioEst,ejesComunes,ambos:!!(A&&E),niveles,referencias,cruces,unidades:{arq:arq?.unidadConfirmada||null,est:est?.unidadConfirmada||null},alturas:(arq?.unidadConfirmada?arq.alturasCandidatas:[])||[],muros:(arq?.unidadConfirmada?arq.paresMurosCandidatos:[])||[],cotasArq:arq?.dimensiones?.length||0,cotasEst:E?.cantidadCotas||0,estado:"pendiente"};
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
 fila("Distribución y ejes",r.ejesComunes.length?"Etiquetas comunes candidatas: "+r.ejesComunes.join(", ")+". No demuestra alineamiento.":"Sin etiquetas de eje comunes verificadas.");
 const detalle=document.createElement("details"),s=document.createElement("summary");s.textContent="Ver regiones de planos y ejes";detalle.appendChild(s);
 for(const [esp,grupos] of [["Arquitectura",r.espacioArq],["Estructuras",r.espacioEst]])for(const g of grupos){
 const p=document.createElement("p");p.style.fontSize="11px";p.textContent=esp+" · "+g.titulo+": "+(g.limites?g.limites.layout+" / ventana "+g.limites.ventana+" · "+g.limites.ancho.toFixed(2)+" × "+g.limites.alto.toFixed(2)+" m de campo visible · "+g.segmentos.length+" segmentos de eje · "+g.titulosEnVentana+" títulos. "+(g.titulosEnVentana>1?"Ventana compartida; no separa plantas.":"Límite de vista, no perímetro construido."):"Sin ventana asociada o unidades pendientes.");detalle.appendChild(p);}
 contenedor.appendChild(detalle);
 fila("Metrados","Bloqueados hasta validar geometría, niveles y dimensiones. No se transfieren medidas sin comprobación.");
 return r;
}
window.MetraCompatibilizacion={analizar,mostrar};
})();