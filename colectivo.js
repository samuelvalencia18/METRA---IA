(function(){
"use strict";
function calcular(rows,h,caras,nivel){
 if(!nivel||!Number.isFinite(h)||h<=0||![0,4].includes(caras))return [];
 return rows.filter(r=>Number.isSafeInteger(r.n)&&r.n>0&&r.a>0&&r.b>0).map(r=>({...r,nivel,c:h,bruto:r.n*r.a*r.b*h,encofrado:caras===4?r.n*2*(r.a+r.b)*h:null}));
}
function filas(p){const L=p.est?.lector;if(!L||L.unidadConfirmada!=="m"||!L.metraColumnas)return [];const x=L.metraColumnas;return calcular(window.MetraProyectoReal.extraer(p.arq?.lector,L).columnas,x.h,x.caras,x.nivel);}
window.MetraColectivo={calcular,filas};
})();