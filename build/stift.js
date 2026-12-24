/* Der rote Trainerstift im Abschnitt „Neu hier?".
 *
 *   node build/stift.js     schreibt build/stift.json neu
 *
 * Erzeugt Striche wie mit einem Faserstift: gefüllte Umrisse mit schwankendem Druck,
 * fransigen Kanten und trockenen Stellen. Alles rechnerisch (feste Startwerte), keine
 * Fremdgrafik. build.js liest nur die fertige stift.json — so hängt die Seite nicht
 * daran, ob zwei Node-Fassungen Sinus und Potenz auf die letzte Stelle gleich runden.
 *
 * Einheiten: 100 = 1 Kästchen des Karopapiers; bei den Strichen am Wort (hin, her,
 * kreis) ist die Schrift 492 Einheiten groß, Grundlinie y = 0. */
'use strict';
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function noise(r){const v=Array.from({length:512},()=>r()*2-1);return x=>{const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return v[i&511]*(1-u)+v[(i+1)&511]*u}}
function spline(P,step){ // zentripetale Catmull-Rom, gleichmaessig abgetastet
  const Q=[[2*P[0][0]-P[1][0],2*P[0][1]-P[1][1]],...P,[2*P.at(-1)[0]-P.at(-2)[0],2*P.at(-1)[1]-P.at(-2)[1]]];const o=[];
  for(let i=1;i<Q.length-2;i++){const [a,b,c,d]=[Q[i-1],Q[i],Q[i+1],Q[i+2]];const t=(p,q)=>Math.max(1e-3,Math.hypot(p[0]-q[0],p[1]-q[1])**.5);
    const t0=0,t1=t0+t(a,b),t2=t1+t(b,c),t3=t2+t(c,d);
    for(let k=0;k<60;k++){const u=t1+(t2-t1)*k/60;const L=(p,q,x,y)=>[0,1].map(j=>((y-u)*p[j]+(u-x)*q[j])/(y-x));
      const A1=L(a,b,t0,t1),A2=L(b,c,t1,t2),A3=L(c,d,t2,t3),B1=L(A1,A2,t0,t2),B2=L(A2,A3,t1,t3);o.push(L(B1,B2,t1,t2))}}
  o.push(P.at(-1));const r=[o[0]];let rest=step;
  for(let i=1;i<o.length;i++){let [x0,y0]=o[i-1],[x1,y1]=o[i];let d=Math.hypot(x1-x0,y1-y0);while(d>=rest&&d>0){const f=rest/d;x0+=(x1-x0)*f;y0+=(y1-y0)*f;r.push([x0,y0]);d-=rest;rest=step}rest-=d}
  return r}
const rel=pts=>{let px=0,py=0,s='';pts.forEach(([x,y],i)=>{x=Math.round(x);y=Math.round(y);const dx=x-px,dy=y-py;if(i&&!dx&&!dy)return;s+=(i===0?'M':i===1||s.endsWith('#')?'#l':(dx<0?'':' '))+dx+(dy<0?'':' ')+dy;if(i===0)s+='#';px=x;py=y});return [s.replace(/#/g,''),px,py]};
function strich(o){
  const r=rng(o.seed),n1=noise(r),n2=noise(r),n3=noise(r),n4=noise(r),nt=noise(r);
  const st=o.step||6,C=spline(o.pts,st),N=C.length-1;
  // leichtes Zittern der Hand
  const T=C.map((p,i)=>{const a=C[Math.max(0,i-1)],b=C[Math.min(N,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;const nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l;const z=nt(i*st/95)*(o.tremor??2.4);return [p[0]+nx*z,p[1]+ny*z]});
  const M=T.map((p,i)=>{const a=T[Math.max(0,i-2)],b=T[Math.min(N,i+2)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return {x:p[0],y:p[1],nx:-(b[1]-a[1])/l,ny:(b[0]-a[0])/l,w:Math.atan2(b[1]-a[1],b[0]-a[0])}});
  const tin=o.tin??14,tout=o.tout??120,L=N*st;
  const hw=M.map((m,i)=>{const s=i*st,e=L-s;let h=o.w/2;
    h*=.74+.42*Math.abs(Math.sin(m.w-(o.nib??-.75)));           // schraege Spitze
    h*=1+.11*n3(s/130);                                            // Druck schwankt
    h*=Math.min(1,(.55+.45*Math.min(1,s/tin)));                    // Aufsetzen
    if(s<34)h*=1+.10*Math.sin(Math.PI*s/34);                       // kleiner Punkt am Anfang
    if(e<tout){const q=e/tout;h*=(o.endw??.22)+(1-(o.endw??.22))*Math.pow(q,.75)}
    if(o.druck)h*=o.druck(s/L);return h});
  const rau=o.rau??1;const A=[],B=[];
  M.forEach((m,i)=>{const s=i*st,h=hw[i];const ka=rau*(n1(s/19)*1.5+n2(s/7)*1.1+(n2(s/3+90)>.72?-2:0)),kb=rau*(n4(s/23)*1.7+n1(s/7+200)*1.1+(n4(s/3+90)>.72?-2.2:0));
    A.push([m.x+m.nx*(h+ka),m.y+m.ny*(h+ka)]);B.push([m.x-m.nx*(h+kb),m.y-m.ny*(h+kb)])});
  // stumpfe, leicht ausgefranste Enden
  const e0=M[0],e1=M[N],kap=(m,h,d)=>[-.55,0,.5].map(q=>{const v=d*h*(.35+r()*.35);return [m.x+m.nx*h*q+Math.cos(m.w)*v,m.y+m.ny*h*q+Math.sin(m.w)*v]});
  const rand=[...A,...kap(e1,hw[N],1).reverse(),...B.reverse(),...kap(e0,hw[0],-1)];
  B.reverse();
  const flaeche=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0);
  let d=rel(rand)[0]+'z';const punkte=[rand.length];
  // trockene Stellen: schmale Luecken in Strichrichtung, entgegen dem Umriss gewickelt
  const orient=1; // Umriss laeuft auf +n hin, auf -n zurueck
  // Streifen folgen wenigen "Fasern", damit sie sich fortsetzen statt zu tuepfeln
  const loecher=[];const nL=Math.round((o.trocken??1)*L/88);const fasern=Array.from({length:o.fasern??5},()=>(r()*2-1)*.74);
  for(let k=0;k<nL;k++){let s;do{s=r()}while(r()>(o.wo?o.wo(s):.3+.7*s));const len=(34+r()*r()*230)*(o.lang??1),u=fasern[Math.floor(r()*fasern.length)]+(r()-.5)*.12,dick=(1+r()*r()*2.6)*(o.dick??1);
    const i0=Math.round(s*N),i1=Math.min(N-1,i0+Math.max(3,Math.round(len/st)));if(i1-i0<3||i0<4)continue;const up=[],dn=[];
    const sch=Math.max(1,Math.round((i1-i0)/7)),vor=.12+r()*.3;let ok=true;
    for(let i=i0;i<=i1;i+=sch){const m=M[i],q=(i-i0)/(i1-i0),t=dick*(q<vor?.25+.75*q/vor:1-.8*((q-vor)/(1-vor))**1.6)*(.6+.7*r()),c=(u+.05*n2(i/9+k*13))*hw[i];if(Math.abs(c)+t>hw[i]*.97)continue;up.push([m.x+m.nx*(c+t),m.y+m.ny*(c+t)]);dn.push([m.x+m.nx*(c-t),m.y+m.ny*(c-t)])}
    if(up.length<3)continue;loecher.push([...dn,...up.reverse()])}
  loecher.forEach(p=>{const [q]=rel(p);d+=q+'z'});
  const mitte='M'+M.filter((_,i)=>i%5===0||i===N).map(m=>Math.round(m.x)+' '+Math.round(m.y)).join('L');
  const xs=rand.map(p=>p[0]),ys=rand.map(p=>p[1]);
  return {d,mitte,L:Math.round(L),box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(Math.round),n:d.length}}

const F={};
// "fertig": Wort 1197 breit, Grundlinie y=0. Hin (steigend), dann ohne Absetzen flacher zurueck.
F.hin=strich({seed:11,w:42,pts:[[-46,66],[90,58],[400,45],[790,34],[1080,22],[1276,2]],tin:12,tout:50,endw:.75,trocken:1.2,dick:1.2});
F.her=strich({seed:29,w:38,pts:[[1272,6],[1160,40],[900,78],[600,101],[330,124],[262,133]],tin:6,tout:300,endw:.1,trocken:2.2,wo:s=>.12+.88*s*s,dick:1.35});
// drei Haken fuer ein Kaestchen 200x200
F.h1=strich({seed:5,w:35,step:5,pts:[[30,92],[58,126],[84,164],[92,167],[116,112],[176,24],[276,-72]],tin:16,tout:170,endw:.1,tremor:1.5,trocken:1.5,dick:1.2,druck:s=>s<.24?.82+.18*s/.24:1.06-.12*s});
F.h2=strich({seed:17,w:35,step:5,pts:[[14,112],[46,138],[80,174],[90,174],[118,108],[164,30],[242,-58]],tin:16,tout:150,endw:.14,tremor:1.5,trocken:1.5,dick:1.2,druck:s=>s<.24?.8+.2*s/.24:1.06-.12*s});
F.h3=strich({seed:41,w:35,step:5,pts:[[44,74],[62,120],[80,172],[89,175],[124,114],[190,34],[276,-40]],tin:16,tout:190,endw:.08,tremor:1.5,trocken:1.6,dick:1.2,druck:s=>s<.24?.84+.16*s/.24:1.06-.12*s});
// "dir.": Wort 714 x 400, Mitte (357,-200)
const n=noise(rng(77));const pts=[];const von=-52,bis=-52-412;
for(let g=0;g<=44;g++){const q=g/44,t=(von+(bis-von)*q)*Math.PI/180;const c=Math.cos(t),s=Math.sin(t),e=2/2.6;
  const a=455*(.965+.085*q+.022*n(q*5)),b=296*(.95+.14*q+.03*n(q*5+40));
  const x=Math.sign(c)*Math.abs(c)**e*a,y=Math.sign(s)*Math.abs(s)**e*b,k=-.045;pts.push([357+7+x*Math.cos(k)-y*Math.sin(k),-196+x*Math.sin(k)+y*Math.cos(k)])}
F.kreis=strich({seed:63,w:42,step:7,pts,tin:18,tout:420,endw:.1,trocken:1.35,dick:1.25,wo:s=>s<.12?.15:.25+.75*s,tremor:2});
// Strich fuer Links (600 breit)
F.link=strich({seed:8,w:30,step:8,pts:[[4,30],[160,22],[380,24],[596,14]],tin:8,tout:90,endw:.3,trocken:.8,rau:.8});
// Hantel: Stange von rechts ins Bild, Hülse links, Mitte y=0. Je Schritt eine Scheibe.
F.stange=strich({seed:21,w:36,step:9,pts:[[1500,-7],[1180,3],[900,-4],[640,5],[420,-3],[200,3],[34,-2]],tin:10,tout:60,endw:.7,trocken:1.1,dick:1.2,tremor:2});
F.ring=strich({seed:33,w:36,step:7,pts:[[512,-66],[508,-20],[512,30],[509,70]],tin:10,tout:26,endw:.7,trocken:.4,tremor:1});
// Scheibe von der Seite: ein einziger Zug mit der breiten Kante des Stifts, von oben nach unten
const scheibe=(seed,x,h,b)=>strich({seed,w:b,step:9,tin:4,tout:5,endw:.93,nib:Math.PI/2+.72,tremor:3,rau:1.5,trocken:4.2,dick:1.5,lang:1.5,fasern:11,wo:s=>.12+.88*s*s,
  pts:[[x+4,-h],[x-1,-h*.45],[x+3,h*.1],[x-3,h*.6],[x+1,h]]});
F.s1=scheibe(51,398,205,84);F.s2=scheibe(57,280,158,78);F.s3=scheibe(63,166,112,74);

const aus={};for(const k in F)aus[k]={d:F[k].d,mitte:F[k].mitte,box:F[k].box};
require('fs').writeFileSync(require('path').join(__dirname,'stift.json'),JSON.stringify(aus,null,1)+'\n');
for(const k in F)console.log(k.padEnd(7),String(F[k].n).padStart(6)+' Zeichen',F[k].box.join(' '));
