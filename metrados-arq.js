/* METRA-IA: planilla arquitectónica revisable */
(function(){
"use strict";
const partidas={"Muros y tabiques":"m²","Tarrajeo interior":"m²","Tarrajeo exterior":"m²","Contrapisos":"m²","Pisos":"m²","Zócalos":"m²","Contrazócalos":"m","Cielorrasos":"m²","Puertas":"und","Ventanas":"und","Mamparas":"und","Pintura":"m²","Coberturas":"m²"};
function calcular(r){
 const u=partidas[r.partida],n=Number(r.n),a=Number(r.a),b=Number(r.b),d=Number(r.d);
 if(!u||!r.validado||!String(r.codigo||"").trim()||!String(r.nivel||"").trim()||!Number.isSafeInteger(n)||n<=0)return null;
 if(u==="und")return n;
 if(!Number.isFinite(a)||a<=0||u==="m²"&&(!Number.isFinite(b)||b<=0)||String(r.d??"").trim()===""||!Number.isFinite(d)||d<0)return null;
 const bruto=n*a*(u==="m²"?b:1);
 return d<=bruto?bruto-d:null;
}
function montar(box,p,actualizar){
 box.replaceChildren();
 const el=(tag,txt,parent=box)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;parent.appendChild(e);return e;};
 const L=p.arq?.lector, tbody=document.getElementById("resultadosArquitectura");
 const info=el("p","");info.className="aviso";
 const rows=p.filasArq||(p.filasArq=[]);
 function publicar(){
  const validas=rows.map(r=>({...r,metrado:calcular(r)})).filter(r=>r.metrado!==null);
  p.metradosArq=validas;
  for(const tr of tbody.rows){const rr=validas.filter(r=>r.partida===tr.cells[0].textContent);tr.cells[2].textContent=rr.length?rr.reduce((s,r)=>s+r.metrado,0).toFixed(3):"—";}
  info.textContent=validas.length+" filas confirmadas. Resultados parciales, no totales del proyecto.";
  actualizar?.();
 }
 if(!L?.reconocimiento||!L.unidadConfirmada||p.arq.cargando||p.arq.error){p.metradosArq=[];for(const tr of tbody.rows)tr.cells[2].textContent="—";info.textContent="Carga arquitectura y confirma sus unidades.";actualizar?.();return;}
 const sel=el("select");sel.style.width="100%";for(const k of Object.keys(partidas)){const o=el("option",k,sel);o.value=k;}
 const add=el("button","Añadir partida");add.type="button";
 const refs=el("select");refs.style.width="100%";el("option","Seleccionar longitud candidata de muro…",refs).value="";
 const muros=L.paresMurosCandidatos||[];
 muros.slice(0,500).forEach((r,i)=>{el("option",r.capa+" · "+r.longitud.toFixed(3)+" m · espesor "+r.espesor.toFixed(3)+" m",refs).value=String(i);});
 const addRef=el("button","Añadir muro candidato");addRef.type="button";
 const nota=el("p","Confirma nivel y ubicación. Para muros y acabados verticales, A es longitud y B altura efectiva; para pisos, A y B son dimensiones en planta. Descuenta vanos y áreas no ejecutadas. No sumar candidatos repetidos.");nota.className="aviso";
 const h=el("details");el("summary","Alturas candidatas de cortes (solo referencia)",h);
 for(const a of (L.alturasCandidatas||[]).slice(0,60))el("p",a.corte+" · "+a.metros.toFixed(3)+" m",h);
 const lista=el("div");
 function dibujar(){
  lista.replaceChildren();
  rows.forEach((r,i)=>{
   const d=el("details",undefined,lista);d.style.cssText="border:1px solid #d5e0eb;border-radius:6px;padding:8px;margin:6px 0";d.open=!r.validado;
   el("summary",r.partida+" · "+(r.codigo||"sin código"),d);el("p",r.fuente,d);
   const u=partidas[r.partida];
   const campos=[["codigo","Identificación","text"],["nivel","Piso / ambiente","text"],["n","Cantidad","number"]];
   if(u==="und"){campos.push(["a","Ancho de referencia (m)","number"],["b","Altura de referencia (m)","number"]);}if(u!=="und"){campos.push(["a","Longitud A (m)","number"]);if(u==="m²")campos.push(["b","Ancho / altura B (m)","number"]);campos.push(["d","Descuento total ("+u+")","number"]);}
   const check=el("input",undefined,d);check.type="checkbox";check.checked=!!r.validado;d.append(" Confirmo ubicación, dimensiones y ausencia de duplicidad.");
   const result=el("p","",d);
   const refrescar=()=>{const v=calcular(r);result.textContent=v===null?"Pendiente de validar":v.toFixed(3)+" "+u;publicar();};
   for(const [key,label,type] of campos){const lab=el("label",label,d);lab.style.display="block";const x=el("input",undefined,lab);x.type=type;x.value=r[key]??"";x.style.cssText="width:100%;padding:5px;margin:3px 0";if(type==="number"){x.min="0";x.step=key==="n"?"1":"any";}x.oninput=()=>{r[key]=x.value;r.validado=false;check.checked=false;refrescar();};}
   check.onchange=()=>{r.validado=check.checked;if(calcular(r)===null)r.validado=false;check.checked=r.validado;refrescar();};
   const q=el("button","Quitar",d);q.type="button";q.onclick=()=>{rows.splice(i,1);dibujar();};
   const v=calcular(r);result.textContent=v===null?"Pendiente de validar":v.toFixed(3)+" "+u;
  });publicar();
 }
 add.onclick=()=>{rows.push({partida:sel.value,codigo:"",nivel:"",fuente:"Medición revisada por usuario",n:"",a:"",b:"",d:"",validado:false});dibujar();};
 addRef.onclick=()=>{if(refs.value==="")return;const r=muros[Number(refs.value)],fuente="DXF "+r.capa+" · "+(r.ids||[]).join("/")+" · candidato "+refs.value;if(rows.some(x=>x.fuente===fuente))return;rows.push({partida:"Muros y tabiques",codigo:"",nivel:"",fuente,n:"",a:r.longitud,b:"",d:"",validado:false});dibujar();};
 dibujar();
}
window.MetraArquitectura={calcular,montar,partidas};
})();