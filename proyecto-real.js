/* Extracción de cuadros y planta: perfil verificable vivienda original, no valores precargados. */
(function(){
"use strict";
const clean=s=>String(s||"").replace(/\\[fFcCThHwWqQaA][^;]*;/g,"").replace(/[{}]/g,"").replace(/%%[uU]/g,"").replace(/\\P/g," ").trim();
function leer(L){return (L?.entidades||[]).filter(e=>e.tipo==="TEXT"||e.tipo==="MTEXT").map(e=>({id:L.valor(e,5).toUpperCase(),t:clean(L.valor(e,1)),x:L.numero(e,10),y:L.numero(e,20)}));}
function extraer(A,E){
 const a=leer(A),e=leer(E),ma=new Map(a.map(t=>[t.id,t])),me=new Map(e.map(t=>[t.id,t]));
 const vanos=[],zapatas=[];
 const grupos=[["Puertas","P-",165,0],["Ventanas","VB-",0,0],["Ventanas","VA-",0,0],["Mamparas","M-",0,0]];
 const anclas=["164F5","1650E","165E5","16693"];
 if(anclas.every(id=>ma.has(id))){
 for(const [partida,pref] of grupos){
 const filas=a.filter(t=>t.t.startsWith(pref)&&/^(P|VB|VA|M)-\d+$/.test(t.t)&&t.x>50.8&&t.x<51.6&&t.y>3.5&&t.y<24);
 for(const t of filas){
 const bajas=pref==="VB-"||pref==="VA-";
 const objetivos=bajas?[52.93,53.92,55.1]:[52.4,53.45,54.62];
 const nums=objetivos.map(x=>a.filter(v=>Math.abs(v.y-t.y)<.08&&Math.abs(v.x-x)<.23&&/^\d+(?:\.\d+)?$/.test(v.t)).sort((u,v)=>Math.abs(u.x-x)-Math.abs(v.x-x))[0]);
 if(nums.some(v=>!v))continue;
 const [w,h,n]=nums.map(v=>Number(v.t));if(!(w>0&&h>0&&Number.isSafeInteger(n)&&n>0))continue;
 vanos.push({partida,codigo:t.t,a:w,b:h,n,area:w*h*n,fuente:"Cuadro de vanos DXF "+[t,...nums].map(v=>v.id).join(", ")});
 }
 }
 }
 if(me.has("26BEC")&&me.has("73E0")){
 const filas=e.filter(t=>/^Z-[1-5]$/.test(t.t)&&t.x>-757&&t.x<-756.4&&t.y>239.8&&t.y<241.1);
 for(const t of filas){
 const dims=e.find(v=>Math.abs(v.y-t.y)<.07&&v.x>-756&&v.x<-755.5&&/^\d+(?:\.\d+)?\s*x\s*\d+(?:\.\d+)?$/i.test(v.t));
 const h=e.find(v=>Math.abs(v.y-t.y)<.07&&v.x>-753.5&&v.x<-753.1&&/^\d+\.\d+$/.test(v.t));
 if(!dims||!h)continue;
 const [a,b]=dims.t.split(/x/i).map(Number),c=Number(h.t);
 const etiquetas=e.filter(v=>v.t===t.t&&v.x>-788&&v.x<-778&&v.y>235&&v.y<260);
 if(!etiquetas.length||![a,b,c].every(v=>v>0))continue;
 zapatas.push({tipo:"Zapata",codigo:t.t,a,b,c,n:etiquetas.length,bruto:a*b*c*etiquetas.length,fuente:"Cuadro "+[t,dims,h].map(v=>v.id).join(", ")+"; etiquetas planta "+etiquetas.map(v=>v.id).join(", ")});
 }
 }
 return {vanos,zapatas};
}
function cargarCandidatos(p){
 const {vanos,zapatas}=extraer(p.arq?.lector,p.est?.lector);
 let n=0;
 if(p.arq?.lector?.unidadConfirmada==="m"){
 const rows=p.filasArq||(p.filasArq=[]);
 for(const r of vanos){if(rows.some(x=>x.fuente===r.fuente))continue;rows.push({...r,nivel:"Cuadro general (distribución por piso pendiente)",d:"",validado:false});n++;}
 }
 if(p.est?.lector?.unidadConfirmada==="m"){
 const rows=p.filasMetrado||(p.filasMetrado=[]);
 for(const r of zapatas){if(rows.some(x=>x.fuente===r.fuente))continue;rows.push({...r,nivel:"Cimentación",descuento:"",encofrado:"",validado:false});n++;}
 }
 return n;
}
function montar(box,p){
 box.replaceChildren();const el=(tag,t,parent=box)=>{const x=document.createElement(tag);if(t!==null)x.textContent=t;parent.appendChild(x);return x;};
 el("summary","Extracción del proyecto real");const {vanos,zapatas}=extraer(p.arq?.lector,p.est?.lector);
 el("p","Perfil experimental de los cuadros originales. No se interpreta como algoritmo universal. Confirma unidades y revisa etiquetas antes de aceptar cantidades.");
 function table(title,headers,rows){el("h3",title);const tab=el("table",null);const tr=el("tr",null,tab);headers.forEach(t=>el("th",t,tr));for(const r of rows){const tr=el("tr",null,tab);r.forEach(t=>el("td",String(t),tr));}}
 if(vanos.length)table("Cuadro de vanos",["Código","A","H","N","Área"],vanos.map(r=>[r.codigo,r.a,r.b,r.n,r.area.toFixed(3)]));
 if(zapatas.length)table("Zapatas (bruto)",["Tipo","A","B","h","N","m³"],zapatas.map(r=>[r.codigo,r.a,r.b,r.c,r.n,r.bruto.toFixed(3)]));
 if(!vanos.length&&!zapatas.length){el("p","Carga los planos originales para activar el perfil.");return;}
 const btn=el("button","Añadir candidatos a las planillas");btn.type="button";
 const msg=el("p","");
 btn.onclick=()=>{
 if(p.arq?.lector?.unidadConfirmada!=="m"||p.est?.lector?.unidadConfirmada!=="m"){msg.textContent="Confirma metros en ambos planos tras revisar las cotas.";return;}
 const n=cargarCandidatos(p);
 msg.textContent=n+" candidatos añadidos. Abre Arquitectura y Estructuras para revisar y confirmar.";
 };
}
window.MetraProyectoReal={extraer,montar,cargarCandidatos};
})();