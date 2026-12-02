/* Reconstrucción conservadora de recintos en planta ortogonal.
Solo se aceptan caras simples, cerradas, sin cruces, con un único texto de acabado. */
(function(){
"use strict";
function extraer(L){
 if(!L||L.unidadConfirmada!=="m")return [];
 const seg=[],texts=[],key=(x,y)=>Math.round(x*1000)+","+Math.round(y*1000);
 const pt=k=>k.split(",").map(Number);
 const layer=e=>String(e.capa||L.valor(e,8)).toUpperCase();
 for(const e of L.entidades||[]){
 const t=e.tipo,id=L.valor(e,5);
 if(t==="TEXT"||t==="MTEXT"){
 const s=String(L.valor(e,1)).replace(/\\[fFcCThHwWqQaA][^;]*;/g,"").replace(/[{}]/g,"").trim();
 if(/PISO\s+MAYOLICA/i.test(s))texts.push({id,x:L.numero(e,10)+.3,y:L.numero(e,20)-.1});
 continue;
 }
 if(!["0","MUROS","PDF_PARED D."].includes(layer(e)))continue;
 let p=t==="LINE"?[{x:L.numero(e,10),y:L.numero(e,20)},{x:L.numero(e,11),y:L.numero(e,21)}]:t==="LWPOLYLINE"?L.obtenerVertices(e):[];
 if(!p.length||p.some(v=>v.curva))continue;
 if(t==="LWPOLYLINE"&&(L.numero(e,70)&1))p=[...p,p[0]];
 for(let i=1;i<p.length;i++){
 const a=pt(key(p[i-1].x,p[i-1].y)),b=pt(key(p[i].x,p[i].y));
 if(a[0]===b[0]&&a[1]===b[1])continue;
 seg.push({a,b,id,cuts:[0,1]});
 }
 }
 // Node every segment at actual intersections, including collinear overlap.
 if(seg.length>3500)return [];
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
 const cut=(s,t)=>{if(t>=-1e-8&&t<=1+1e-8)s.cuts.push(Math.max(0,Math.min(1,t)));};
 for(let i=0;i<seg.length;i++)for(let j=i+1;j<seg.length;j++){
 const s=seg[i],t=seg[j],r=sub(s.b,s.a),v=sub(t.b,t.a),q=sub(t.a,s.a),d=cross(r,v);
 if(Math.max(s.a[0],s.b[0])<Math.min(t.a[0],t.b[0])||Math.max(t.a[0],t.b[0])<Math.min(s.a[0],s.b[0])||Math.max(s.a[1],s.b[1])<Math.min(t.a[1],t.b[1])||Math.max(t.a[1],t.b[1])<Math.min(s.a[1],s.b[1]))continue;
 if(Math.abs(d)>1e-8){const u=cross(q,v)/d,w=cross(q,r)/d;if(u>=0&&u<=1&&w>=0&&w<=1){cut(s,u);cut(t,w);}}
 else if(Math.abs(cross(q,r))<1e-8){for(const x of [t.a,t.b])cut(s,dot(sub(x,s.a),r)/dot(r,r));for(const x of [s.a,s.b])cut(t,dot(sub(x,t.a),v)/dot(v,v));}
 }
 const graph=new Map(),edges=new Map();
 function add(a,b,id){if(a===b)return;if(!graph.has(a))graph.set(a,new Set());if(!graph.has(b))graph.set(b,new Set());graph.get(a).add(b);graph.get(b).add(a);const k=a+"|"+b;if(!edges.has(k))edges.set(k,new Set());edges.get(k).add(id);}
 for(const s of seg){const ts=[...new Set(s.cuts)].sort((a,b)=>a-b),k=t=>s.a.map((v,i)=>Math.round(v+(s.b[i]-v)*t)).join(",");for(let i=1;i<ts.length;i++){add(k(ts[i-1]),k(ts[i]),s.id);add(k(ts[i]),k(ts[i-1]),s.id);}}
 // Remove dangling branches before tracing closed faces.
 const queue=[...graph].filter(([k,v])=>v.size<2).map(([k])=>k);
 for(let i=0;i<queue.length;i++){const k=queue[i],v=graph.get(k);if(!v||v.size>=2)continue;for(const n of v){graph.get(n).delete(k);if(graph.get(n).size<2)queue.push(n);}graph.delete(k);}
 const adj=new Map([...graph].map(([k,v])=>{const a=pt(k);return [k,[...v].sort((u,w)=>{const p=pt(u),q=pt(w);return Math.atan2(p[1]-a[1],p[0]-a[0])-Math.atan2(q[1]-a[1],q[0]-a[0]);})];}));
 const seen=new Set(),faces=[];
 for(const [a,ns] of adj)for(const b of ns){
 if(seen.has(a+"|"+b))continue;
 let u=a,v=b,poly=[],ids=new Set(),ok=false;
 for(let k=0;k<10000;k++){const e=u+"|"+v;if(seen.has(e)){ok=u===a&&v===b;break;}seen.add(e);poly.push(u);for(const id of edges.get(e)||[])ids.add(id);const n=adj.get(v),i=n?.indexOf(u);if(i===undefined||i<0)break;[u,v]=[v,n[(i+n.length-1)%n.length]];}
 if(!ok||poly.length<3||new Set(poly).size!==poly.length)continue;
 const xy=poly.map(pt);const area=xy.reduce((s,p,i)=>{const q=xy[(i+1)%xy.length];return s+p[0]*q[1]-p[1]*q[0];},0)/2e6;
 if(area>.5&&area<200)faces.push({xy,area,ids:[...ids]});
 }
 function inside(p,f){let hit=false;for(let i=0,j=f.xy.length-1;i<f.xy.length;j=i++){const a=f.xy[i],b=f.xy[j],x=p.x*1000,y=p.y*1000;if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
 const out=[];
 for(const f of faces){const ts=texts.filter(t=>inside(t,f));if(ts.length!==1)continue;
 // Reject faces containing other closed faces (unresolved internal boundaries).
 if(faces.some(g=>g!==f&&g.area<f.area&&g.xy.every(([x,y])=>inside({x:x/1000,y:y/1000},f))))continue;
 out.push({partida:"Pisos",codigo:"PISO-"+ts[0].id,metrado:f.area,unidad:"m²",fuente:"Texto DXF "+ts[0].id+"; contorno "+f.ids.join(", "),alcance:"Área parcial de recinto cerrado asociado a acabado; no incluye otros ambientes"});
 }
 return out;
}
window.MetraGeometria={extraer};
})();