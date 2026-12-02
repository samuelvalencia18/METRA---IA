/* METRA-IA — motor de metrados parciales, unidades SI */
(function(){
"use strict";
const tipos=["Columna","Viga","Zapata"];
const factores={m:1,cm:.01,mm:.001};
function acero(diametro,longitud,cantidad){
 const d=Number(diametro),l=Number(longitud),n=Number(cantidad);
 if(![d,l,n].every(x=>Number.isFinite(x)&&x>0)||!Number.isSafeInteger(n))return null;
 return Math.PI/4*(d/1000)**2*7850*l*n;
}
function areaEncofrado(e,caras){
 const a=Number(e.a),b=Number(e.b),c=Number(e.c),n=Number(e.n);
 if(![a,b,c,n].every(x=>Number.isFinite(x)&&x>0)||!Number.isSafeInteger(n))return null;
 // A, B, C son dimensiones ortogonales; cada grupo tiene dos caras posibles.
 const k=caras.map(Number);if(k.length!==3||k.some(x=>!Number.isInteger(x)||x<0||x>2))return null;
 return n*(k[0]*a*b+k[1]*a*c+k[2]*b*c);
}
function calcular(e){
 const a=Number(e.a),b=Number(e.b),c=Number(e.c),n=Number(e.n);
 if(!tipos.includes(e.tipo)||![a,b,c,n].every(x=>Number.isFinite(x)&&x>0)||!Number.isSafeInteger(n)||!e.validado) return null;
 const bruto=a*b*c*n;
 const descuento=Number(e.descuento);
 const encofrado=Number(e.encofrado);
 if(!Number.isFinite(descuento)||descuento<0||descuento>bruto||!Number.isFinite(encofrado)||encofrado<0)return null;
 return {concreto:bruto-descuento,bruto,descuento,encofrado};
}
function sugerencias(L){
 const inv=L?.inventarioEstructural;
 if(!inv)return [];
 const f=factores[L.unidadConfirmada];
 const mapa=new Map();
 for(const e of inv.etiquetas||[]){
  if(!e.dimensiones||!tipos.includes(e.familia))continue;
  const k=e.codigo+"|"+e.dimensiones.join("x")+"|"+(e.unidad||"?");
  if(mapa.has(k))continue;
  const u=factores[e.unidad];
  const d=e.dimensiones.map(x=>u?x*u:"");
  mapa.set(k,{tipo:e.familia,codigo:e.codigo,fuente:"Texto DXF "+(e.id||"sin ID")+": "+e.original,a:d[0]??"",b:d[1]??"",c:d[2]??"",n:"",descuento:"",encofrado:"",validado:false});
 }
 for(const e of inv.rectangulos||[]){
  const k="contorno:"+e.id;
  if(!e.id||mapa.has(k))continue;
  const d=e.lados.map(x=>f?x*f:"");
  // En vigas el contorno en planta no informa necesariamente la sección.
  mapa.set(k,{tipo:e.familia,codigo:e.id,fuente:"Contorno DXF "+e.id+" · "+e.capa+" (puede ser un detalle)",a:e.familia==="Viga"?"":d[0],b:e.familia==="Viga"?"":d[1],c:"",n:"",descuento:"",encofrado:"",validado:false});
 }
 return [...mapa.values()];
}
function montar(contenedor,proyecto,actualizar){
 contenedor.replaceChildren();
 const L=proyecto.est?.lector,A=proyecto.arq?.lector;
 const el=(tag,text,parent)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(parent)parent.appendChild(x);return x;};
 el("h3","Planilla de cálculo parcial",contenedor);
 const info=el("p","",contenedor);info.className="aviso";
 const tbody=document.getElementById("resultadosEstructuras");
 function publicar(rows){
  const tot={Columnas:0,Vigas:0,Zapatas:0,Encofrado:0,"Acero de refuerzo":0},cant={Columnas:0,Vigas:0,Zapatas:0,Encofrado:0,"Acero de refuerzo":0};
  for(const r of rows){const x=calcular(r);if(!x)continue;const k=r.tipo==="Columna"?"Columnas":r.tipo==="Viga"?"Vigas":"Zapatas";tot[k]+=x.concreto;cant[k]++;tot.Encofrado+=x.encofrado;cant.Encofrado++;for(const b of r.barras||[]){if(!b.validado)continue;const kg=acero(b.d,b.l,b.n);if(kg!==null){tot["Acero de refuerzo"]+=kg;cant["Acero de refuerzo"]++;}}}
  for(const tr of tbody?.rows||[]){const k=tr.cells[0].textContent;tr.cells[2].textContent=cant[k]?tot[k].toFixed(3):"—";}
  proyecto.metradosParciales=rows.filter(r=>calcular(r)).map(r=>({...r,...calcular(r)}));
  info.textContent="Metrado parcial: "+proyecto.metradosParciales.length+" filas confirmadas. No representa el total del proyecto.";
  if(actualizar)actualizar();
 }
 if(!L?.inventarioEstructural||!A?.reconocimiento||!factores[L.unidadConfirmada]||!factores[A.unidadConfirmada]){
  publicar([]);info.textContent="Carga ambos DXF y confirma sus unidades para iniciar la planilla.";return;
 }
 const rows=proyecto.filasMetrado||[];
 const keys=new Set(rows.map(x=>x.fuente+"|"+x.codigo));
 const opciones=sugerencias(L);
 const select=el("select",undefined,contenedor);select.style.cssText="width:100%;margin:4px 0";
 const op=el("option","Seleccionar referencia DXF…",select);op.value="";
 opciones.forEach((e,i)=>{const o=el("option",e.tipo+" · "+e.codigo+" · "+e.fuente,select);o.value=String(i);});
 const add=el("button","Añadir referencia",contenedor);add.type="button";
 const manual=el("button","Añadir elemento verificado",contenedor);manual.type="button";manual.style.marginLeft="4px";
 const lista=el("div",undefined,contenedor);
 const nota=el("p","Dimensiones en metros. Introduce dimensiones netas según criterio de medición, descuentos de concreto en m³ y superficie real de encofrado en m² (0 si no corresponde). No duplicar elementos ni incluir detalles como ejemplares físicos.",contenedor);nota.className="aviso";
 const alturas=A.alturasCandidatas||[];
 if(alturas.length){const d=el("details",undefined,contenedor);el("summary","Alturas candidatas de arquitectura (solo referencia)",d);for(const x of alturas.slice(0,40))el("p",x.corte+" · "+x.metros.toFixed(3)+" m",d);}
 function dibujar(){
  lista.replaceChildren();
  rows.forEach((r,i)=>{
   const card=el("details",undefined,lista);card.style.cssText="border:1px solid #d5e0eb;border-radius:6px;padding:6px;margin:8px 0";
   const s=el("summary",r.tipo+" · "+(r.codigo||"sin código"),card);card.open=!r.validado;
   el("p",r.fuente,card);
   const inp=(key,label,type="number")=>{const lab=el("label",label,card);lab.style.cssText="display:block;margin:5px 0;font-size:11px";const x=el("input",undefined,lab);x.type=type;x.value=r[key]??"";if(type==="number"){x.min="0";x.step=key==="n"?"1":"any";}x.style.cssText="display:block;width:100%;padding:5px;border:1px solid #bfd7ed;border-radius:4px";x.addEventListener("input",()=>{r[key]=x.value;r.validado=false;chk.checked=false;refrescar();});return x;};
   inp("codigo","Código / identificación","text");inp("nivel","Nivel / ubicación física","text");
   inp("a","Dimensión A (m): ancho");inp("b",r.tipo==="Viga"?"Dimensión B (m): peralte":"Dimensión B (m): largo / sección");
   inp("c",r.tipo==="Viga"?"Longitud neta (m)":"Altura / espesor (m)");inp("n","Cantidad física verificada");inp("descuento","Descuento total de concreto (m³)");const campoEnc=inp("encofrado","Encofrado total medido (m²)");
   const form=el("details",undefined,card);el("summary","Calcular encofrado por caras",form);
   el("p","Selecciona cuántas caras completas de cada par se encofran. Excluye superficies contra terreno, apoyos y juntas; corrige manualmente si las caras son parciales.",form);
   const caras=["A × B","A × C","B × C"].map(t=>{const lab=el("label",t+" ",form);lab.style.display="block";const s=el("select",undefined,lab);for(const n of [0,1,2]){const o=el("option",String(n),s);o.value=String(n);}s.value="";return s;});
   const aplicar=el("button","Calcular área de caras",form);aplicar.type="button";aplicar.onclick=()=>{if(caras.some(s=>s.value===""))return;const x=areaEncofrado(r,caras.map(s=>s.value));if(x===null)return;campoEnc.value=String(x);campoEnc.dispatchEvent(new Event("input",{bubbles:true}));};
   const ref=el("details",undefined,card);el("summary","Acero de refuerzo",ref);
   el("p","Longitud desarrollada por barra, incluidos ganchos y traslapes cuando correspondan. Cantidad total de barras de esta fila (no por elemento).",ref);
   const barras=r.barras||(r.barras=[]);
   const zona=el("div",undefined,ref);
   function pintarBarras(){zona.replaceChildren();barras.forEach((b,j)=>{
     const div=el("div",undefined,zona);div.style.cssText="border-top:1px solid #d5e0eb;padding:6px 0";
     const resB=el("p","",div);
     const check=el("input",undefined,div);check.type="checkbox";check.checked=!!b.validado;div.append(" Verificado según detalle estructural");
     const actualizarB=()=>{const kg=acero(b.d,b.l,b.n);resB.textContent=kg===null?"Datos de barra incompletos":kg.toFixed(3)+" kg teóricos";publicar(rows);};
     for(const [key,label] of [["detalle","Marca / detalle"],["d","Diámetro (mm)"],["l","Longitud por barra (m)"],["n","Número total de barras"]]){
      const lab=el("label",label,div);lab.style.display="block";const x=el("input",undefined,lab);x.type=key==="detalle"?"text":"number";x.step="any";x.value=b[key]??"";x.style.width="100%";x.oninput=()=>{b[key]=x.value;b.validado=false;check.checked=false;actualizarB();};
     }
     check.onchange=()=>{b.validado=check.checked&&!!String(b.detalle||"").trim()&&acero(b.d,b.l,b.n)!==null;check.checked=b.validado;actualizarB();};
     const q=el("button","Quitar barra",div);q.type="button";q.onclick=()=>{barras.splice(j,1);pintarBarras();publicar(rows);};
     const kg=acero(b.d,b.l,b.n);resB.textContent=kg===null?"Datos de barra incompletos":kg.toFixed(3)+" kg teóricos";
   });}
   const nueva=el("button","Añadir grupo de barras",ref);nueva.type="button";nueva.onclick=()=>{barras.push({detalle:"",d:"",l:"",n:"",validado:false});pintarBarras();};pintarBarras();
   const lab=el("label",undefined,card);const chk=el("input",undefined,lab);chk.type="checkbox";chk.checked=!!r.validado;lab.append(" Confirmo dimensiones, ubicación, cantidad y ausencia de duplicidad.");
   const res=el("p","",card);
   function refrescar(){const x=calcular(r);res.textContent=x?"Concreto: "+x.concreto.toFixed(3)+" m³ · Encofrado: "+x.encofrado.toFixed(3)+" m²":"Pendiente de confirmación y datos completos.";publicar(rows);}
   chk.onchange=()=>{r.validado=chk.checked&&!!String(r.codigo||"").trim()&&!!String(r.nivel||"").trim()&&String(r.descuento??"").trim()!==""&&String(r.encofrado??"").trim()!=="";if(!calcular(r))r.validado=false;chk.checked=r.validado;refrescar();};
   const borrar=el("button","Quitar fila",card);borrar.type="button";borrar.onclick=()=>{rows.splice(i,1);dibujar();};
   const x=calcular(r);res.textContent=x?"Concreto: "+x.concreto.toFixed(3)+" m³ · Encofrado: "+x.encofrado.toFixed(3)+" m²":"Pendiente de confirmación y datos completos.";
  });
  proyecto.filasMetrado=rows;publicar(rows);
 }
 add.onclick=()=>{if(select.value==="")return;const e=opciones[Number(select.value)];if(rows.some(r=>r.fuente===e.fuente&&r.codigo===e.codigo))return;rows.push({...e,nivel:""});dibujar();};
 manual.onclick=()=>{const tipo=prompt("Tipo: Columna, Viga o Zapata","Columna");if(!tipos.includes(tipo))return;rows.push({tipo,codigo:"",nivel:"",fuente:"Ingreso manual verificado por usuario",a:"",b:"",c:"",n:"",descuento:"",encofrado:"",validado:false});dibujar();};
 dibujar();
}
window.MetraMetrados={calcular,sugerencias,montar,acero,areaEncofrado};
})();