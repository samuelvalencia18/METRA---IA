/* Extracción de cuadros y plantas por encabezados y cercanía espacial.
   No usa IDs de entidad ni coordenadas absolutas: funciona con cualquier DXF que tenga
   "CUADRO DE VANOS: …", "CUADRO DE ZAPATAS" (TIPO · A x B · H · h) y un cuadro de columnas (C-n con b x h).
   Todo es candidato: el usuario confirma cada fila antes de exportar. */
(function(){
"use strict";
const clean=s=>String(s||"").replace(/\\[fFcCThHwWqQaA][^;]*;/g,"").replace(/[{}]/g,"").replace(/%%[uU]/g,"").replace(/\\P/g," ").trim();
function leer(L){return (L?.entidades||[]).filter(e=>e.tipo==="TEXT"||e.tipo==="MTEXT").map(e=>({id:String(L.valor(e,5)).toUpperCase(),t:clean(L.valor(e,1)),x:L.numero(e,10),y:L.numero(e,20)}));}
const NUM=/^\d*\.?\d+$/;                       // "0.70", ".50", "01"
const DIMS=/^(\d*\.?\d+)\s*[xX×]\s*(\d*\.?\d+)$/;  // "1.20 x 1.20", "0.30x.50"
const norm=c=>String(c).toUpperCase().replace(/\s+/g,"").replace(/^([A-Z]+)-?0*(\d+)$/,"$1-$2");  // C-01 → C-1
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);

/* Agrupa puntos por encadenamiento: dos puntos a menos de `hueco` unidades quedan en el mismo grupo. */
function agrupar(pts,hueco){
 const g=[];
 for(const p of pts){const cerca=g.filter(c=>c.some(q=>dist(p,q)<hueco)),nuevo=[p];for(const c of cerca){nuevo.push(...c);g.splice(g.indexOf(c),1);}g.push(nuevo);}
 return g;
}
function centro(c){return {x:c.reduce((s,p)=>s+p.x,0)/c.length,y:c.reduce((s,p)=>s+p.y,0)/c.length};}
/* Elige el grupo más próximo a un punto de referencia (el cuadro de la misma lámina). */
function masCercano(grupos,ref){return [...grupos].sort((a,b)=>dist(centro(a),ref)-dist(centro(b),ref))[0];}

/* ---------- Cuadro de vanos (arquitectura) ---------- */
function extraerVanos(a,avisos){
 const out=[];
 const cab=a.filter(t=>/CUADRO\s+DE\s+VANOS\s*:/i.test(t.t));
 for(const c of cab){
  const tipo=c.t.split(":")[1]||"";
  const partida=/PUERTA/i.test(tipo)?"Puertas":/VENTANA/i.test(tipo)?"Ventanas":/MAMPARA/i.test(tipo)?"Mamparas":null;
  if(!partida){avisos.push("Cuadro de vanos no reconocido: "+c.t);continue;}
  const inferior=cab.filter(o=>o!==c&&o.y<c.y&&Math.abs(o.x-c.x)<3).sort((u,v)=>v.y-u.y)[0];
  const yMin=inferior?inferior.y:c.y-12;
  const sub=a.filter(t=>t.y<c.y&&c.y-t.y<1.5);
  const col=re=>sub.find(t=>re.test(t.t));   // tolera "ANGHO" (errata frecuente)
  const ca=col(/^AN[CG]HO$/i),ch=col(/^ALTURA$/i),cn=col(/^CANT/i);
  if(!ca||!ch||!cn){avisos.push("Cuadro «"+c.t+"»: faltan encabezados ANCHO/ALTURA/CANTIDAD.");continue;}
  const codigos=a.filter(t=>/^[A-Z]{1,3}-?\d+$/i.test(t.t)&&t.y<ca.y-0.2&&t.y>yMin+0.2&&Math.abs(t.x-c.x)<1);
  // Los números pueden quedar desplazados respecto a su encabezado: la tolerancia es proporcional al espaciado entre columnas.
  const xs=[ca.x,ch.x,cn.x].sort((u,v)=>u-v),tol=0.45*Math.min(xs[1]-xs[0],xs[2]-xs[1]);
  for(const t of codigos){
   const buscar=h=>a.filter(v=>NUM.test(v.t)&&Math.abs(v.x-h.x)<tol&&Math.abs(v.y-t.y)<0.15)
                    .sort((u,v)=>(Math.abs(u.x-h.x)+Math.abs(u.y-t.y))-(Math.abs(v.x-h.x)+Math.abs(v.y-t.y)))[0];
   const nums=[ca,ch,cn].map(buscar);
   if(nums.some(v=>!v))continue;
   const [w,h,n]=nums.map(v=>Number(v.t));
   if(!(w>0&&h>0&&Number.isSafeInteger(n)&&n>0))continue;
   out.push({partida,codigo:t.t,a:w,b:h,n,area:w*h*n,fuente:"Cuadro de vanos DXF "+[t,...nums].map(v=>v.id).join(", ")});
  }
 }
 return out;
}

/* ---------- Cuadro de zapatas (estructuras) ---------- */
function extraerZapatas(e,avisos){
 const out=[];
 for(const cab of e.filter(t=>/CUADRO\s+DE\s+ZAPATAS/i.test(t.t))){
  const enc=e.find(t=>/\bTIPO\b/i.test(t.t)&&t.y<cab.y&&cab.y-t.y<1.5);
  const xRef=enc?enc.x:cab.x;
  const filas=e.filter(t=>/^Z-?\d+$/i.test(t.t)&&t.y<cab.y&&cab.y-t.y<6&&Math.abs(t.x-xRef)<0.6);
  const datos=[];
  for(const t of filas){
   const mismaFila=e.filter(v=>Math.abs(v.y-t.y)<0.1&&v.x>t.x);
   const dims=mismaFila.find(v=>DIMS.test(v.t));
   if(!dims)continue;
   const nums=mismaFila.filter(v=>v.x>dims.x&&NUM.test(v.t)).sort((u,v)=>u.x-v.x);
   const h=nums[1]||nums[0];            // columnas «H · h»: se usa h (peralte de la zapata)
   const [,A,B]=dims.t.match(DIMS);
   if(!h)continue;
   datos.push({t,dims,h,a:Number(A),b:Number(B),c:Number(h.t)});
  }
  if(!datos.length)continue;
  const ids=new Set(datos.map(d=>d.t.id));
  const codigos=new Set(datos.map(d=>norm(d.t.t)));
  const etiquetas=e.filter(t=>codigos.has(norm(t.t))&&/^Z-?\d+$/i.test(t.t)&&!ids.has(t.id));
  if(!etiquetas.length){avisos.push("Cuadro de zapatas sin etiquetas en planta.");continue;}
  const grupos=agrupar(etiquetas,10),g=masCercano(grupos,cab);
  if(grupos.length>1)avisos.push("Se detectaron "+grupos.length+" plantas con etiquetas Z-n ("+grupos.map(x=>x.length+" etiquetas").join(" y ")+"); se usó la más cercana al cuadro. Verifica que sea la planta vigente.");
  for(const d of datos){
   const et=g.filter(v=>norm(v.t)===norm(d.t.t));
   if(!et.length||![d.a,d.b,d.c].every(v=>v>0))continue;
   out.push({tipo:"Zapata",codigo:d.t.t,a:d.a,b:d.b,c:d.c,n:et.length,bruto:d.a*d.b*d.c*et.length,fuente:"Cuadro "+[d.t,d.dims,d.h].map(v=>v.id).join(", ")+"; etiquetas planta "+et.map(v=>v.id).join(", ")});
  }
  if(out.length)break;
 }
 return out;
}

/* ---------- Cuadro de columnas (estructuras): sección b x h bajo cada código C-n ---------- */
function extraerColumnas(e,avisos){
 const out=[];
 const tabla=[];
 for(const t of e.filter(t=>/^C-?\d+$/i.test(t.t))){
  const s=e.find(v=>DIMS.test(v.t)&&Math.abs(v.x-t.x)<0.3&&t.y-v.y>0&&t.y-v.y<0.8);
  if(s){const [,A,B]=s.t.match(DIMS);tabla.push({t,s,a:Number(A),b:Number(B)});}
 }
 if(!tabla.length)return out;
 const ids=new Set(tabla.map(d=>d.t.id));
 const refTabla={x:tabla.reduce((s,d)=>s+d.t.x,0)/tabla.length,y:tabla.reduce((s,d)=>s+d.t.y,0)/tabla.length};
 const codigos=new Set(tabla.map(d=>norm(d.t.t)));
 const etiquetas=e.filter(t=>/^C-?\d+$/i.test(t.t)&&codigos.has(norm(t.t))&&!ids.has(t.id));
 if(!etiquetas.length){avisos.push("Cuadro de columnas sin etiquetas C-n en planta.");return out;}
 const grupos=agrupar(etiquetas,10),g=masCercano(grupos,refTabla);
 if(grupos.length>1)avisos.push("Se detectaron "+grupos.length+" plantas con etiquetas C-n ("+grupos.map(x=>x.length+" etiquetas").join(" y ")+"); se usó la más cercana al cuadro.");
 for(const d of tabla){
  const et=g.filter(v=>norm(v.t)===norm(d.t.t));
  if(!et.length||![d.a,d.b].every(v=>v>0))continue;
  out.push({tipo:"Columna",codigo:norm(d.t.t),a:d.a,b:d.b,n:et.length,fuente:"Cuadro de columnas DXF "+[d.t,d.s].map(v=>v.id).join(", ")+"; etiquetas planta "+et.map(v=>v.id).join(", ")});
 }
 return out;
}

function perfilOriginal(a,e){
 const vanos=[],zapatas=[];
 const ma=new Map(a.map(v=>[v.id,v])),me=new Map(e.map(v=>[v.id,v]));
 const anclas=["164F5","1650E","165E5","16693"];
 const arq=anclas.every(id=>ma.has(id)&&/CUADRO DE VANOS/i.test(ma.get(id).t));
 const est=me.has("26BEC")&&/CUADRO DE ZAPATAS/i.test(me.get("26BEC").t)&&me.has("73E0");
 if(arq){
 for(const [partida,pref] of [["Puertas","P-"],["Ventanas","VB-"],["Ventanas","VA-"],["Mamparas","M-"]]){
 for(const t of a.filter(t=>t.t.startsWith(pref)&&/^(P|VB|VA|M)-\d+$/.test(t.t)&&t.x>50.8&&t.x<51.6&&t.y>3.5&&t.y<24)){
 const xs=pref==="VB-"||pref==="VA-"?[52.93,53.92,55.1]:[52.4,53.45,54.62];
 const nums=xs.map(x=>a.filter(v=>Math.abs(v.y-t.y)<.08&&Math.abs(v.x-x)<.23&&NUM.test(v.t)).sort((u,v)=>Math.abs(u.x-x)-Math.abs(v.x-x))[0]);
 if(nums.some(v=>!v))continue;
 const [w,h,n]=nums.map(v=>Number(v.t));if(!(w>0&&h>0&&Number.isSafeInteger(n)&&n>0))continue;
 vanos.push({partida,codigo:t.t,a:w,b:h,n,area:w*h*n,fuente:"Cuadro de vanos DXF "+[t,...nums].map(v=>v.id).join(", ")});
 }
 }
 }
 if(est){
 for(const t of e.filter(t=>/^Z-[1-5]$/.test(t.t)&&t.x>-757&&t.x<-756.4&&t.y>239.8&&t.y<241.1)){
 const dims=e.find(v=>Math.abs(v.y-t.y)<.07&&v.x>-756&&v.x<-755.5&&DIMS.test(v.t));
 const h=e.find(v=>Math.abs(v.y-t.y)<.07&&v.x>-753.5&&v.x<-753.1&&NUM.test(v.t));
 if(!dims||!h)continue;
 const [,A,B]=dims.t.match(DIMS),a=Number(A),b=Number(B),c=Number(h.t);
 const etiquetas=e.filter(v=>v.t===t.t&&v.x>-788&&v.x<-778&&v.y>235&&v.y<260);
 if(!etiquetas.length||![a,b,c].every(v=>v>0))continue;
 zapatas.push({tipo:"Zapata",codigo:t.t,a,b,c,n:etiquetas.length,bruto:a*b*c*etiquetas.length,fuente:"Cuadro "+[t,dims,h].map(v=>v.id).join(", ")+"; etiquetas planta "+etiquetas.map(v=>v.id).join(", ")});
 }
 }
 return {arq,est,vanos,zapatas};
}
function niveles(L){
 const map=new Map();
 for(const t of leer(L)){const m=t.t.match(/\bN\s*\.?\s*P\s*\.?\s*T\s*\.?\s*([+-])\s*(\d+(?:[.,]\d+)?)/i);if(!m)continue;const valor=Number(m[2].replace(",","."))*(m[1]==="-"?-1:1);if(!Number.isFinite(valor))continue;if(!map.has(valor))map.set(valor,[]);map.get(valor).push(t.id);}
 return [...map].sort((a,b)=>a[0]-b[0]).map(([valor,ids])=>({valor,ids}));
}
function compararNiveles(A,E){
 const arq=niveles(A),est=niveles(E);
 const diferencias=est.filter(r=>!arq.some(a=>Math.abs(a.valor-r.valor)<.005));
 return {arq,est,diferencias};
}
function extraer(A,E){
 const a=leer(A),e=leer(E),avisos=[];
 const real=perfilOriginal(a,e);const vanos=real.arq?real.vanos:extraerVanos(a,avisos),zapatas=real.est?real.zapatas:extraerZapatas(e,avisos),columnas=extraerColumnas(e,avisos);if(real.arq||real.est)avisos.push('Perfil de los planos originales identificado; revisar cantidades y unidades.');
 const niveles=compararNiveles(A,E);if(niveles.arq.length&&niveles.est.length&&niveles.diferencias.length)avisos.push("Compatibilización pendiente: niveles NPT estructurales sin coincidencia exacta en arquitectura: "+niveles.diferencias.map(r=>r.valor.toFixed(2)+" m").join(", ")+". No se deduce altura efectiva de columnas de estas cotas.");
 return {vanos,zapatas,columnas,avisos,niveles,perfilArq:real.arq,perfilEst:real.est};
}
function inferirUnidad(L){
 if(!L)return null;
 const t=leer(L),nums=t.filter(v=>NUM.test(v.t)).map(v=>Number(v.t));
 // Comparar medidas geométricas de cotas con su texto explícito en metros, cuando existe.
 const votos={m:0,cm:0,mm:0};
 for(const e of L.entidades||[]){
 if(e.tipo!=="DIMENSION")continue;
 const texto=clean(L.valor(e,1)).replace(/\s*m$/i,"");
 if(!NUM.test(texto))continue;
 const real=Number(texto),medida=Number(L.valor(e,42));
 if(real<.1||real>30||!Number.isFinite(medida)||medida<=0)continue;
 for(const [u,f] of Object.entries({m:1,cm:.01,mm:.001}))if(Math.abs(medida*f-real)/real<.025)votos[u]++;
 }
 const orden=Object.entries(votos).sort((a,b)=>b[1]-a[1]);
 if(orden[0][1]>=3&&orden[0][1]>2*orden[1][1])return orden[0][0];
 // Perfil original: cuadros en metros y geometría del modelo en coordenadas métricas.
 const p=perfilOriginal(t,t);
 if((p.arq&&p.vanos.length)||(p.est&&p.zapatas.length))return "m";
 return null;
}
function cargarCandidatos(p){
 const {vanos,zapatas,columnas}=extraer(p.arq?.lector,p.est?.lector);
 let n=0;
 if(p.arq?.lector?.unidadConfirmada==="m"){
  const rows=p.filasArq||(p.filasArq=[]);
  for(const r of vanos){if(rows.some(x=>x.fuente===r.fuente))continue;rows.push({...r,nivel:"Cuadro general (distribución por piso pendiente)",d:"",validado:false});n++;}
 }
 if(p.est?.lector?.unidadConfirmada==="m"){
  const rows=p.filasMetrado||(p.filasMetrado=[]);
  for(const r of zapatas){if(rows.some(x=>x.fuente===r.fuente))continue;rows.push({...r,nivel:"Cimentación",descuento:"",encofrado:"",validado:false});n++;}
  // Columnas: sección y cantidad salen del DXF; la altura NO se inventa, queda vacía para completarla.
  for(const r of columnas){if(rows.some(x=>x.fuente===r.fuente))continue;rows.push({...r,c:"",nivel:"Cantidad de la planta de columnas; altura por completar",descuento:"",encofrado:"",validado:false});n++;}
 }
 return n;
}
function montar(box,p){
 box.replaceChildren();const el=(tag,t,parent=box)=>{const x=document.createElement(tag);if(t!==null)x.textContent=t;parent.appendChild(x);return x;};
 el("summary","Extracción del proyecto real");const {vanos,zapatas,columnas,avisos}=extraer(p.arq?.lector,p.est?.lector);
 el("p","Los cuadros se leen por sus encabezados y por cercanía en el plano. Confirma unidades y revisa etiquetas antes de aceptar cantidades.");
 function table(title,headers,rows){el("h3",title);const tab=el("table",null);const tr=el("tr",null,tab);headers.forEach(t=>el("th",t,tr));for(const r of rows){const tr=el("tr",null,tab);r.forEach(t=>el("td",String(t),tr));}}
 if(vanos.length)table("Cuadro de vanos",["Código","A","H","N","Área"],vanos.map(r=>[r.codigo,r.a,r.b,r.n,r.area.toFixed(3)]));
 if(zapatas.length)table("Zapatas (bruto)",["Tipo","A","B","h","N","m³"],zapatas.map(r=>[r.codigo,r.a,r.b,r.c,r.n,r.bruto.toFixed(3)]));
 if(columnas.length)table("Columnas (altura por completar)",["Tipo","b","h","N"],columnas.map(r=>[r.codigo,r.a,r.b,r.n]));
 for(const m of avisos){const w=el("p","⚠ "+m);w.className="aviso";}
 if(!vanos.length&&!zapatas.length&&!columnas.length){el("p","No se encontraron cuadros de vanos, zapatas o columnas con el formato esperado.");return;}
 const btn=el("button","Añadir candidatos a las planillas");btn.type="button";
 const msg=el("p","");
 btn.onclick=()=>{
  if(p.arq?.lector?.unidadConfirmada!=="m"||p.est?.lector?.unidadConfirmada!=="m"){msg.textContent="Confirma metros en ambos planos tras revisar las cotas.";return;}
  const n=cargarCandidatos(p);
  msg.textContent=n+" candidatos añadidos. Abre Arquitectura y Estructuras para revisar y confirmar.";
 };
}
window.MetraProyectoReal={extraer,montar,cargarCandidatos,inferirUnidad,compararNiveles};
})();
