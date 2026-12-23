/* ===== Water supply pressure: data and calculation engine (no DOM) ===== */
const WPE = (()=>{
'use strict';
const G = 9.80665;
const GPM = 0.0630902;           // 1 US gpm in l/s
const PSI = 6.894757;            // 1 psi in kPa

/* Water: density (kg/m3) and kinematic viscosity (m2/s) against temperature (C) */
const WATER = [[0,999.8,1.792e-6],[5,1000.0,1.519e-6],[10,999.7,1.307e-6],[15,999.1,1.139e-6],[20,998.2,1.004e-6],
  [25,997.0,0.893e-6],[30,995.6,0.800e-6],[40,992.2,0.658e-6],[50,988.0,0.553e-6],[60,983.2,0.474e-6],
  [70,977.7,0.413e-6],[80,971.6,0.365e-6],[90,965.3,0.326e-6],[100,958.4,0.294e-6]];
function water(t){
  t = Number.isFinite(t) ? Math.max(0, Math.min(100, t)) : 15;
  for(let i=0;i<WATER.length-1;i++){ const a=WATER[i], b=WATER[i+1];
    if(t<=b[0]){ const f=(t-a[0])/(b[0]-a[0]); return {rho:a[1]+f*(b[1]-a[1]), nu:a[2]+f*(b[2]-a[2])}; } }
  const l=WATER[WATER.length-1]; return {rho:l[1], nu:l[2]};
}
const gamma = t => water(t).rho*G/1000;      // kPa per metre of water
const pvap = t => 0.61121*Math.exp((18.678-t/234.5)*(t/(257.14+t)));   // kPa, Buck equation
const PATM = 101.325;

/* IPC Appendix E, Table E103.3(3): demand (gpm) against water supply fixture units */
const DEMAND_TANK = [[0,0],[1,3.0],[2,5.0],[3,6.5],[4,8.0],[5,9.4],[6,10.7],[7,11.8],[8,12.8],[9,13.7],[10,14.6],[11,15.4],[12,16.0],
  [13,16.5],[14,17.0],[15,17.5],[16,18.0],[17,18.4],[18,18.8],[19,19.2],[20,19.6],[25,21.5],[30,23.3],[35,24.9],[40,26.3],
  [45,27.7],[50,29.1],[60,32.0],[70,35.0],[80,38.0],[90,41.0],[100,43.5],[120,48.0],[140,52.5],[160,57.0],[180,61.0],
  [200,65.0],[225,70.0],[250,75.0],[275,80.0],[300,85.0],[400,105.0],[500,124.0],[750,170.0],[1000,208.0],[1250,239.0],
  [1500,269.0],[1750,297.0],[2000,325.0],[2500,380.0],[3000,433.0],[4000,535.0],[5000,593.0]];
const DEMAND_VALVE = [[0,0],[5,15.0],[6,17.4],[7,19.8],[8,22.2],[9,24.6],[10,27.0],[11,27.8],[12,28.6],[13,29.4],[14,30.2],
  [15,31.0],[16,31.8],[17,32.6],[18,33.4],[19,34.2],[20,35.0],[25,38.0],[30,42.0],[35,44.0],[40,46.0],[45,48.0],[50,50.0],
  [60,54.0],[70,58.0],[80,61.2],[90,64.3],[100,67.5],[120,73.0],[140,77.0],[160,81.0],[180,85.5],[200,90.0],[225,95.5],
  [250,101.0],[275,104.5],[300,108.0],[400,127.0],[500,143.0],[750,177.0],[1000,208.0],[1250,239.0],[1500,269.0],
  [1750,297.0],[2000,325.0],[2500,380.0],[3000,433.0],[4000,535.0],[5000,593.0]];
/* UPC Appendix A (Chart A-2), Hunter's curves: flush tanks run well below IPC Table E103.3(3); flush valves are the same */
const DEMAND_TANK_U = [[0,0],[1,1],[2,2],[4,3],[6,5],[8,6.5],[10,8],[12,9.2],[14,10.4],[16,11.6],[20,14],[25,17],[30,20],[35,22.5],
  [40,25],[45,27],[50,28.5],[60,32],[70,35],[80,38],[90,41],[100,44],[120,49],[140,53],[160,57],[180,61],[200,65],[250,75],[300,85],
  [400,105],[500,125],[600,145],[750,170],[1000,208],[1250,240],[1500,267],[1750,294],[2000,320],[2500,380],[3000,433],[4000,535],[5000,593]];
/* UPC Table 610.3: water supply fixture units [private, public]; a fixture with hot and cold puts 3/4 of its total on each */
const UFU = {wc:[2.5,2.5], wcft:[2.5,2.5], wcfv:[5,5], wcfvb:[5,5], ur:[4,4], lav:[1,1], shr:[2,2], bt:[4,4], ks:[1.5,1.5], ss:[1.5,3],
  dw:[1.5,1.5], wm:[4,4], lt:[1.5,1.5], bd:[1,1], df:[0.5,0.5], cf:[1.5,1.5]};
function demandLps(fu, curve){
  if(!(fu>0)) return 0;
  const T = curve==='valve' ? DEMAND_VALVE : curve==='tank_u' ? DEMAND_TANK_U : DEMAND_TANK;
  for(let i=1;i<T.length;i++){ if(fu<=T[i][0]){ const a=T[i-1], b=T[i]; return (a[1]+(fu-a[0])/(b[0]-a[0])*(b[1]-a[1]))*GPM; } }
  // past the table: continue the last slope (the table ends at 5000 wsfu)
  const a=T[T.length-2], b=T[T.length-1]; return (b[1]+(fu-b[0])*(b[1]-a[1])/(b[0]-a[0]))*GPM;
}

/* Fixtures. q = IPC Table 604.3 flow rate (gpm), p = flow pressure (psi).
   fu = IPC Table E103.3(2) [cold, hot, total], private and public. valve: flushometer valve fixture. */
const FIX = {
  wc:    {ab:'WC',  q:3,    p:20, priv:[2.2,0,2.2],   pub:[5,0,5]},
  wcft:  {ab:'WC',  q:1.6,  p:20, priv:[2,0,2],       pub:[2,0,2]},
  wcfv:  {ab:'WC',  q:25,   p:35, priv:[6,0,6],       pub:[10,0,10], valve:1},
  wcfvb: {ab:'WC',  q:25,   p:45, priv:[6,0,6],       pub:[10,0,10], valve:1},
  ur:    {ab:'UR',  q:12,   p:25, priv:[5,0,5],       pub:[5,0,5],  valve:1},
  lav:   {ab:'LAV', q:0.8,  p:8,  priv:[0.5,0.5,0.7], pub:[1.5,1.5,2], qpub:0.4},
  shr:   {ab:'SHR', q:2.5,  p:20, priv:[1,1,1.4],     pub:[3,3,4]},
  bt:    {ab:'BT',  q:4,    p:20, priv:[1,1,1.4],     pub:[3,3,4]},
  ks:    {ab:'KS',  q:1.75, p:8,  priv:[1,1,1.4],     pub:[3,3,4]},
  ss:    {ab:'SS',  q:3,    p:8,  priv:[2.25,2.25,3], pub:[2.25,2.25,3]},
  dw:    {ab:'DW',  q:2.75, p:8,  priv:[0,1.4,1.4],   pub:[0,1.4,1.4]},
  wm:    {ab:'CWM',  q:4,    p:8,  priv:[1,1,1.4],     pub:[2.25,2.25,3], mfr:1},
  lt:    {ab:'LT',  q:4,    p:8,  priv:[1,1,1.4],     pub:[1,1,1.4]},
  bd:    {ab:'BD',  q:2,    p:20, priv:[1.5,1.5,2],   pub:[1.5,1.5,2]},
  df:    {ab:'DF',  q:0.75, p:8,  priv:[0.25,0,0.25], pub:[0.25,0,0.25]},
  cf:    {ab:'CF',  q:4,    p:8,  priv:[2.25,2.25,3], pub:[2.25,2.25,3]}
};

/* Pipe materials: bore (mm) by size, Darcy roughness (mm), Hazen-Williams C, hot water allowed */
const MAT = {
  cu:   {eps:0.0015, C:140, hot:1, sizes:[['1/2"',13.84],['3/4"',19.94],['1"',26.04],['1-1/4"',32.13],['1-1/2"',38.23],['2"',50.42],['2-1/2"',62.61],['3"',74.80],['4"',99.19],['6"',148.46]]},
  ppr:  {eps:0.007, C:150, hot:1, sizes:[['20',13.2],['25',16.6],['32',21.2],['40',26.6],['50',33.4],['63',42.0],['75',50.0],['90',60.0],['110',73.4]]},
  pex:  {eps:0.007, C:150, hot:1, sizes:[['1/2"',12.07],['3/4"',17.04],['1"',21.89],['1-1/4"',26.77],['1-1/2"',31.60],['2"',41.38]]},
  cpvc: {eps:0.0015, C:150, hot:1, sizes:[['1/2"',12.42],['3/4"',18.16],['1"',23.39],['1-1/4"',28.58],['1-1/2"',33.76],['2"',44.17]]},
  pvc:  {eps:0.0015, C:150, hot:0, sizes:[['1/2"',15.29],['3/4"',20.42],['1"',26.14],['1-1/4"',34.54],['1-1/2"',40.39],['2"',51.99],['2-1/2"',62.10],['3"',77.27],['4"',101.55],['6"',153.19]]},
  pe:   {eps:0.007, C:150, hot:0, sizes:[['25',20.4],['32',26.2],['40',32.6],['50',40.8],['63',51.4],['75',61.4],['90',73.6],['110',90.0],['160',130.8]]},
  gs:   {eps:0.15, C:120, hot:1, sizes:[['1/2"',15.80],['3/4"',20.93],['1"',26.64],['1-1/4"',35.05],['1-1/2"',40.89],['2"',52.50],['2-1/2"',62.71],['3"',77.93],['4"',102.26],['6"',154.05]]}
};
/* Long-service allowance (typical values after years of use: scale and slime on smooth pipe, rust on steel) */
const AGED = {cu:{eps:0.03,C:130}, ppr:{eps:0.02,C:140}, pex:{eps:0.02,C:140}, cpvc:{eps:0.02,C:140}, pvc:{eps:0.02,C:140}, pe:{eps:0.02,C:140}, gs:{eps:0.5,C:100}};
const rough = (mat, set) => { const k = MAT[mat] ? mat : 'cu'; return set && set.age==='aged' ? AGED[k] : MAT[k]; };
const OD2IN = {16:0.375,20:0.5,25:0.75,32:1,40:1.25,50:1.5,63:2,75:2.5,90:3,110:4,160:6};
const nomIn = p=>{ const nm=sizeName(p); if(/"$/.test(nm)){ const t=nm.replace('"',''); const [w,fr]=t.includes('-')?t.split('-'):(t.includes('/')?['0',t]:[t,'0/1']); const [a,b]=fr.split('/'); return (+w)+(+a)/(+b); } return OD2IN[+nm] ?? 0; };
const FIXMIN = {wcfv:1, wcfvb:1, ur:0.75};   // IPC Table 604.5: smallest supply of flush-valve fixtures, inches
const bore = p => { const m=MAT[p.mat]||MAT.cu; const s=m.sizes[Math.max(0,Math.min(m.sizes.length-1, p.sz|0))]; return s[1]; };
const sizeName = p => { const m=MAT[p.mat]||MAT.cu; return m.sizes[Math.max(0,Math.min(m.sizes.length-1, p.sz|0))][0]; };

/* Node types. K: loss coefficient on the inflow velocity head (typical values; use manufacturer data). */
const TYPES = {
  main:{src:1}, tank:{src:1, brk:1}, pump:{}, prv:{K:0.5},
  gate:{K:0.15}, ball:{K:0.05}, globe:{K:10}, check:{K:2.0},
  el90:{K:0.75}, el45:{K:0.4}, tee:{tee:1}, red:{},
  meter:{rated:1}, bfp:{fixed:1}, jn:{K:0}, fix:{out:1}, hose:{out:1}, heat:{rated:1, hw:1}, aav:{},
  xtank:{}, ptank:{}, tmv:{rated:1}, strn:{rated:1}, circ:{},
  drain:{}, bfly:{K:0.3}, balv:{rated:1}, sol:{rated:1}, flt:{rated:1}, soft:{rated:1}, flex:{K:0.3}, relief:{}, hammer:{}, gauge:{}
};
const DEF = {
  main:{p:300, ps:450, mm:'fixed', pt:350, pr:250, qt:5}, tank:{th:2.0, lw:0.5, hw:1.8, tl:3, tw:2}, pump:{role:'boost', mode:'curve', boost:200, head:20, out:400, p0:280, qd:1.5, pd:200, eta:60, nt:2, np:1, arr:'par', npshr:3},
  prv:{set:350, qr:1.5, fo:35, dmin:35}, check:{cp:3.5}, meter:{qr:1.75, dp:63, msz:2}, bfp:{dp:70}, heat:{qr:0.5, dp:15, req:100, hsub:'boiler', vol:150, rate:1035, qmin:0.04, qmax:0.32},
  fix:{ft:'lav', n:1, conn:'auto'}, hose:{q:0.32, req:55}, tee:{Kr:0.4, Kb:1.0},
  xtank:{cap:8, pmx:860}, ptank:{cin:280, cout:420, vol:300, qp:1.0, mrt:60}, tmv:{tm:43, qr:0.5, dp:50, tol:10}, strn:{qr:1.5, dp:15, cf:2}, circ:{h0:6, qd:0.15, hd:4, dt:5, wl:15},
  balv:{kv:2.5}, sol:{qr:1.0, dp:20}, flt:{qr:1.0, dp:30}, soft:{qr:1.0, dp:70}, relief:{set:1035}
};
const isSrc = n => !!(TYPES[n.k]||{}).src;
const METERS = [['DN15',2.5],['DN20',4.0],['DN25',6.3],['DN32',10],['DN40',16],['DN50',25]];   // ISO 4064: Q3 in m3/h, Q4 = 1.25 Q3
const meterQ3 = n => (n.msz!=null && n.msz!=='' && METERS[n.msz|0]) ? METERS[n.msz|0][1]/3.6 : num(n.qr, DEF.meter.qr);   // l/s
/* Tank: node point = bottom outlet. th height, lw/hw low/high water depth above the outlet, tl x tw plan size (m). */
function tankGeo(n){
  const th = Math.max(0.2, num(n.th, DEF.tank.th));
  let hw = Math.max(0, Math.min(th, num(n.hw, DEF.tank.hw)));
  let lw = Math.max(0, Math.min(hw, num(n.lw, DEF.tank.lw)));
  const tl = Math.max(0.1, num(n.tl, DEF.tank.tl)), tw = Math.max(0.1, num(n.tw, DEF.tank.tw));
  return {th, lw, hw, tl, tw, gross: tl*tw*th, store: tl*tw*(hw-lw), bad: num(n.lw,lw)>num(n.hw,hw)+1e-9 || num(n.hw,hw)>th+1e-9};
}

/* Pipe route, shared with the drawing: straight, or across-then-up/down ('hv') or up/down-then-across ('vh') */
// a tank's connections: the inlet at the top (float valve), the overflow from the side just below the top, the discharge and drain from the bottom
// a tank on the floor has two connections: the inlet (top, through the float valve, or high on the side) and the outlet on the side just above
// the floor; its drain valve is taken off the outlet. The overflow (OF) is part of the tank and needs no pipe.
function tankConn(p, a, b){ if(b && b.k==='tank') return 'in'; if(!a || a.k!=='tank') return null; return 'out'; }
function routeOf(p,a,b){
  const dx=b.x-a.x, dz=b.z-a.z;
  if(Math.abs(dx)<1e-6 || Math.abs(dz)<1e-6) return 'straight';
  if(p.r==='hv'||p.r==='vh') return p.r;
  return (isSrc(a) || a.k==='pump' || (Math.abs(dz)>Math.abs(dx) && b.k!=='fix')) ? 'vh' : 'hv';
}
/* 90-degree bends a pipe makes between its two symbols, as drawn: each is an elbow with its own loss */
function bendsOf(p,a,b){ if(b.k==='tank' && a.k!=='tank') return a.z > b.z+tankGeo(b).th+0.05 ? (Math.abs(b.x-a.x)>0.05?1:0) : (Math.abs(b.x-a.x)>0.05?2:0);
  return Math.abs(b.x-a.x)>0.05 && Math.abs(b.z-a.z)>0.05 ? 1 : 0; }
const axisDir = (ax,v)=>[ax, v>0?1:v<0?-1:0];
function firstDir(p,a,b){ const dx=b.x-a.x, dz=b.z-a.z, r=routeOf(p,a,b);
  if(r==='straight') return Math.abs(dx)>=Math.abs(dz) ? axisDir('x',dx) : axisDir('z',dz);
  return r==='vh' ? axisDir('z',dz) : axisDir('x',dx); }
function lastDir(p,a,b){ const dx=b.x-a.x, dz=b.z-a.z, r=routeOf(p,a,b);
  if(r==='straight') return Math.abs(dx)>=Math.abs(dz) ? axisDir('x',dx) : axisDir('z',dz);
  return r==='vh' ? axisDir('x',dx) : axisDir('z',dz); }

/* Darcy friction factor: Colebrook-White solved by iteration (laminar below Re 2300) */
function frictionF(Re, rel){
  if(!(Re>0)) return 0;
  if(Re<2300) return 64/Re;
  let f = 0.25/Math.pow(Math.log10(rel/3.7+5.74/Math.pow(Re,0.9)),2);
  for(let i=0;i<30;i++){ const x=-2*Math.log10(rel/3.7+2.51/(Re*Math.sqrt(f))); const nf=1/(x*x); if(Math.abs(nf-f)<1e-10){ f=nf; break; } f=nf; }
  return f;
}

/* Main solve. st = {set, nodes, pipes}. Returns results; never mutates st. */
/* A mixer fixture (a lavatory, sink, shower...) takes a cold pipe and a hot pipe into one symbol. The flow tree gives each
   node one feed, so the hot tap is solved as a hidden twin '<id>#h' (conn hot) and the symbol itself is the cold tap.
   A pipe drawn on from such a fixture continues its cold supply unless it is set to the hot one (p.side). */
function splitTaps(st){
  const N = new Map(st.nodes.map(n=>[n.id,n]));
  const P = (st.pipes||[]).filter(p=>N.has(p.a)&&N.has(p.b)&&p.a!==p.b);
  const isRet = p=> p.ret || p.sys==='hwr' || N.get(p.a).k==='circ' || N.get(p.b).k==='circ';
  const out = new Map(); P.forEach(p=>{ if(isRet(p)) return; if(!out.has(p.a)) out.set(p.a,[]); out.get(p.a).push(p); });
  const hasIn = new Set(P.filter(p=>!isRet(p)).map(p=>p.b));
  const mixer = n=> n.k==='fix' && n.conn!=='cold' && n.conn!=='hot';
  let M = new Set(), carry = new Map();
  for(let it=0; it<8; it++){
    const S = new Map(); carry = new Map(); const q=[];
    const add=(id,sd)=>{ if(!S.has(id)) S.set(id,new Set()); if(!S.get(id).has(sd)){ S.get(id).add(sd); q.push([id,sd]); } };
    st.nodes.forEach(n=>{ if(isSrc(n) && !hasIn.has(n.id)) add(n.id,'c'); });
    while(q.length){ const [a,sd]=q.shift(), n=N.get(a);
      for(const p of out.get(a)||[]){ let s2;
        if(n.k==='fix' && M.has(a)){ s2 = p.side==='hot' ? 'h' : 'c'; if(sd!==s2) continue; }
        else s2 = (n.k==='heat' || n.k==='tmv') ? 'h' : sd;
        if(!carry.has(p.id)) carry.set(p.id,new Set()); carry.get(p.id).add(s2); add(p.b,s2); } }
    const M2 = new Set(st.nodes.filter(n=>mixer(n) && S.has(n.id) && S.get(n.id).size>1 &&
      P.some(p=>p.b===n.id && (carry.get(p.id)||new Set()).has('h')) && P.some(p=>p.b===n.id && (carry.get(p.id)||new Set()).has('c'))).map(n=>n.id));
    if(M2.size===M.size && [...M2].every(x=>M.has(x))) break; M = M2; }
  // a single tap fed from both sides: say so plainly instead of 'loop' and 'two feeds'
  const clash = new Set(st.nodes.filter(n=>n.k==='fix' && !mixer(n) && P.some(p=>p.b===n.id && (carry.get(p.id)||new Set()).has('h')) && P.some(p=>p.b===n.id && (carry.get(p.id)||new Set()).has('c'))).map(n=>n.id));
  if(!M.size) return {st, dual:new Map(), clash};
  const dual = new Map(); const nodes = [];
  for(const n of st.nodes){ if(!M.has(n.id)){ nodes.push(n); continue; } const vid=n.id+'#h'; dual.set(n.id,vid);
    nodes.push(Object.assign({}, n, {conn:'cold'})); nodes.push(Object.assign({}, n, {id:vid, conn:'hot'})); }
  const pipes = (st.pipes||[]).map(p=>{ let q=p;
    if(dual.has(p.b) && !(carry.get(p.id)||new Set()).has('c')) q = Object.assign({}, q, {b:dual.get(p.b)});
    if(dual.has(p.a) && p.side==='hot') q = Object.assign({}, q, {a:dual.get(p.a)});
    return q; });
  return {st:Object.assign({}, st, {nodes, pipes}), dual, clash};
}
/* ---------- ring mains ----------
   A ring gives water more than one way to an outlet. The flow divides so that the pressure lost along every way round is the same.
   Fixture units are carried through the ring like the water itself: what enters each joint leaves it, and each pipe's flow is
   the code's demand for the units it carries. (The demand curve gives two half loads more than half the flow each, so ring
   pipes are sized on the safe side.) Loops are balanced together by Newton's method; pressures then follow the real flow directions.
   A pipe marked shut (p.shut) is left out, and the rest of its ring is fed the other way round. */
const PASSV = new Set(['tee','el90','el45','red','jn','gate','ball','bfly','globe','flex','strn','meter','fix','hose']);
function rings(st, skip){   // groups of pipes that lie on a loop: everything left when the bridges are taken away
  const N=new Map(st.nodes.map(n=>[n.id,n])), adj=new Map(st.nodes.map(n=>[n.id,[]])), P=st.pipes.filter(p=>N.has(p.a)&&N.has(p.b)&&p.a!==p.b&&!skip.has(p.id));
  P.forEach(p=>{ adj.get(p.a).push([p.b,p]); adj.get(p.b).push([p.a,p]); });
  const num0=new Map(), low=new Map(), bridge=new Set(); let t=0;
  for(const r of st.nodes){ if(num0.has(r.id)) continue; num0.set(r.id,++t); low.set(r.id,t); const S=[[r.id,null,0]];
    while(S.length){ const f=S[S.length-1], A=adj.get(f[0]); if(f[2]<A.length){ const [y,p]=A[f[2]++]; if(p===f[1]) continue;
        if(num0.has(y)) low.set(f[0],Math.min(low.get(f[0]),num0.get(y))); else { num0.set(y,++t); low.set(y,t); S.push([y,p,0]); } }
      else { S.pop(); if(S.length){ const u=S[S.length-1][0]; low.set(u,Math.min(low.get(u),low.get(f[0]))); if(low.get(f[0])>num0.get(u)) bridge.add(f[1].id); } } } }
  const L=P.filter(p=>!bridge.has(p.id)); if(!L.length) return []; const comp=new Map(), out=[];
  for(const p of L){ if(comp.has(p.id)) continue; const g={pipes:[],nodes:new Set()}, S=[p]; comp.set(p.id,g); while(S.length){ const q=S.pop(); g.pipes.push(q); for(const x of [q.a,q.b]){ if(g.nodes.has(x)) continue; g.nodes.add(x); for(const [,k] of adj.get(x)) if(!bridge.has(k.id)&&!comp.has(k.id)){ comp.set(k.id,g); S.push(k); } } } out.push(g); }
  return out; }
const turn = p => Object.assign({}, p, {a:p.b, b:p.a, pa:p.pb, pb:p.pa, r:p.r==='hv'?'vh':p.r==='vh'?'hv':p.r});
function solveNet(st){
  let R=solve1(st); R.st=st; const rg0=rings(st,new Set([...R.ret,...R.tmvc.keys()])); if(!rg0.length){ st.pipes.forEach(p=>{ if(p.shut) R.issues.push({lv:'warn', code:'shutno', id:p.id}); }); return R; }
  const N=new Map(st.nodes.map(n=>[n.id,n])), byId=new Map(st.pipes.map(p=>[p.id,p])), into=new Map(); st.pipes.forEach(p=>{ if(!into.has(p.b)) into.set(p.b,[]); into.get(p.b).push(p); });
  const use=[], shut=new Set(st.pipes.filter(p=>p.shut).map(p=>p.id));
  // upstream rings first, so that the way in to the next one is known
  const left=[...rg0], fedBy=x=>(into.get(x)||[]); let prog=true;
  const inRing=new Map(); rg0.forEach(g=>g.pipes.forEach(p=>inRing.set(p.id,g))); const done=new Set();
  const reachable=()=>{ const S=st.nodes.filter(n=>isSrc(n)&&!fedBy(n.id).some(p=>!inRing.has(p.id))).map(n=>n.id), ok=new Set(S), nb=new Map(); st.pipes.forEach(p=>{ if(R.ret.has(p.id)) return; const g=inRing.get(p.id); if(g&&!done.has(g)) return; const add=(a,b)=>{ if(!nb.has(a)) nb.set(a,[]); nb.get(a).push(b); }; add(p.a,p.b); if(g&&done.has(g)) add(p.b,p.a); });
    while(S.length){ const x=S.pop(); for(const y of (nb.get(x)||[])) if(!ok.has(y)){ ok.add(y); S.push(y); } } return ok; };
  while(prog && left.length){ prog=false; const ok=reachable();
    for(let i=0;i<left.length;i++){ const g=left[i], ent=[...g.nodes].filter(x=>ok.has(x)); if(!ent.length) continue; left.splice(i,1); done.add(g); prog=true;
      const odd=[...g.nodes].filter(x=>!PASSV.has(N.get(x).k) && x!==ent[0]);
      if(ent.length>1 || odd.length || (isSrc(N.get(ent[0])) && fedBy(ent[0]).some(p=>!inRing.has(p.id)))) continue;      // equipment on the ring or two ways in: left to the plain check
      g.ent=ent[0]; use.push(g); break; } }
  if(!use.length){ shut.forEach(id=>R.issues.push({lv:'warn', code:'shutno', id})); return R; }
  // a first tree: walk each ring outwards from its way in; pipes that close a loop are left out while the loads are added up
  const flip=new Set(), chord=new Set();
  for(const g of use){ const live=g.pipes.filter(p=>!shut.has(p.id)), A=new Map(); live.forEach(p=>{ for(const x of [p.a,p.b]){ if(!A.has(x)) A.set(x,[]); A.get(x).push(p); } }); g.live=live; g.ord=[g.ent]; const seen=new Set([g.ent]), tree=new Set(); g.up=new Map();
    for(let i=0;i<g.ord.length;i++) for(const p of (A.get(g.ord[i])||[])){ const y=p.a===g.ord[i]?p.b:p.a; if(seen.has(y)) continue; seen.add(y); tree.add(p.id); if(p.a!==g.ord[i]) flip.add(p.id); g.up.set(y,p); g.ord.push(y); }
    g.ch=live.filter(p=>!tree.has(p.id)&&seen.has(p.a)); g.ch.forEach(p=>chord.add(p.id)); }
  const base=st.pipes.filter(p=>!shut.has(p.id)&&!chord.has(p.id)).map(p=>flip.has(p.id)?turn(p):p);
  let S1=Object.assign({},st,{pipes:base}); R=solve1(S1); const set=R.set, dv=Number.isFinite(+set.div)&&+set.div>0?+set.div:1, extra=new Map();
  if(chord.size){ const curve=R.curve2;
    for(const g of use){ if(!g.ch.length) continue; const hot=!!R.hot.get(g.ent)||N.get(g.ent).k==='heat', a=x=>R.agg.get(x)||{fu:0,fm:0,cont:0}, F=x=>hot?a(x).fu:a(x).fm;
      const kid=new Map(); g.up.forEach((p,y)=>{ const u=p.a===y?p.b:p.a; if(!kid.has(u)) kid.set(u,[]); kid.get(u).push(y); });
      const load=new Map(); g.ord.forEach(x=>{ if(x===g.ent) return; let f0=F(x), c0=a(x).cont; (kid.get(x)||[]).forEach(y=>{ f0-=F(y); c0-=a(y).cont; }); load.set(x,[Math.max(0,f0),Math.max(0,c0)]); });
      let FU=0, CT=0; load.forEach(v=>{ FU+=v[0]; CT+=v[1]; }); const s=FU>0?demandLps(FU,curve)*dv/FU:0, tot=FU*s+CT; if(!(tot>0)) continue; const phi=FU*s/tot, w0=x=>{ const v=load.get(x); return v?v[0]*s+v[1]:0; };
      const flow=w=>{ const v=Math.abs(w); return (phi>0?demandLps(v*phi/s,curve)*dv:0)+(1-phi)*v; };
      const t=hot?(R.hotT.get(g.ent)??set.th):set.tc, wt=water(t), idx=new Map(g.live.map((p,i)=>[p.id,i]));
      // one item's loss is carried by one of the pipes at it (an item in line has the same flow on both sides)
      const onP=new Map(); g.ord.forEach(x=>{ const p=g.up.get(x); if(p) onP.set(p.id,x); });
      const E1=g.live.map(p=>{ const A=N.get(p.a), B=N.get(p.b), d=bore(p)/1000, ar=Math.PI*d*d/4, l=((p.l!=null&&p.l!==''&&Number.isFinite(+p.l)&&+p.l>=0)?+p.l:Math.abs(A.x-B.x)+Math.abs(A.z-B.z))+Math.max(0,+p.xl||0), n=onP.has(p.id)?N.get(onP.get(p.id)):null, ty=n?(TYPES[n.k]||{}):{}, K=(set.bend!=='off'?bendsOf(p,A,B)*TYPES.el90.K:0)+(ty.K?num(n.K,ty.K):0), ru=rough(p.mat,set);
        return w=>{ const q=flow(w); if(!(q>1e-9)) return 0; const v=q/1000/ar, hv=wt.rho*v*v/2; let h = set.method==='hw' ? 10.67*l*Math.pow(q/1000,1.852)/(Math.pow(ru.C,1.852)*Math.pow(d,4.8704))*wt.rho*G : frictionF(v*d/wt.nu, ru.eps/1000/d)*(l/d)*hv; h+=K*hv;
          if(n&&n.k==='meter'){ const qr=meterQ3(n); if(qr>0) h+=1000*num(n.dp,DEF.meter.dp)*Math.pow(q/qr,2); } if(n&&n.k==='strn') h+=1000*num(n.dp,DEF.strn.dp)*Math.pow(q/Math.max(0.01,num(n.qr,DEF.strn.qr)),2)*Math.max(1,num(n.cf,DEF.strn.cf));
          return Math.sign(w)*h/1000; }; });
      // starting flows: down the tree; loops: each closing pipe with the tree path between its ends
      const W=new Float64Array(g.live.length), sub=new Map(); [...g.ord].reverse().forEach(x=>{ const v=w0(x)+(kid.get(x)||[]).reduce((q,y)=>q+sub.get(y),0); sub.set(x,v); const p=g.up.get(x); if(p) W[idx.get(p.id)]= p.b===x ? v : -v; });
      const path=x=>{ const r=[]; while(g.up.has(x)){ const p=g.up.get(x); r.push([idx.get(p.id), p.b===x?1:-1]); x=p.b===x?p.a:p.b; } return r; };
      const L=g.ch.map(c=>{ const m=new Map([[idx.get(c.id),1]]); path(c.a).forEach(([i,z])=>m.set(i,(m.get(i)||0)+z)); path(c.b).forEach(([i,z])=>m.set(i,(m.get(i)||0)-z)); return [...m].filter(x=>x[1]); });
      const n=L.length, err=w=>L.map(c=>c.reduce((q,[i,z])=>q+z*E1[i](w[i]),0)), size=e=>Math.sqrt(e.reduce((q,x)=>q+x*x,0)); let e=err(W), it=0;
      for(; it<120 && Math.max(...e.map(Math.abs))>1e-7; it++){ const eps=Math.max(1e-7,tot*1e-6), D=g.live.map((_,i)=>Math.max(1e-9,(E1[i](W[i]+eps)-E1[i](W[i]-eps))/(2*eps)));
        const M=L.map((c,j)=>{ const mc=new Map(c), r=L.map(b=>b.reduce((q,[i,z])=>q+(mc.has(i)?mc.get(i)*z*D[i]:0),0)); r.push(-e[j]); return r; });
        for(let j=0;j<n;j++){ let k=j; for(let i=j+1;i<n;i++) if(Math.abs(M[i][j])>Math.abs(M[k][j])) k=i; [M[j],M[k]]=[M[k],M[j]]; const pv=M[j][j]||1e-12; for(let i=j+1;i<n;i++){ const f=M[i][j]/pv; if(f) for(let c=j;c<=n;c++) M[i][c]-=f*M[j][c]; } }
        const X=new Array(n).fill(0); for(let j=n-1;j>=0;j--){ let v=M[j][n]; for(let c=j+1;c<n;c++) v-=M[j][c]*X[c]; X[j]=v/(M[j][j]||1e-12); }
        const s0=size(e); let k=1, W2, e2; for(let h=0;h<30;h++){ W2=Float64Array.from(W); L.forEach((c,j)=>c.forEach(([i,z])=>W2[i]+=k*z*X[j])); e2=err(W2); if(size(e2)<s0) break; k/=2; } if(!(size(e2)<s0)) break; W.set(W2); e=e2; }
      g.err=Math.max(...e.map(Math.abs)); g.iter=it;
      // heads fall along the flow: they give every pipe its direction, and each joint its main feed (the larger flow in)
      const H=new Map([[g.ent,0]]), rank=new Map(g.ord.map((x,i)=>[x,i])); g.ord.forEach(x=>{ const p=g.up.get(x); if(!p) return; const u=p.a===x?p.b:p.a, i=idx.get(p.id); H.set(x,H.get(u)-(p.b===x?1:-1)*E1[i](W[i])); });
      const tiny=tot*1e-7, best=new Map(); g.live.forEach((p,i)=>{ let fwd = Math.abs(W[i])>tiny ? W[i]>0 : Math.abs(H.get(p.a)-H.get(p.b))>1e-6 ? H.get(p.a)>H.get(p.b) : rank.get(p.a)<rank.get(p.b); if(fwd) flip.delete(p.id); else flip.add(p.id); const y=fwd?p.b:p.a, w=Math.abs(W[i]); if(y!==g.ent && (!best.has(y)||w>best.get(y)[1])) best.set(y,[p.id,w]);
        extra.set(p.id,{fu:phi>0?w*phi/s:0, cont:(1-phi)*w, q:flow(w), err:g.err}); });
      g.live.forEach(p=>{ const y=flip.has(p.id)?p.a:p.b; if(!best.has(y)||best.get(y)[0]!==p.id) extra.get(p.id).close=1; }); }
    const st2=st.pipes.filter(p=>!shut.has(p.id)).map(p=>{ const q=flip.has(p.id)?turn(p):p, x=extra.get(p.id); return x ? Object.assign({},q,{_lp:x,_c:x.close?1:0}) : q; }).filter(p=>!(chord.has(p.id)&&!extra.has(p.id)));
    S1=Object.assign({},st,{pipes:st2}); R=solve1(S1); }
  // loops without any demand, and shut pipes, still appear in the results with no flow
  for(const p of st.pipes) if(!R.pipes.has(p.id) && (shut.has(p.id)||chord.has(p.id))){ const A=N.get(p.a), B=N.get(p.b), l=Math.abs(A.x-B.x)+Math.abs(A.z-B.z), L0=(p.l!=null&&p.l!==''&&Number.isFinite(+p.l))?+p.l:l; R.pipes.set(p.id,{id:p.id,fu:0,cont:0,q:0,v:0,re:0,f:0,dp:0,dpDW:0,dpHW:0,d:bore(p),l:L0,le:L0+Math.max(0,+p.xl||0),lauto:l,t:set.tc,vmax:set.vc,sys:'cw',ring:1}); }
  for(const id of shut) if(!use.some(g=>g.pipes.some(p=>p.id===id))) R.issues.push({lv:'warn', code:'shutno', id});
  use.forEach(g=>g.pipes.forEach(p=>{ const r=R.pipes.get(p.id); if(r){ r.ring=1; const x=extra.get(p.id); if(x) r.rerr=x.err; } }));
  R.st=S1; R.rev=flip; R.rings=use.map(g=>({pipes:g.pipes.map(p=>p.id), loops:g.ch.length, err:g.err||0, iter:g.iter||0, ent:g.ent})); return R; }
function solve(st0){
  const sp = splitTaps(st0), R = solveNet(sp.st); R.dual = sp.dual;
  if(sp.clash.size){ const pb=new Map((st0.pipes||[]).map(p=>[p.id,p.b]));
    for(let i=R.issues.length-1;i>=0;i--){ const x=R.issues[i]; if((x.code==='twofeed' && sp.clash.has(x.id)) || (x.code==='loop' && sp.clash.has(pb.get(x.id))) || (x.code==='nohottap' && sp.clash.has(x.id))) R.issues.splice(i,1); }
    sp.clash.forEach(id=>R.issues.push({lv:'warn', code:'tapclash', id})); }
  for(const [id,vid] of sp.dual){ const c=R.nodes.get(id), h=R.nodes.get(vid); if(c && h) c.hotTap = h; }
  return R;
}
function solve1(st){
  const set = Object.assign({method:'dw', occ:'priv', curve:'auto', tc:15, th:55, vc:2.4, vh:1.5, vhh:0.9, pmax:552, div:1, age:'new', bend:'on'}, st.set||{});
  const N = new Map(st.nodes.map(n=>[n.id,n]));
  const allP = st.pipes.filter(p=>N.has(p.a)&&N.has(p.b)&&p.a!==p.b);
  // hot-water return: pipes marked as return, pipes touching a circulating pump, and the pipes that continue them
  const retS = new Set(allP.filter(p=>p.ret || p.sys==='hwr' || N.get(p.a).k==='circ' || N.get(p.b).k==='circ').map(p=>p.id));
  for(let it=0; it<50; it++){ let ch=false;
    for(const p of allP){ if(retS.has(p.id)) continue;
      const ins = allP.filter(q=>q.b===p.a);
      if(ins.length && ins.every(q=>retS.has(q.id)) && !isSrc(N.get(p.a))){ retS.add(p.id); ch=true; } }
    if(!ch) break; }
  // a mixing valve has two inlets: a pipe from the cold side into a TMV that also has a hot feed is its cold inlet,
  // kept out of the flow tree (each node has one feed there) and solved on its own with the cold share of the mix
  const tmvC = new Map();   // pipe id -> TMV id
  { const hr = new Set(st.nodes.filter(n=>n.k==='heat').map(n=>n.id)), q=[...hr];
    while(q.length){ const x=q.shift(); for(const p of allP){ if(p.a===x && !retS.has(p.id) && !hr.has(p.b)){ hr.add(p.b); q.push(p.b); } } }
    for(const t of st.nodes){ if(t.k!=='tmv') continue;
      // the water decides which inlet is which; the CW/HW connection only settles it when the water cannot (a wrong connection is flagged)
      const ins = allP.filter(p=>p.b===t.id && !retS.has(p.id)); let hi = ins.filter(p=>hr.has(p.a)), ci = ins.filter(p=>!hr.has(p.a));
      if(!(hi.length && ci.length) && ins.length>1){ ci = ins.filter(p=>p.pb==='cw'); hi = ins.filter(p=>p.pb!=='cw'); }
      if(hi.length && ci.length) tmvC.set(ci[0].id, t.id); } }
  const coldOf = new Map(); st.nodes.forEach(n=>{ if(n.k==='tmv' && n.cold) coldOf.set(n.id, n.cold); });
  const coldPipe = new Map(); for(const [pid,tid] of tmvC){ const p=allP.find(x=>x.id===pid); coldPipe.set(tid,p); coldOf.set(tid,p.a); }
  const pipes = allP.filter(p=>!retS.has(p.id) && !tmvC.has(p.id)), rpipes = allP.filter(p=>retS.has(p.id));
  const suctP = new Set();
  { const inP = new Map(); pipes.forEach(p=>{ if(!inP.has(p.b)) inP.set(p.b,[]); inP.get(p.b).push(p); });
    const outN = new Map(); pipes.forEach(p=>outN.set(p.a,(outN.get(p.a)||0)+1));
    for(const pu of st.nodes){ if(pu.k!=='pump') continue; let x=pu.id, path=[];
      for(let g=0; g<40; g++){ const ins=inP.get(x)||[]; if(ins.length!==1) { path=null; break; } const fp=ins[0]; path.push(fp.id); const u=N.get(fp.a);
        if(u.k==='tank'){ break; } if(['main','pump','fix','heat'].includes(u.k)){ path=null; break; } x=u.id; }
      if(path) path.forEach(id=>suctP.add(id)); } }
  const out = new Map(), inn = new Map();
  st.nodes.forEach(n=>{ out.set(n.id,[]); inn.set(n.id,[]); });
  pipes.forEach(p=>{ out.get(p.a).push(p); inn.get(p.b).push(p); });
  const issues = [];   // {lv:'bad'|'warn'|'info', code, id, args}
  const R = {nodes:new Map(), pipes:new Map(), issues, set};

  // flow-path tree from every source: breadth first, first feed wins
  const roots = st.nodes.filter(n=>isSrc(n) && inn.get(n.id).length===0);
  const parent = new Map(), feed = new Map(), order = [], hot = new Map(), rootOf = new Map();
  const seen = new Set();
  const hotT = new Map(), warm = new Map();
  roots.forEach(r=>{ seen.add(r.id); parent.set(r.id,null); hot.set(r.id,false); rootOf.set(r.id,r.id); order.push(r.id); });
  for(let i=0;i<order.length;i++){
    const id=order[i], n=N.get(id);
    for(const p of out.get(id)){ if(p._c) continue;
      if(seen.has(p.b)){ if(rootOf.get(p.b)!==undefined && parent.get(p.b)!==id) issues.push({lv:'bad', code:'loop', id:p.id}); continue; }
      seen.add(p.b); parent.set(p.b,id); feed.set(p.b,p); rootOf.set(p.b,rootOf.get(id));
      hot.set(p.b, hot.get(id) || n.k==='heat');
      hotT.set(p.b, n.k==='heat' ? num(n.ht, set.th) : n.k==='tmv' ? num(n.tm, DEF.tmv.tm) : hotT.get(id));
      warm.set(p.b, n.k==='tmv' || (!!warm.get(id) && n.k!=='heat'));
      order.push(p.b);
    }
  }
  if(!roots.length && st.nodes.length) issues.push({lv:'bad', code:'nosrc'});
  const retOnly = new Set(); rpipes.forEach(p=>{ [p.a,p.b].forEach(x=>{ if(!seen.has(x)) retOnly.add(x); }); });
  st.nodes.forEach(n=>{ if(!seen.has(n.id) && !isSrc(n) && !retOnly.has(n.id)) issues.push({lv:'bad', code:'unreached', id:n.id}); });
  st.nodes.forEach(n=>{ if(inn.get(n.id).filter(p=>!p._c).length>1) issues.push({lv:'warn', code:'twofeed', id:n.id}); });
  st.nodes.forEach(n=>{ if(isSrc(n) && n.k==='main' && inn.get(n.id).length) issues.push({lv:'warn', code:'mainfed', id:n.id}); });

  // supply curve: flushometer valves present => valve column, unless forced
  const anyHeater = st.nodes.some(n=>n.k==='heat' && seen.has(n.id));
  let curve = set.curve;
  if(curve==='auto') curve = st.nodes.some(n=>n.k==='fix' && (FIX[n.ft]||{}).valve) ? 'valve' : 'tank';
  R.curve = curve; R.hotT = hotT; const UPC = set.code==='upc'; R.code = UPC ? 'upc' : 'ipc';
  if(UPC && curve==='tank') curve = 'tank_u'; R.curve2 = curve;

  // which fixture-unit column each fixture adds
  const fuOf = n=>{
    const f = FIX[n.ft]||FIX.lav, qty = Math.max(0, num(n.n,1));
    let row = set.occ==='pub' ? f.pub : f.priv;
    if(set.code==='upc'){ const tot=(UFU[n.ft]||UFU.lav)[set.occ==='pub'?1:0], hc=f.priv[0]>0, hh=f.priv[1]>0;
      row = [hc ? (hh ? 0.75*tot : tot) : 0, hh ? (hc ? 0.75*tot : tot) : 0, tot]; }
    let conn = n.conn||'auto'; if(conn==='mix') conn='auto';
    if(conn==='auto') conn = hot.get(n.id) ? 'hot' : (anyHeater ? 'cold' : 'both');
    const v = conn==='hot' ? row[1] : conn==='cold' ? row[0] : row[2];
    // fm: share in a pipe that carries both hot and cold water. IPC Appendix E uses the total column there,
    // so the hot side of a fixture adds (total - cold) on top of its cold side.
    const vm = conn==='hot' ? Math.max(0, row[2]-row[0]) : v;
    return {fu:v*qty, fm:vm*qty, conn};
  };
  const fixFlow = n=>{ const f=FIX[n.ft]||FIX.lav; const g = (set.occ==='pub' && f.qpub) ? f.qpub : f.q; return (+n.qo>0 ? +n.qo : g*GPM); };
  // UPC 608.1: 15 psi residual at every fixture; flush valves keep their higher (manufacturer) pressure
  const fixReq  = n=>{ const f=FIX[n.ft]||FIX.lav; return (n.req!=null && n.req!=='' && Number.isFinite(+n.req)) ? +n.req : (UPC && !f.valve ? 15*PSI : f.p*PSI); };

  // downstream totals (post-order over the tree)
  const kids = new Map(order.map(id=>[id,[]]));
  order.forEach(id=>{ const pa=parent.get(id); if(pa!=null) kids.get(pa).push(id); });
  const div0 = Number.isFinite(+set.div) && +set.div>0 ? +set.div : 1;
  let agg = new Map(); const tmvCold = new Map(), tmvInfo = new Map();
  const tmvTin = id => hot.get(id) ? (hotT.get(id) ?? set.th) : set.tc;
  for(let pass=0; pass<2; pass++){ agg = new Map();
  for(let i=order.length-1;i>=0;i--){
    const id=order[i], n=N.get(id); let fu=0, fm=0, cont=pass ? (tmvCold.get(id)||0) : 0, qmax=0, nfix=0;
    if(n.k==='fix'){ const r=fuOf(n); fu+=r.fu; fm+=r.fm; qmax=Math.max(qmax, fixFlow(n)); nfix+=Math.max(0,num(n.n,1)); }
    if(n.k==='hose'){ cont+=Math.max(0,+n.q||0); }
    for(const c of kids.get(id)){ const a=agg.get(c); fu+=a.fu; fm+=a.fm; cont+=a.cont; qmax=Math.max(qmax,a.qmax); nfix+=a.nfix; }
    agg.set(id,{fu,fm,cont,qmax,nfix});
    // a tank separates the systems: pipes before it carry its fill rate, not the demand after it
    if(n.k==='tank' && parent.get(id)!=null){
      const fp = feed.get(id), man = fp && fp.q!=null && fp.q!=='' && Number.isFinite(+fp.q) && +fp.q>=0;
      const fill = man ? +fp.q : Math.max(demandLps(fm, curve)*div0 + cont, qmax);
      agg.set(id,{fu:0, fm:0, cont:fill, qmax:0, nfix, tankFill:fill});
    }
    // mixing valve: hot inlet carries the hot share of the mixed flow, the cold inlet the rest
    if(n.k==='tmv'){
      const qmix = Math.max(demandLps(fu, curve)*div0 + cont, qmax), tin = tmvTin(id), tm = num(n.tm, DEF.tmv.tm);
      const fh = tin > set.tc+0.1 ? Math.max(0, Math.min(1, (tm-set.tc)/(tin-set.tc))) : 1;
      tmvInfo.set(id, {qmix, fh, tin, tm});
      const cn = coldOf.get(id);
      if(pass===0 && cn && N.has(cn) && seen.has(cn) && cn!==id) tmvCold.set(cn, (tmvCold.get(cn)||0) + (1-fh)*qmix);
      agg.set(id,{fu:0, fm:0, cont:fh*qmix, qmax:0, nfix});
    }
  }
  if(!tmvCold.size) break; }

  // pipe flows, velocities and friction
  const div = Number.isFinite(+set.div) && +set.div>0 ? +set.div : 1;
  for(const p of pipes){
    const r = {id:p.id};
    const onTree = feed.get(p.b)===p;
    const a = onTree ? agg.get(p.b) : {fu:0,fm:0,cont:0,qmax:0,nfix:0};
    const hotPipe = hot.get(p.b) || N.get(p.b).k==='heat';      // carries hot water only (or feeds a heater)
    r.fu = hotPipe ? a.fu : a.fm; r.cont = a.cont;
    let q = demandLps(r.fu, curve)*div + a.cont;
    q = Math.max(q, a.qmax);                     // never less than the largest single outlet it serves
    if(p.q!=null && p.q!=='' && Number.isFinite(+p.q) && +p.q>=0){ q=+p.q; r.manual=true; }
    if(!onTree) q = 0;
    if(p._lp){ q = p._lp.q; r.fu = p._lp.fu; r.cont = p._lp.cont; r.manual = false; }   // on a ring: the balanced share
    r.q = q; r.hot = !!hot.get(p.a) || N.get(p.a).k==='heat'; r.warm = !!warm.get(p.b) && N.get(p.a).k!=='heat';
    const a1 = N.get(p.a); const t = r.hot ? (a1.k==='heat' ? num(a1.ht, set.th) : a1.k==='tmv' ? num(a1.tm, DEF.tmv.tm) : (hotT.get(p.a) ?? set.th)) : set.tc; const w = water(t); r.t=t;
    const d = bore(p)/1000, A = Math.PI*d*d/4;
    r.d = d*1000; r.v = A>0 ? q/1000/A : 0;
    const a0=N.get(p.a), b0=N.get(p.b);
    r.lauto = Math.abs(b0.x-a0.x)+Math.abs(b0.z-a0.z);
    if(b0.k==='tank'){ const zt=b0.z+tankGeo(b0).th; r.lauto = Math.abs(b0.x-a0.x) + (a0.z < zt+0.3 ? (zt+0.3-a0.z)+0.3 : a0.z-zt); }   // the inlet enters at the top
    r.l = (p.l!=null && p.l!=='' && Number.isFinite(+p.l) && +p.l>=0) ? +p.l : r.lauto;
    r.le = r.l + Math.max(0, +p.xl||0);
    r.re = r.v*d/w.nu;
    r.f = frictionF(r.re, rough(p.mat,set).eps/1000/d);
    const hfDW = r.f*(r.le/d)*r.v*r.v/(2*G);                                         // m
    const C = rough(p.mat,set).C, Qm = q/1000;
    const hfHW = q>0 ? 10.67*r.le*Math.pow(Qm,1.852)/(Math.pow(C,1.852)*Math.pow(d,4.8704)) : 0;  // m (SI form)
    r.dpDW = hfDW*w.rho*G/1000; r.dpHW = hfHW*w.rho*G/1000;
    r.dp = set.method==='hw' ? r.dpHW : r.dpDW;
    const mat = MAT[p.mat]||MAT.cu;
    r.vmax = r.hot ? (p.mat==='cu' && t>60 ? set.vhh : set.vh) : set.vc;
    if(suctP.has(p.id)) { r.vmax = Math.min(r.vmax, 1.5); r.suct = true; }   // pump suction from a tank: kept slow for NPSH
    if(q>0 && r.v>r.vmax+1e-9) issues.push({lv:'warn', code:'vel', id:p.id});
    if(q>0 && r.re>=2300 && r.re<4000) issues.push({lv:'info', code:'transition', id:p.id});
    if(r.hot && !mat.hot) issues.push({lv:'bad', code:'hotmat', id:p.id});
    if(r.hot && t>=82) issues.push({lv:'warn', code:'hotT', id:p.id});
    if(p.l!=null && p.l!=='' && +p.l < Math.abs(b0.z-a0.z)-0.01) issues.push({lv:'warn', code:'short', id:p.id});
    R.pipes.set(p.id, r);
  }

  // losses where each pipe leaves its start node: tee run/branch, change of size, tank outlet (typical K, Crane TP-410 style)
  const exitDp = new Map();
  for(const id of order){
    const n = N.get(id), fp = feed.get(id), fin = fp ? R.pipes.get(fp.id) : null;
    const outs = (out.get(id)||[]).filter(p=>feed.get(p.b)===p);
    if(!outs.length) continue;
    const din = fp ? lastDir(fp, N.get(fp.a), n) : null;
    const res0 = {exits:[]};
    for(const p of outs){
      const r = R.pipes.get(p.id), rho = water(r.t).rho, hv = rho*r.v*r.v/2/1000; let dp = 0; const ex = {pipe:p.id, parts:[]};
      if(n.k==='tee'){
        const d1 = firstDir(p, n, N.get(p.b));
        const kind = (din && d1[0]===din[0] && d1[1]===din[1]) ? 'run' : 'branch';
        const K = kind==='run' ? num(n.Kr, DEF.tee.Kr) : num(n.Kb, DEF.tee.Kb);
        ex.kind = kind; ex.parts.push([kind, K, K*hv]); dp += K*hv;
      }
      if(n.k==='tank'){ ex.parts.push(['entr', 0.5, 0.5*hv]); dp += 0.5*hv; }
      r.bends = bendsOf(p, n, N.get(p.b));
      if(r.bends && set.bend!=='off'){ const K = r.bends*TYPES.el90.K; ex.parts.push(['bend', K, K*hv]); dp += K*hv; }
      if(fin && n.k!=='tank' && n.k!=='main' && n.k!=='pump'){
        const a = fin.d, b = r.d;
        if(b < a-0.05){ const be=b/a, K=0.5*(1-be*be); ex.parts.push(['contr', K, K*hv]); dp += K*hv; }
        else if(b > a+0.05){ const be=a/b, K=Math.pow(1-be*be,2), vs=r.q/1000/(Math.PI*Math.pow(a/1000,2)/4), h2=rho*vs*vs/2/1000; ex.parts.push(['expan', K, K*h2]); dp += K*h2; }
      }
      ex.dp = dp; exitDp.set(p.id, dp); r.exitDp = dp; r.exitKind = ex.kind; res0.exits.push(ex);
    }
    // size label: inlet × run × branches (tee), inlet × outlet (size change), inlet (elbows, valves)
    const nm = pp => sizeName(pp);
    if(fp){
      if(n.k==='tee'){ const run=res0.exits.filter(e=>e.kind==='run').map(e=>nm(st.pipes.find(q=>q.id===e.pipe))); const br=res0.exits.filter(e=>e.kind==='branch').map(e=>nm(st.pipes.find(q=>q.id===e.pipe)));
        res0.size = [nm(fp), ...(run.length?run:['—']), ...br].join(' × '); }
      else if(outs.length===1 && Math.abs(R.pipes.get(outs[0].id).d - fin.d)>0.05) res0.size = nm(fp)+' × '+nm(outs[0]);
      else res0.size = nm(fp);
    }
    R.exits = R.exits || new Map(); R.exits.set(id, res0);
  }

  // pressures: residual (design flow) and static (no flow), from each source down the tree
  for(const id of order){
    const n = N.get(id), ty = TYPES[n.k]||{}, pr = parent.get(id), res = {id, hot:!!hot.get(id)};
    if(pr==null){
      if(n.k==='main'){
        let qo=0; for(const pp of out.get(id)){ const r2=R.pipes.get(pp.id); if(r2) qo+=r2.q; }
        res.qout = qo;
        if((n.mm||'fixed')==='test'){   // hydrant flow test: P = Ps - (Ps - Pr)(Q/Qt)^1.85 (NFPA 291 method)
          const Ps=num(n.pt,DEF.main.pt), Pr=Math.min(Ps,num(n.pr,DEF.main.pr)), Qt=Math.max(0.01,num(n.qt,DEF.main.qt));
          res.p = Ps - (Ps-Pr)*Math.pow(qo/Qt,1.85);
          if(qo > Qt*1.5) issues.push({lv:'warn', code:'mainext', id});
          res.ps = Math.max(Ps, num(n.ps, DEF.main.ps));
        } else { res.p = num(n.p, DEF.main.p); res.ps = Math.max(res.p, num(n.ps, DEF.main.ps)); if(n.p==null || n.p==='') issues.push({lv:'info', code:'mainp', id}); }
      }
      else { const t = tankGeo(n), g0 = gamma(set.tc); res.p = g0*t.lw; res.ps = g0*t.hw; res.tank = t; }
      R.nodes.set(id,res); continue;
    }
    const up = R.nodes.get(pr), pp = feed.get(id), pr0 = R.pipes.get(pp.id), a0 = N.get(pr);
    const g = gamma(pr0.t), lift = g*(a0.z-n.z);
    const vh = (pr0.t!=null) ? water(pr0.t).rho*pr0.v*pr0.v/2/1000 : 0;   // velocity head, kPa
    let lossFit = 0;
    if(ty.K) lossFit = num(n.K, ty.K)*vh;
    if(n.k==='meter'){ const qr=meterQ3(n); res.q3=qr; lossFit = qr>0 ? num(n.dp,DEF.meter.dp)*Math.pow(pr0.q/qr,2) : 0;
      if(pr0.q > qr*1.25+1e-9) issues.push({lv:'bad', code:'meterq4', id}); else if(pr0.q > qr+1e-9) issues.push({lv:'warn', code:'meterq3', id}); }
    if(n.k==='check' && pr0.q>0) lossFit += Math.max(0, num(n.cp, DEF.check.cp));   // opening (cracking) pressure
    if(n.k==='heat'){ const qr = (n.hsub==='hwu') ? num(n.qmax,DEF.heat.qmax) : num(n.qr,DEF.heat.qr);
      lossFit = qr>0 ? num(n.dp, n.hsub==='hwu'?70:DEF.heat.dp)*Math.pow(pr0.q/qr,2) : 0; }
    if(n.k==='bfp'){ lossFit = pr0.q>0 ? num(n.dp,DEF.bfp.dp) : 0; }
    if(n.k==='balv'){ const kv=Math.max(0.01,num(n.kv,DEF.balv.kv)); lossFit = 100*Math.pow(pr0.q*3.6/kv,2); }        // dp(bar) = (Q m3/h / Kv)^2
    if(n.k==='sol'||n.k==='flt'||n.k==='soft'){ const D=DEF[n.k], qr=Math.max(0.01,num(n.qr,D.qr)); lossFit = num(n.dp,D.dp)*Math.pow(pr0.q/qr,2);
      if(pr0.q > qr*1.001) issues.push({lv:'warn', code:'ratedq', id}); }
    if(n.k==='strn'){ const qr=Math.max(0.01,num(n.qr,DEF.strn.qr)); res.clean = num(n.dp,DEF.strn.dp)*Math.pow(pr0.q/qr,2); lossFit = res.clean*Math.max(1,num(n.cf,DEF.strn.cf));
      if(pr0.q > qr*1.001) issues.push({lv:'warn', code:'strncap', id}); }
    if(n.k==='tmv'){ const ti=tmvInfo.get(id)||{qmix:pr0.q, fh:1, tin:set.th, tm:DEF.tmv.tm}, qr=Math.max(0.01,num(n.qr,DEF.tmv.qr));
      Object.assign(res, {qmix:ti.qmix, fh:ti.fh, tin:ti.tin, tm:ti.tm, qhot:pr0.q}); lossFit = num(n.dp,DEF.tmv.dp)*Math.pow(ti.qmix/qr,2);
      if(!hot.get(id)) issues.push({lv:'warn', code:'tmvnohot', id});
      else if(ti.tin < ti.tm+3) issues.push({lv:'warn', code:'tmvhot', id});
      if(ti.qmix > qr*1.001) issues.push({lv:'warn', code:'tmvcap', id}); }
    res.pin = up.p - (exitDp.get(pp.id)||0) + lift - pr0.dp;          // at the inlet, before the fitting
    res.psin = up.ps + lift;
    let p = res.pin - lossFit, ps = res.psin;
    res.fit = lossFit;
    if(n.k==='tank'){
      const t = tankGeo(n), gt = gamma(set.tc);
      res.fill = p - gt*t.th; res.fills = ps - gt*t.th;     // at the inlet valve, at the top of the tank
      if(res.fill < 0) issues.push({lv:'bad', code:'tankfill', id, a:{q:pr0.q.toFixed(2), p:(-res.fill).toFixed(1), v:(pr0.v||0).toFixed(2)}});
      p = gt*t.lw; ps = gt*t.hw; res.tank = t;
    }
    if(n.k==='pump'){
      const m = n.mode||'boost'; let bs = null;          // bs: pressure added with no flow, for the static check
      // pump set: nt pumps, np of them on duty together (the rest standby), duty pumps in parallel (flows add) or series (pressures add)
      const np0 = Math.max(1, Math.round(num(n.np, 1))), nt = Math.max(1, Math.min(6, Math.round(num(n.nt, np0)))), np = Math.min(np0, nt);
      const ser = n.arr==='ser' && np>1, qEach = ser ? pr0.q : pr0.q/np;
      res.nt = nt; res.ns = nt-np; res.ser = ser;
      if(nt===np) issues.push({lv:'info', code:'nostandby', id});
      if(m==='head') res.boost = num(n.head, DEF.pump.head)*g;
      else if(m==='out'){ const t=num(n.out, DEF.pump.out); res.boost = Math.max(0, t-p); bs = Math.max(0, t-ps); if(t<p-0.01) issues.push({lv:'info', code:'pumpidle', id}); }
      else if(m==='curve'){   // P = P0 - (P0 - Pd)(Q/Qd)^2 for each duty pump
        const P0=num(n.p0,DEF.pump.p0), Pd=Math.min(P0,num(n.pd,DEF.pump.pd)), Qd=Math.max(0.01,num(n.qd,DEF.pump.qd));
        const one = P0 - (P0-Pd)*Math.pow(qEach/Qd,2);
        res.boost = ser ? np*one : one; bs = ser ? np*P0 : P0;
        res.qmaxp = Pd<P0 ? Qd*Math.sqrt(P0/(P0-Pd))*(ser?1:np) : Infinity;
        if(res.boost <= 0) issues.push({lv:'bad', code:'pumpcap', id});
        else if(qEach > Qd*1.2) issues.push({lv:'warn', code:'pumpright', id});
      }
      else res.boost = num(n.boost, DEF.pump.boost);
      if(res.boost<0) res.boost = 0;
      if(bs==null) bs = res.boost;
      if(p < 0) issues.push({lv:'warn', code:'suction', id});
      res.suction = p; res.qEach = qEach; res.np = np; res.bs = bs;
      // suction head available: NPSHa = (Patm + p_suction - p_vapour)/(rho g) - velocity head is small and ignored
      res.npsha = (PATM + p - pvap(pr0.t))/g;
      const npr = num(n.npshr, DEF.pump.npshr);
      // the suction side, back to the tank or main it draws from: fastest pipe, and for a tank the static head and the losses
      let sv=0, spipe=null, src=null; for(let x=id, g2=0; g2<200; g2++){ const fp=feed.get(x); if(!fp) break; const rr=R.pipes.get(fp.id); if(rr && rr.v>sv){ sv=rr.v; spipe=fp.id; }
        x=fp.a; const u=N.get(x); if(['tank','main','pump'].includes(u.k)){ src=u; break; } }
      res.svel = sv; res.spipe = spipe;
      const npa = {r:npr.toFixed(1), v:sv.toFixed(2), pipe: spipe ? '@'+spipe : ''};
      if(src && src.k==='tank'){ const tg=tankGeo(src), stH = src.z + tg.lw - n.z;
        Object.assign(npa, {lift: stH<0, atm:(PATM/g).toFixed(2), st:Math.abs(stH).toFixed(2), loss:Math.max(0, stH - p/g).toFixed(2), vap:(pvap(pr0.t)/g).toFixed(2)}); }
      if(pr0.q>0 && res.npsha < npr + 0.5) issues.push({lv:'bad', code: npa.atm ? (npa.lift ? 'npshl' : 'npsht') : 'npsh', id, a:npa});
      else if(pr0.q>0 && sv > 1.5 && !(spipe && suctP.has(spipe))) issues.push({lv:'info', code:'suctvel', id, a:npa});   // usual design limit for pump suction pipes
      const eta = Math.max(5, Math.min(95, num(n.eta, DEF.pump.eta)))/100;
      res.kwH = pr0.q/1000*res.boost; res.kw = res.kwH/eta;   // l/s x kPa / 1000 = kW
      res.hEach = ser ? res.boost/np : res.boost; res.kwEach = qEach/1000*res.hEach/eta;
      p += res.boost; ps += bs;
    }
    if(n.k==='prv'){
      const s = num(n.set, DEF.prv.set), qr = Math.max(0.01, num(n.qr, DEF.prv.qr)), fo = Math.max(0, num(n.fo, DEF.prv.fo)), dmin = Math.max(0, num(n.dmin, DEF.prv.dmin));
      const target = s - fo*Math.min(pr0.q/qr, 2);         // outlet falls off as the flow rises
      res.target = target; res.reg = p >= target + dmin;
      if(!res.reg && pr0.q>0) issues.push({lv:'info', code:'prvopen', id});
      if(pr0.q > qr*1.001) issues.push({lv:'warn', code:'prvcap', id});
      p = Math.min(p, target); ps = Math.min(ps, s);
    }
    if(n.k==='ptank'){
      const D=DEF.ptank, cin=num(n.cin,D.cin), cout=num(n.cout,D.cout), V=Math.max(1,num(n.vol,D.vol)), pc=num(n.pc, cin-14);
      let x=pr; while(x!=null && N.get(x).k!=='pump' && N.get(x).k!=='tank') x=parent.get(x); const pu = x!=null && N.get(x).k==='pump' ? N.get(x) : null;
      let qp = num(n.qp, NaN); if(!Number.isFinite(qp)) qp = pu && (pu.mode||DEF.pump.mode)==='curve' ? num(pu.qd,DEF.pump.qd) : D.qp;
      if(pu && pu.mode==='out'){   // constant-pressure (VFD) set: a small side vessel against cycling at low flow, pre-charged below the set pressure
        res.vfd = true; res.pset = num(pu.out,DEF.pump.out); res.pc = num(n.pc, 0.9*res.pset); res.pump = p;
        if(num(n.pc,NaN) > res.pset) issues.push({lv:'warn', code:'ptpre', id});
        res.p = p; res.ps = ps; R.nodes.set(id,res); continue; }
      const Pp=Math.min(pc,cin)+PATM, Pi=cin+PATM, Po=cout+PATM;
      res.dd = cout>cin ? V*Pp*(1/Pi-1/Po) : 0;                 // drawdown, litres (Boyle's law)
      res.run = qp>0 ? res.dd/qp : null; res.cyc = res.dd>0 ? 3600*qp/(4*res.dd) : null; res.qp = qp; res.pc = pc; res.cin=cin; res.cout=cout; res.pump = p;
      if(cout<=cin) issues.push({lv:'bad', code:'ptorder', id});
      if(pc>cin+0.01) issues.push({lv:'warn', code:'ptpre', id});
      if(res.run!=null && res.run < num(n.mrt,D.mrt)) issues.push({lv:'warn', code:'ptrun', id, a:{s:res.run.toFixed(0)}});
      if(p < cin-0.01) issues.push({lv:'warn', code:'ptlow', id});
      if(ps < cout-0.01) issues.push({lv:'bad', code:'ptcut', id});
      p = Math.min(p, cin); ps = Math.min(ps, cout);
    }
    res.p = p; res.ps = ps;
    R.nodes.set(id,res);
  }

  // pump role: which pumps feed outlets directly, which fill a tank
  { const direct=new Set(), fills=new Set();
    const upPump = id=>{ for(let x=parent.get(id); x!=null; x=parent.get(x)){ const u=N.get(x); if(u.k==='tank') return null; if(u.k==='pump') return u.id; } return null; };
    for(const n of st.nodes){ if(!seen.has(n.id)) continue; if(['fix','hose','heat'].includes(n.k)){ const u=upPump(n.id); if(u) direct.add(u); } if(n.k==='tank'){ const u=upPump(n.id); if(u) fills.add(u); } }
    for(const n of st.nodes){ if(n.k!=='pump' || !seen.has(n.id)) continue; const role=n.role||'boost';
      if(role==='lift' && (direct.has(n.id) || !fills.has(n.id))) issues.push({lv:'warn', code:'liftnotank', id:n.id});
      if(role==='boost' && fills.has(n.id) && !direct.has(n.id)) issues.push({lv:'info', code:'boosttank', id:n.id}); } }
  // checks at outlets, plus negative pressure anywhere
  const closedOf = id=>{ let x = parent.get(id); while(x!=null){ const u=N.get(x); if(['check','bfp','prv'].includes(u.k)) return u.id; x=parent.get(x); } return null; };
  const xtC = new Set(st.nodes.filter(n=>n.k==='xtank' && seen.has(n.id)).map(n=>closedOf(n.id)).filter(Boolean));
  let crit = null; const PVAC = pvap(set.tc) - PATM; R.pvac = PVAC;   // gauge pressure at which water boils: nothing can go lower
  for(const id of order){
    const n=N.get(id), r=R.nodes.get(id); if(!r) continue;
    const par = parent.get(id), rpar = par!=null ? R.nodes.get(par) : null;
    if(rpar && (rpar.vac || rpar.vacd) && N.get(par).k!=='tank' && N.get(par).k!=='pump') r.vacd = true;   // downstream of a point already below vapour pressure
    if(r.p < PVAC && n.k!=='tank' && !r.vacd){ r.vac = true;
      let vm=0, vp=null; for(let x=id, g2=0; g2<200; g2++){ const fp=feed.get(x); if(!fp) break; const rr=R.pipes.get(fp.id); if(rr && rr.v>vm){ vm=rr.v; vp=fp.id; } x=fp.a; const u=N.get(x); if(['tank','main','pump'].includes(u.k)) break; }
      issues.push({lv:'bad', code:'vacuum', id, a:{v:vm.toFixed(2), pipe: vp ? '@'+vp : ''}}); }
    else if(r.p < -0.01 && n.k!=='tank' && !r.vacd && !r.vac){ r.neg = true;   // report the first point of each sub-atmospheric run; outlets are counted as short already
      if(!(rpar && (rpar.neg || rpar.vac || rpar.vacd) && N.get(par).k!=='pump' && N.get(par).k!=='tank') && n.k!=='fix' && n.k!=='hose') issues.push({lv:'bad', code:'neg', id}); }
    // an outlet above the water in the gravity tank that feeds it can never get water from it
    if(n.k==='fix' || n.k==='hose'){ for(let x=parent.get(id); x!=null; x=parent.get(x)){ const u=N.get(x); if(u.k==='pump' || u.k==='main') break;
      if(u.k==='tank'){ const lvl = u.z + tankGeo(u).lw; if(n.z > lvl + 0.05) issues.push({lv:'bad', code:'abovetank', id, a:{tank:'@'+u.id, d:(n.z-lvl).toFixed(2)}}); break; } } }
    let req = null;
    if(n.k==='fix') req = fixReq(n);
    if(n.k==='hose') req = num(n.req, DEF.hose.req);
    if(n.k==='heat') req = num(n.req, DEF.heat.req);
    if(req!=null){
      r.req = req; r.margin = r.p - req;
      if(n.k==='fix'){ r.q = fixFlow(n); r.fuc = fuOf(n); r.qact = r.p>0 ? r.q*Math.sqrt(r.p/req) : 0; }
      if(r.margin < -0.01) issues.push({lv:'bad', code:'low', id});
      if(!crit || r.margin < R.nodes.get(crit).margin) crit = id;
    }
    if((n.k==='fix'||n.k==='hose'||n.k==='heat') && r.ps > set.pmax+0.01) issues.push({lv:'warn', code:'high', id});
    if(n.k==='heat'){
      const rate = num(n.rate, DEF.heat.rate); r.rate = rate;
      if(r.ps > rate) issues.push({lv:'bad', code:'heatrate', id});
      // a check valve, backflow preventer or PRV upstream makes the supply closed: IPC 607.3.2 thermal expansion control
      const closed = closedOf(id);
      r.closed = closed; r.xcov = !!(closed && xtC.has(closed)); if(closed && n.hsub!=='hwu' && !r.xcov) issues.push({lv:'warn', code:'expansion', id});
      const fp2 = feed.get(id), q2 = fp2 ? (R.pipes.get(fp2.id)||{}).q||0 : 0; r.qh = q2;
      if(n.hsub==='hwu'){
        const qmin=num(n.qmin,DEF.heat.qmin), qmax=num(n.qmax,DEF.heat.qmax), a=agg.get(id)||{};
        if(q2 > qmax*1.001) issues.push({lv:'warn', code:'hwumax', id});
        let smallest = Infinity; for(const fx of st.nodes){ if(fx.k!=='fix'||!hot.get(fx.id)) continue; let y=fx.id; while(y!=null&&y!==id) y=parent.get(y); if(y===id) smallest=Math.min(smallest,fixFlow(fx)); }
        r.qsmall = smallest; if(smallest < qmin) issues.push({lv:'warn', code:'hwumin', id});
      }
    }
  }
  for(const n of st.nodes){ if(n.k!=='xtank') continue; const r=R.nodes.get(n.id); if(!r) continue;
    const C = closedOf(n.id), D=DEF.xtank, rc = water(set.tc).rho; r.closed = C;
    if(!C){ issues.push({lv:'info', code:'xopen', id:n.id}); continue; }
    let sv=0, vs=0;   // sum of Vs (rho_c/rho_h - 1) over the storage heaters behind the same closing device
    for(const h of st.nodes){ if(h.k!=='heat' || h.hsub==='hwu' || !seen.has(h.id) || closedOf(h.id)!==C) continue; const V=num(h.vol,DEF.heat.vol); vs+=V; sv += V*(rc/water(num(h.ht,set.th)).rho - 1); }
    const pc = num(n.pc, r.ps), pmx = num(n.pmx, D.pmx), P1 = pc+PATM, P2 = pmx+PATM;
    r.vs = vs; r.pc = pc; r.pmx = pmx; r.cap = num(n.cap, D.cap);
    r.vreq = P2>P1 ? sv/(1-P1/P2) : Infinity;
    if(r.ps >= pmx) issues.push({lv:'bad', code:'xpmax', id:n.id});
    else if(vs>0 && r.cap < r.vreq) issues.push({lv:'warn', code:'xsmall', id:n.id, a:{v:r.vreq.toFixed(1)}});
    if(n.pc!=null && n.pc!=='' && Math.abs(pc-r.ps)>35) issues.push({lv:'info', code:'xpre', id:n.id});
  }
  for(const n of st.nodes){ if(n.k!=='relief') continue; const r=R.nodes.get(n.id); if(!r) continue;
    r.set = num(n.set, DEF.relief.set);
    if(r.ps > r.set*0.9) issues.push({lv:'warn', code:'reliefclose', id:n.id});
    const C = closedOf(n.id); for(const x of st.nodes){ if(x.k==='xtank' && C && closedOf(x.id)===C && num(x.pmx,DEF.xtank.pmx) >= r.set) issues.push({lv:'warn', code:'xrelief', id:x.id}); }
  }
  const fricAt = (p, q, t)=>{ const w=water(t), d=bore(p)/1000, A=Math.PI*d*d/4, a0=N.get(p.a), b0=N.get(p.b);
    const lauto=Math.abs(b0.x-a0.x)+Math.abs(b0.z-a0.z), l=(p.l!=null&&p.l!==''&&Number.isFinite(+p.l)&&+p.l>=0)?+p.l:lauto, le=l+Math.max(0,+p.xl||0);
    const v=A>0?q/1000/A:0, re=v*d/w.nu, f=frictionF(re,rough(p.mat,set).eps/1000/d), C=rough(p.mat,set).C;
    const dpDW=f*(le/d)*v*v/(2*G)*w.rho*G/1000, dpHW=q>0?10.67*le*Math.pow(q/1000,1.852)/(Math.pow(C,1.852)*Math.pow(d,4.8704))*w.rho*G/1000:0;
    return {id:p.id, q, t, d:d*1000, v, re, f, l, lauto, le, dpDW, dpHW, dp: set.method==='hw'?dpHW:dpDW}; };
  for(const n of st.nodes){ if(n.k!=='tmv') continue; const r=R.nodes.get(n.id); if(!r) continue;
    const cn = coldOf.get(n.id), c = cn && R.nodes.get(cn); r.pcold = c ? c.p : null;
    if(!c){ if(seen.has(n.id)) issues.push({lv:'warn', code:'tmvcold', id:n.id}); continue; }
    const cp = coldPipe.get(n.id);
    if(cp){ const ti=tmvInfo.get(n.id)||{qmix:0,fh:1}, rc=fricAt(cp, Math.max(0,(1-ti.fh)*ti.qmix), set.tc), w=water(set.tc), a0=N.get(cp.a);
      rc.hot=false; rc.fu=0; rc.cont=rc.q; rc.vmax=set.vc; rc.tmvc=true; R.pipes.set(cp.id, rc);
      if(rc.q>0 && rc.v>rc.vmax+1e-9) issues.push({lv:'warn', code:'vel', id:cp.id});
      r.pcold = c.p - rc.dp - (n.z-a0.z)*w.rho*G/1000; r.coldPiped = true; }
    const hi = Math.max(r.pin, r.pcold); r.imb = hi>0 ? Math.abs(r.pin-c.p)/hi*100 : 0;
    r.imb = hi>0 ? Math.abs(r.pin-r.pcold)/hi*100 : 0;
    if(r.imb > num(n.tol, DEF.tmv.tol)) issues.push({lv:'warn', code:'tmvbal', id:n.id, a:{x:r.imb.toFixed(0)}});
  }
  for(const n of st.nodes){ if(n.k!=='tank') continue; const r=R.nodes.get(n.id); if(!r||!r.tank) continue;
    let qo=0; for(const pp of out.get(n.id)){ const pr2=R.pipes.get(pp.id); if(pr2) qo+=pr2.q; }
    r.qout=qo; r.lasts = qo>0 ? r.tank.store*1000/qo/60 : null;     // minutes from high to low water at peak demand
    if(r.tank.bad) issues.push({lv:'warn', code:'tanklv', id:n.id});
  }
  // high points where air collects: the pipe rises into a fitting and every way out falls again; needs an air vent
  // neighbours along the pipework, supply and hot-water return alike
  const rIn = new Map(); rpipes.forEach(p=>{ if(!rIn.has(p.b)) rIn.set(p.b, p.a); });
  const closeP = pipes.filter(p=>p._c);   // the pipes that close a ring join two joints as well
  const waysOut = id=>[...(kids.get(id)||[]), ...rpipes.filter(p=>p.a===id).map(p=>p.b), ...closeP.filter(p=>p.a===id||p.b===id).map(p=>p.a===id?p.b:p.a)];
  const fromOf = id=> parent.get(id) ?? rIn.get(id) ?? null;
  const nbrs = id=>{ const f=fromOf(id); return f==null ? waysOut(id) : [f, ...waysOut(id)]; };
  const allIds = [...order, ...[...retOnly].filter(x=>N.has(x))];
  const LEAFX = new Set(['fix','hose','aav','tank','relief','drain','gauge','hammer','xtank','ptank']);
  const VENTS = new Set(['fix','hose','aav','tank','relief']);
  // high points (air traps): the pipe rises into a point and every way along the level run falls again
  const ventRun = new Set();
  for(const id of allIds){ const n=N.get(id); if(isSrc(n)||LEAFX.has(n.k)||ventRun.has(id)) continue;
    const f=fromOf(id); if(f==null || n.z - N.get(f).z < 0.15) continue;
    if(!waysOut(id).length) continue;
    let vented=false, rises=false; const run=new Set([id]), stack=[id];
    while(stack.length && !vented && !rises){ const x=stack.pop();
      for(const c of nbrs(x)){ if(run.has(c) || c===f) continue; const cn=N.get(c);
        if(cn.z > n.z+0.05){ rises=true; break; }
        if(Math.abs(cn.z-n.z)<=0.3 && VENTS.has(cn.k)){ vented=true; break; }
        if(Math.abs(cn.z-n.z)<=0.05){ run.add(c); stack.push(c); } } }
    run.forEach(x=>ventRun.add(x));
    if(vented || rises) continue;
    const isHot = hot.get(id) || retOnly.has(id) || n.k==='heat';
    issues.push(isHot ? {lv:'warn', code:'airtrap', id} : {lv:'info', code:'novent', id});
  }
  // drain points: the base of each riser, and low points the water cannot run out of
  const STOPD = new Set(['check','bfp','pump','prv','heat','main','tank','circ']);
  const drainRun = new Set();
  for(const id of allIds){ const n=N.get(id); if(isSrc(n)||LEAFX.has(n.k)||STOPD.has(n.k)||drainRun.has(id)) continue;
    const outs=waysOut(id); if(!outs.length) continue;
    const f=fromOf(id), riserBase = outs.some(c=>N.get(c).z >= n.z+3) && (f==null || N.get(f).z >= n.z-0.05), dip = f!=null && N.get(f).z >= n.z+0.15 && outs.every(c=>N.get(c).z >= n.z-0.05);
    if(!riserBase && !dip) continue;
    let drained=false, lower=false; const run=new Set([id]), stack=[id];
    while(stack.length && !drained){ const x=stack.pop();
      for(const c of nbrs(x)){ if(run.has(c)) continue; const cn=N.get(c);
        if(cn.k==='drain' && cn.z <= n.z+0.3 && cn.z >= n.z-1.5){ drained=true; break; }
        if(dip && !riserBase && (cn.k==='fix'||cn.k==='hose') && Math.abs(cn.z-n.z)<=0.3){ drained=true; break; }
        if(cn.z < n.z-0.05 && !LEAFX.has(cn.k)) lower=true;
        if(Math.abs(cn.z-n.z)<=0.05 && !STOPD.has(cn.k)){ run.add(c); stack.push(c); } } }
    run.forEach(x=>drainRun.add(x));
    if(drained || (lower && !riserBase)) continue;
    issues.push({lv:'info', code:'nodrain', id});
  }
  // isolating valves for maintenance (IPC 606.1 and practice). A gate, ball or butterfly valve counts;
  // a backflow preventer assembly has its own shutoff valves. The search runs along the pipe until the next branch.
  const ISO = new Set(['gate','ball','bfly','bfp']);
  // a drain, vent, gauge or vessel hanging off a tee is not a branch, nor is one behind its own valve (a vessel with a ball valve under it)
  const sideOnly = c=>{ let x=c; for(let g=0; g<6; g++){ const u=N.get(x), k=kids.get(x)||[];
      if(LEAFX.has(u.k)) return !['fix','hose','tank'].includes(u.k); if(!(ISO.has(u.k) || u.k==='gauge') || k.length!==1) return false; x=k[0]; } return false; };
  const nk = id=>(kids.get(id)||[]).filter(c=>!sideOnly(c));
  const PASS = new Set(['strn','prv','soft']);    // a PRV station (valve, strainer, PRV, valve) shares its two valves
  const STOPI = new Set(['pump','meter','heat','tank']);
  const upHas = id=>{ for(let x=parent.get(id); x!=null; x=parent.get(x)){ const u=N.get(x); if(ISO.has(u.k)) return true; if(PASS.has(u.k)) continue; if(isSrc(u) || nk(x).length>1 || STOPI.has(u.k)) return false; } return false; };
  // fixtures count on the outlet side: each has its own stop (IPC 606.2)
  const downHas = (id, stops=true)=>{ let x=id, g=0; while(x!=null && g++<200){ const u=N.get(x); if(ISO.has(u.k)) return true;
      if(u.k==='fix'||u.k==='hose') return stops; if(x!==id && STOPI.has(u.k)) return false;
      const ks=nk(x); if(ks.length!==1) return false; x=ks[0]; } return false; };
  const afterHas = id=>{ const ks=nk(id); return ks.length>0 && ks.every(c=>downHas(c)); };
  const iso = (id, where)=> issues.push({lv:'info', code:'isoval', id, a:{where:'{iv_'+where+'}'}});
  for(const id of order){ const n=N.get(id);
    if(['pump','prv','strn','soft','meter'].includes(n.k)){ const i=upHas(id), o=afterHas(id); if(!i && !o) iso(id,'both'); else if(!i) iso(id,'in'); else if(!o) iso(id,'out'); }
    if(n.k==='heat' && !upHas(id)) iso(id,'heat');
    if(n.k==='tank'){ if(parent.get(id)!=null && !upHas(id)) iso(id,'tankin'); if(nk(id).length && !afterHas(id)) iso(id,'down'); }
  }
  // base of each riser: a valve on the riser itself, or just before its base
  for(const id of order){ const n=N.get(id); if(isSrc(n)||LEAFX.has(n.k)||STOPD.has(n.k)) continue;
    const f=parent.get(id); const ups=(kids.get(id)||[]).filter(c=>N.get(c).z >= n.z+3); if(!ups.length || (f!=null && N.get(f).z < n.z-0.05)) continue;
    if(ISO.has(n.k) || upHas(id) || ups.every(c=>downHas(c,false))) continue; iso(id,'riser'); }
  // every branch that leaves a riser needs its own valve, so one floor can be shut off without draining the riser
  for(const id of order){ const n=N.get(id); if(isSrc(n)||LEAFX.has(n.k)||STOPD.has(n.k)||ISO.has(n.k)) continue;
    const f=parent.get(id); if(f==null) continue; const fn=N.get(f);
    const vert = (a,b)=> Math.abs(a.x-b.x)<0.05 && Math.abs(a.z-b.z)>=1;
    const drop = c=> ['fix','hose'].includes(N.get(c).k);   // a pipe dropping straight into a tap is not a riser
    const ks=nk(id), onRiser = (vert(fn,n) && !drop(id)) || ks.some(c=>vert(n,N.get(c)) && !drop(c));
    if(!onRiser) continue;
    for(const c of ks){ const cn=N.get(c); if(Math.abs(cn.x-n.x)<0.3) continue;     // the riser itself carries on
      if(ISO.has(cn.k) || downHas(c,false)) continue;
      issues.push({lv:'info', code:'isoval', id:c, a:{where:'{iv_floor}'}}); } }
  // ---- further IPC checks ----
  // IPC 603.1: water service at least 3/4 inch
  for(const n of st.nodes){ if(n.k!=='main') continue; for(const p of pipes.filter(q=>q.a===n.id)) if(nomIn(p) < 0.75-1e-9) issues.push({lv:'warn', code:'svcsize', id:p.id}); }
  // IPC Table 604.5: minimum fixture supply sizes that the size list can fall below
  for(const n of st.nodes){ if(n.k!=='fix' || !FIXMIN[n.ft]) continue; const fp=feed.get(n.id); if(fp && nomIn(fp) < FIXMIN[n.ft]-1e-9) issues.push({lv:'warn', code:'fixsize', id:n.id, a:{min:FIXMIN[n.ft]===1?'1"':'3/4"'}}); }
  // IPC 604.9: a water hammer arrestor where quick-closing valves are used (on the branch serving them)
  const quick = n=> (n.k==='fix' && ((FIX[n.ft]||{}).valve || n.ft==='dw' || n.ft==='wm')) || n.k==='sol';
  for(const n of st.nodes){ if(!quick(n) || !seen.has(n.id)) continue; let ok=false;
    for(let x=n.id, g=0; x!=null && g<30; x=parent.get(x), g++){ if((kids.get(x)||[]).some(c=>N.get(c).k==='hammer')){ ok=true; break; } if(x!==n.id && nk(x).length>1) break; }
    if(!ok && n.k==='sol'){ let x=(kids.get(n.id)||[])[0]; for(let g=0; x!=null && g<30 && !ok; g++){ if((kids.get(x)||[]).some(c=>N.get(c).k==='hammer')) ok=true; const ks=nk(x); x = ks.length===1?ks[0]:null; } }
    if(!ok) issues.push({lv:'warn', code:'hammer', id:n.id}); }
  // IPC 606.5.5: a booster fed straight from the main has a low-pressure cutoff at 10 psi (69 kPa) suction
  for(const n of st.nodes){ if(n.k!=='pump' || (n.role||'boost')!=='boost') continue; const r=R.nodes.get(n.id); if(!r) continue;
    let x=parent.get(n.id), fromMain=false; while(x!=null){ const u=N.get(x); if(u.k==='tank') break; if(u.k==='main'){ fromMain=true; break; } x=parent.get(x); }
    r.fromMain = fromMain; if(fromMain && r.pin!=null && r.pin < 68.95) issues.push({lv:'warn', code:'lpcut', id:n.id, a:{p:r.pin.toFixed(0)}}); }
  // IPC 504.4: every storage water heater has a relief valve, set no higher than the heater's rating
  for(const n of st.nodes){ if(n.k!=='heat' || n.hsub==='hwu' || !seen.has(n.id)) continue; const rv=(kids.get(n.id)||[]).map(c=>N.get(c)).find(u=>u.k==='relief');
    if(!rv) issues.push({lv:'warn', code:'norelief', id:n.id});
    else if(num(rv.set,DEF.relief.set) > num(n.rate,DEF.heat.rate)+0.01) issues.push({lv:'warn', code:'reliefset', id:rv.id}); }
  // IPC 419.5 / 607.1.2: public hand-washing lavatories get tempered water, 43 °C at most
  const TPUB = set.code==='upc' ? 49.0 : 43.3;   // UPC 407.3: 49 °C (120 °F); IPC 419.5: tempered, 43 °C (110 °F)
  if(set.occ==='pub') for(const n of st.nodes){ if(n.k!=='fix' || n.ft!=='lav' || !hot.get(n.id)) continue; const t=hotT.get(n.id) ?? set.th; if(t > TPUB+0.05) issues.push({lv:'warn', code:'pubtemp', id:n.id, a:{t:t.toFixed(0)}}); }
  // each zone is treated as a dwelling unit: a valve where its supply enters
  for(const z of (st.zones||[])){ const inZ = u=> u.x>=z.x0-1e-6 && u.x<=z.x1+1e-6 && u.z>=z.z0-1e-6 && u.z<=z.z1+1e-6;
    for(const p of pipes){ const A=N.get(p.a), Bn=N.get(p.b); if(!A||!Bn||!seen.has(p.b)||feed.get(p.b)!==p) continue; if(inZ(A) || !inZ(Bn)) continue;
      if(ISO.has(Bn.k) || downHas(p.b,false) || (()=>{ for(let x=p.a; x!=null; x=parent.get(x)){ const u=N.get(x); if(ISO.has(u.k)) return true; if(nk(x).length>1||isSrc(u)) return false; } return false; })()) continue;
      issues.push({lv:'info', code:'isoval', id:p.b, a:{where:'{iv_zone}', zone:z.lab||'ZONE'}}); } }
  const rin = new Map(), rout = new Map(); rpipes.forEach(p=>{ rin.set(p.b,[...(rin.get(p.b)||[]),p]); rout.set(p.a,[...(rout.get(p.a)||[]),p]); });
  const circs = st.nodes.filter(n=>n.k==='circ');
  if(rpipes.length && !circs.length) issues.push({lv:'info', code:'retnopump'});
  const retDone = new Set();
  for(const c of circs){
    const D = DEF.circ, back=[], fwd=[]; let S=c.id, E0=c.id, guard=0;
    while(!seen.has(S) && rin.get(S) && guard++<200){ const p=rin.get(S)[0]; back.unshift(p); S=p.a; }
    guard=0; while(!seen.has(E0) && rout.get(E0) && guard++<200){ const p=rout.get(E0)[0]; fwd.push(p); E0=p.b; }
    const res = {id:c.id}; R.nodes.set(c.id, res);
    if(!seen.has(S) || !seen.has(E0)){ issues.push({lv:'warn', code:'retopen', id:c.id}); continue; }
    let H = N.get(E0).k==='heat' ? E0 : null;
    if(!H){ let x=S; while(x!=null && N.get(x).k!=='heat') x=parent.get(x); H=x; }
    let ok=false; for(let x=S; x!=null; x=parent.get(x)) if(x===H){ ok=true; break; }
    if(!H || !ok){ issues.push({lv:'warn', code:'retnoheat', id:c.id}); continue; }
    const inSub = id=>{ for(let x=id; x!=null; x=parent.get(x)) if(x===H) return true; return false; };
    const th = num(N.get(H).ht, set.th), dt = Math.max(1, num(c.dt, D.dt)), wl = Math.max(0, num(c.wl, D.wl));
    let Ls=0; for(const p of pipes){ const r=R.pipes.get(p.id); if(r && r.hot && inSub(p.a)) Ls += r.l; }
    const rp = [...back, ...fwd]; let Lr=0; rp.forEach(p=>{ Lr += fricAt(p,0,th).l; });
    const W = wl*(Ls+Lr), Q = W/(water(th).rho*4186*dt)*1000;   // l/s
    // loss through a valve, fitting or the heater at the circulation flow (pipe in: the one flowing into it)
    const fitAt = (nid, q, t, pin)=>{ const u=N.get(nid), ty=TYPES[u.k]||{}, w=water(t), d=pin?bore(pin)/1000:0.02, v=d>0?q/1000/(Math.PI*d*d/4):0, hv=w.rho*v*v/2/1000;
      if(u.k==='balv') return 100*Math.pow(q*3.6/Math.max(0.01,num(u.kv,DEF.balv.kv)),2);
      if(u.k==='heat'){ const qr=u.hsub==='hwu'?num(u.qmax,DEF.heat.qmax):num(u.qr,DEF.heat.qr); return qr>0 ? num(u.dp,u.hsub==='hwu'?70:DEF.heat.dp)*Math.pow(q/qr,2) : 0; }
      if(['sol','flt','soft','strn'].includes(u.k)){ const D=DEF[u.k]; return num(u.dp,D.dp)*Math.pow(q/Math.max(0.01,num(u.qr,D.qr)),2)*(u.k==='strn'?Math.max(1,num(u.cf,D.cf)):1); }
      if(u.k==='tee') return num(u.Kr,DEF.tee.Kr)*hv;
      if(ty.K!=null) return num(u.K,ty.K)*hv + (u.k==='check' ? num(u.cp,DEF.check.cp) : 0);
      return 0; };
    let dps=0, dpf=0; const sup=[]; for(let x=S; x!==H && x!=null; x=parent.get(x)){ const fp=feed.get(x); if(fp) sup.push(fp); }
    sup.forEach(p=>{ dps += fricAt(p,Q,th).dp; if(p.b!==S) dpf += fitAt(p.b,Q,th,p); });
    rp.forEach(p=>{ if(p.b!==c.id && p.b!==E0) dpf += fitAt(p.b,Q,th-dt,p); });
    if(set.bend!=='off'){ const bl=(p,t)=>{ const w=water(t), d=bore(p)/1000, v=Q/1000/(Math.PI*d*d/4); return bendsOf(p,N.get(p.a),N.get(p.b))*TYPES.el90.K*w.rho*v*v/2/1000; }; sup.forEach(p=>dpf+=bl(p,th)); rp.forEach(p=>dpf+=bl(p,th-dt)); }
    dpf += fitAt(H, Q, th, rp[rp.length-1]);    // the loop passes through the heater
    let dpr=0; rp.forEach(p=>{ const r=fricAt(p,Q,th-dt); r.ret=true; r.hot=true; r.fu=0; r.cont=Q; r.vmax=set.vh; dpr += r.dp; R.pipes.set(p.id,r); retDone.add(p.id);
      if(r.v>set.vh+1e-9) issues.push({lv:'warn', code:'vel', id:p.id}); });
    const g = gamma(th), hreq = (dps+dpr+dpf)*1.1/g;
    const h0=num(c.h0,D.h0), hd=Math.min(h0,num(c.hd,D.hd)), qd=Math.max(0.001,num(c.qd,D.qd)), hav = h0-(h0-hd)*Math.pow(Q/qd,2);
    Object.assign(res, {heater:H, S, Q, W, Ls, Lr, dps, dpr, dpf, hreq, hav, th, dt});
    if(hav < hreq) issues.push({lv:'warn', code:'circlow', id:c.id, a:{h:hreq.toFixed(2)}});
  }
  rpipes.forEach(p=>{ if(!retDone.has(p.id)){ const r=fricAt(p,0,set.th); r.ret=true; r.hot=true; r.fu=0; r.cont=0; r.vmax=set.vh; R.pipes.set(p.id,r); } });
  // IPC 607.2: at most 15.2 m (50 ft) of hot or tempered pipe from the source; water heaters and the circulated loop are sources
  { const src = new Set(st.nodes.filter(n=>n.k==='heat').map(n=>n.id));
    for(const c of circs){ const r=R.nodes.get(c.id); if(!r || r.S==null || r.heater==null) continue; for(let x=r.S; x!=null; x=parent.get(x)){ src.add(x); if(x===r.heater) break; } }
    for(const n of st.nodes){ if(!(n.k==='fix'||n.k==='hose') || !hot.get(n.id) || !seen.has(n.id)) continue; if(n.k==='fix' && n.conn==='cold') continue;
      let L=0, x=n.id, g=0; while(x!=null && !src.has(x) && g++<500){ const fp=feed.get(x); if(!fp) break; const pr=R.pipes.get(fp.id); L += pr ? pr.l : 0; x=parent.get(x); }
      const r=R.nodes.get(n.id); if(r) r.hotlen=L;
      if(L > 15.24+1e-6 && set.code!=='upc') issues.push({lv:'warn', code:'hotlen', id:n.id, a:{v:L.toFixed(1)}}); } }
  // a booster needs a pressure vessel on its discharge: fixed-speed pumps would start on every draw,
  // and even a constant-pressure (VFD) set needs a small one for low and no flow
  for(const n of st.nodes){ if(n.k!=='pump' || !seen.has(n.id) || (n.role||'boost')!=='boost') continue;
    let found=false; const q=[...(kids.get(n.id)||[])];
    while(q.length && !found){ const x=q.shift(), u=N.get(x); if(u.k==='ptank'){ found=true; break; } if(u.k==='tank' || u.k==='pump' || u.k==='fix') continue; q.push(...(kids.get(x)||[])); }
    if(!found) issues.push({lv: n.mode==='out' ? 'info' : 'warn', code: n.mode==='out' ? 'noptankv' : 'noptank', id:n.id}); }
  // a single pump needs a check valve on its discharge, or the water column runs back through it when it stops
  // (a duplex or triplex set comes with a check valve on each pump)
  for(const n of st.nodes){ if(n.k!=='pump' || !seen.has(n.id)) continue;
    const nt = Math.max(1, Math.round(num(n.nt, num(n.np, DEF.pump.nt)))); if(nt>1) continue;
    let x = n.id, ok = false;
    for(let g=0; g<12; g++){ const k = kids.get(x)||[]; if(k.length!==1) break; x = k[0]; const u=N.get(x);
      if(u.k==='check' || u.k==='bfp'){ ok=true; break; } if(u.k==='fix' || u.k==='hose' || u.k==='tank' || u.k==='heat') break; }
    if(!ok) issues.push({lv:'warn', code:'pumpcheck', id:n.id}); }
  // a fixture with hot and cold taps needs both supplies: a hot tap here needs a cold tap of the same fixture near it, and
  // where the building has hot water, a washing fixture fed cold only needs its hot tap (IPC 607.1). Tempered (mixed) feeds count as both.
  { const zoneOf = n=>(st.zones||[]).find(z=>n.x>=Math.min(z.x0,z.x1)-1e-6 && n.x<=Math.max(z.x0,z.x1)+1e-6 && n.z>=Math.min(z.z0,z.z1)-1e-6 && n.z<=Math.max(z.z0,z.z1)+1e-6);
    const fx = st.nodes.filter(n=>n.k==='fix' && seen.has(n.id));
    const side = n=> warm.get(n.id) ? 'mix' : hot.get(n.id) ? 'hot' : 'cold';
    const near = (a,b)=>{ const za=zoneOf(a), zb=zoneOf(b); return za||zb ? za===zb : (Math.abs(a.x-b.x)<=3.5 && Math.abs(a.z-b.z)<=1.5); };
    for(const n of fx){ const f=FIX[n.ft]||FIX.lav; if(!(f.priv[0]>0 && f.priv[1]>0)) continue; const sd=side(n); if(sd==='mix' || n.conn==='hot') continue;
      if(String(n.id).endsWith('#h') || (n.conn==='cold' && st.nodes.some(m=>m.id===n.id+'#h'))) continue;
      if(sd==='cold' && !anyHeater) continue;
      const want = sd==='hot' ? 'cold' : 'hot';
      if(!fx.some(m=>m!==n && m.ft===n.ft && side(m)===want && near(n,m))) issues.push({lv:'info', code: sd==='hot' ? 'nocoldtap' : 'nohottap', id:n.id}); } }
  // pipe systems: CW, HW, WW (tempered), HWR, PW (potable), NPCW (non-potable). A pipe left on Auto takes its system from the
  // hydraulics (cold, hot after a heater, warm after a TMV); PW and NPCW carry on downstream to Auto pipes (not through a heater).
  // A system you set is checked against the water the pipe really carries, and non-potable water against what it feeds.
  { const SYSK = ['cw','hw','ww','hwr','pw','npcw'], NPOK = new Set(['wc','wcft','wcfv','wcfvb','ur']);
    const pin = new Map(pipes.filter(p=>!p._c).map(p=>[p.b,p])), eff = new Map(), word = x=>({hw:'{sw_hot}', hwr:'{sw_hot}', ww:'{sw_warm}'})[x] || '{sw_cold}';
    for(const id of order){ const p=pin.get(id); if(!p) continue; const r=R.pipes.get(p.id); if(!r) continue;
      const up=pin.get(p.a), us=up?eff.get(up.id):null, a0=N.get(p.a), b0=N.get(p.b);
      const auto = r.warm ? 'ww' : r.hot ? 'hw' : 'cw';
      let sy = SYSK.includes(p.sys) && p.sys!=='hwr' ? p.sys : null; r.sysSet = !!sy;
      if(!sy) sy = (us==='npcw' || us==='pw') && auto==='cw' && a0.k!=='heat' ? us : auto;
      r.sys = sy; eff.set(p.id, sy);
      if(r.sysSet){ const actual = auto; const hotS = sy==='hw', warmS = sy==='ww', coldS = ['cw','pw','npcw'].includes(sy);
        if((hotS && actual!=='hw') || (warmS && actual!=='ww') || (coldS && actual!=='cw')) issues.push({lv:'warn', code:'sysmis', id:p.id, a:{s:sy.toUpperCase(), t:word(actual)}}); }
      if(sy==='npcw' && us && us!=='npcw' && !['bfp','tank'].includes(a0.k)) issues.push({lv:'warn', code:'npnoback', id:p.id});
      if(us==='npcw' && (sy==='cw' || sy==='pw')) issues.push({lv:'bad', code:'npcross', id:p.id});
      if(sy==='npcw' && b0.k==='fix' && !NPOK.has(b0.ft)) issues.push({lv:'warn', code:'npfix', id:p.b}); }
    for(const p of pipes){ const r=R.pipes.get(p.id); if(p._c && r && !r.sys){ const u=pin.get(p.b); r.sys=(u&&eff.get(u.id))||(r.warm?'ww':r.hot?'hw':'cw'); } }
    for(const [pid] of tmvC){ const r=R.pipes.get(pid); if(r && !r.sys) r.sys='cw'; }
    for(const p of allP){ const want = p.pb==='cw' ? 'cw' : p.pb==='hw' ? 'hw' : null; if(!want || retS.has(p.id)) continue; const r=R.pipes.get(p.id); if(!r || !r.sys) continue;
      const got = ['hw','ww','hwr'].includes(r.sys) ? 'hw' : 'cw'; if(got!==want) issues.push({lv:'warn', code:'portmis', id:p.id, a:{port:want.toUpperCase(), t: got==='hw' ? '{sw_hot}' : '{sw_cold}', node:'@'+p.b}}); }
    for(const pid of retS){ const r=R.pipes.get(pid); if(r) r.sys='hwr'; } }
  R.ret = retS; R.tmvc = tmvC;
  R.crit = crit; R.order = order; R.parent = parent; R.feed = feed; R.agg = agg; R.hot = hot; R.rootOf = rootOf;

  // what it would take to fix the critical outlet
  if(crit){
    const c = R.nodes.get(crit);
    if(c.margin < 0){
      const path = []; let x = crit; while(x!=null){ path.unshift(x); x = parent.get(x); }
      const blocker = path.slice(1).map(id=>N.get(id)).reverse().find(n=>n.k==='prv' || n.k==='tank' || (n.k==='pump' && (n.mode||'boost')==='out'));
      const root = N.get(path[0]);
      R.fix = {need:-c.margin, root:root.k, blocker: blocker ? blocker.id : null, rootId: root.id,
               head: -c.margin/gamma(R.pipes.get(feed.get(crit).id).t)};
    }
  }
  return R;
}
const num = (v,d)=> (v!==''&&v!=null&&Number.isFinite(+v)) ? +v : d;

/* friction gradient in Pa per metre at flow q (l/s), bore d (mm), temperature t */
function gradPa(q, d, mat, t, set){ if(!(q>0)) return 0; const w=water(t), D=d/1000, v=q/1000/(Math.PI*D*D/4), R=rough(mat,set);
  if(set.method==='hw') return 10.67*Math.pow(q/1000,1.852)/(Math.pow(R.C,1.852)*Math.pow(D,4.8704))*w.rho*G;
  return frictionF(v*D/w.nu, R.eps/1000/D)*w.rho*v*v/(2*D); }

/* Pipe sizing, in the order an engineer does it:
   1 smallest size inside the velocity limit, the friction-rate limit (when set) and the code's smallest sizes;
   2 upsize along the path of each short outlet, the pipe with the largest gradient first;
   3 no pipe smaller than the one it feeds (up to a tank or a pump);
   4 trim: step each pipe back down where every outlet still has its pressure. */
function autosize(st){
  const S = JSON.parse(JSON.stringify(st)), set = S.set||{}, rmax = num(set.rmax,0);
  const NM = new Map(S.nodes.map(n=>[n.id,n])), PM = new Map(S.pipes.map(p=>[p.id,p]));
  const sizes = p => (MAT[p.mat]||MAT.cu).sizes, floor = new Map();
  let R = solve(S);
  for(let round=0; round<(R.rings?4:1); round++){ if(round) R = solve(S);
  S.pipes.forEach(p=>{ const Z=sizes(p), r=R.pipes.get(p.id); if(!r) return; const A=NM.get(p.a), Bn=NM.get(p.b);
    const min = A && A.k==='main' ? 0.75 : Bn && Bn.k==='fix' ? (FIXMIN[Bn.ft]||0) : 0;
    let i=0; for(;i<Z.length-1;i++){ const d=Z[i][1]/1000; if(r.q/1000/(Math.PI*d*d/4) <= r.vmax && (!(rmax>0) || gradPa(r.q, Z[i][1], p.mat, r.t, Object.assign({method:'dw'},set)) <= rmax) && nomIn({mat:p.mat,sz:i}) >= min-1e-9) break; }
    if(round) i=Math.max(i,floor.get(p.id)||0);     // later rounds only enlarge, so it settles
    p.sz=i; floor.set(p.id,i); }); }
  const short = R => [...R.nodes.entries()].filter(([,r])=>r.margin!=null && r.margin<-0.01).sort((a,b)=>a[1].margin-b[1].margin);
  const stuck = new Set();
  for(let it=0; it<600; it++){
    R = solve(S);
    const low = short(R).filter(([id])=>!stuck.has(id)); if(!low.length) break;
    // the worst outlets first; on a large job several are treated in one pass, a pipe at most once
    const done = new Set();
    for(const [id0] of low.slice(0, Math.max(1, Math.ceil(low.length/10)))){ let x=id0, best=null;
      while(x!=null){ const fp = R.feed.get(x), q = fp && PM.get(fp.id);
        if(q){ const r=R.pipes.get(q.id), g = r.dp/Math.max(0.3, r.le||r.l||0.3); if((q.sz|0) < sizes(q).length-1 && r.dp>0.02 && (!best || g > best.g)) best={p:q,g}; } x = R.parent.get(x); }
      if(!best) stuck.add(id0);     // pipes cannot fix this outlet: it needs more head
      else if(!done.has(best.p.id)){ done.add(best.p.id); best.p.sz = (best.p.sz|0)+1; } }
  }
  const feeds = new Map(); R.feed.forEach((fp,id)=>{ if(fp) feeds.set(fp.id, R.feed.get(fp.a)); });
  const carry = p => { const f=feeds.get(p.id), u=NM.get(p.a); return f && u && u.k!=='tank' && u.k!=='pump' ? PM.get(f.id) : null; };
  for(const id of (R.order||[]).slice().reverse()){ const fp=R.feed.get(id), p=fp&&PM.get(fp.id), up=p&&carry(p); if(!up || !(R.pipes.get(p.id)||{}).q) continue;
    while(bore(up) < bore(p)-0.6 && (up.sz|0) < sizes(up).length-1 && sizes(up)[(up.sz|0)+1][1] <= bore(p)*1.12) up.sz++; }
  // a ring is one size all round, large enough to serve every outlet with any one of its pipes closed
  const ringP = new Set(); R = solve(S);
  if(R.rings){ const t1 = Date.now(), ok0 = short(R).length;
    for(const g of R.rings){ const ps=g.pipes.map(id=>PM.get(id)); ps.forEach(p=>ringP.add(p.id)); const d=Math.max(...ps.map(bore)), to=d=>ps.forEach(p=>{ const Z=sizes(p); let i=0; while(i<Z.length-1 && Z[i][1]<d*0.93) i++; p.sz=i; }); to(d);
      const step=Math.max(1,Math.ceil(ps.length/40)), good=()=>{ for(let i=0;i<ps.length;i+=step){ if(ps[i].shut) continue; ps[i].shut=1; const n=short(solve(S)).length; delete ps[i].shut; if(n>ok0) return false; } return true; };
      if(!ps.some(p=>p.shut)) for(let k=0; k<8 && Date.now()-t1<2500 && !good(); k++){ if(ps.every(p=>(p.sz|0)>=sizes(p).length-1)) break; ps.forEach(p=>{ p.sz=Math.min(sizes(p).length-1,(p.sz|0)+1); }); } }
    R = solve(S); }
  const base = short(solve(S)).length, t0 = Date.now();
  const big = S.pipes.filter(p=>!ringP.has(p.id) && (p.sz|0) > (floor.get(p.id)??99)).sort((a,b)=>bore(b)-bore(a));
  const kidsOf = new Map(); S.pipes.forEach(p=>{ const u=feeds.has(p.id)&&carry(p); if(u){ if(!kidsOf.has(u.id)) kidsOf.set(u.id,[]); kidsOf.get(u.id).push(p); } });
  for(const p of big){ while((p.sz|0) > floor.get(p.id) && Date.now()-t0 < 1200){ p.sz--;
      if((kidsOf.get(p.id)||[]).some(c=>(R.pipes.get(c.id)||{}).q>0 && bore(c) > bore(p)+0.6) || short(solve(S)).length > base){ p.sz++; break; } } }
  return S;
}

return {G, GPM, PSI, PATM, pvap, METERS, meterQ3, water, gamma, demandLps, FIX, MAT, TYPES, DEF, bore, sizeName, frictionF, solve, autosize, isSrc, tankGeo, routeOf, tankConn, AGED, rough, bendsOf, nomIn, gradPa, num:(v,d)=>num(v,d)};
})();
if(typeof module!=='undefined') module.exports = WPE;
/* ===== Professional layer: marks, critical path, system curve, design cases, compliance, take-off, files =====
   Pure functions on a drawing (st) and its solution (R): no page access, so they can be tested on their own. */
const WPP = (()=>{
const E = (typeof WPE!=='undefined') ? WPE : require('./engine.js');
const num = E.num;

/* marks: one short number for every pipe and item, counted from the source along the flow */
const PRE = {main:'M', tank:'TK', ptank:'PV', prv:'PRV', meter:'WM', bfp:'BFP', strn:'STR', soft:'WS', heat:'WH', xtank:'ET', tmv:'TMV', circ:'CP', relief:'RV', aav:'AV', drain:'DV',
  hammer:'WHA', gauge:'PG', gate:'GV', ball:'BV', bfly:'BFV', globe:'GLV', check:'CV', balv:'BLV', sol:'SV', flt:'FV', flex:'FX', hose:'HB', el90:'E', el45:'E', tee:'T', red:'R', jn:'J'};
function marks(st, R){
  const M = new Map(), c = {}, next = p => { c[p]=(c[p]||0)+1; return p+'-'+String(c[p]).padStart(2,'0'); };
  const base = id => String(id).replace(/#h$/,''), nodes = new Map(st.nodes.map(n=>[n.id,n])), pipes = new Map(st.pipes.map(p=>[p.id,p]));
  const node = id => { const n=nodes.get(base(id)); if(!n || M.has(n.id)) return; M.set(n.id, next(n.k==='pump' ? (n.role==='lift'?'TP':'BP') : n.k==='fix' ? (E.FIX[n.ft]||E.FIX.lav).ab : PRE[n.k]||'X')); };
  const pipe = p => { if(p && pipes.has(p.id) && !M.has(p.id)) M.set(p.id, next('P')); };
  (R.order||[]).forEach(id=>{ pipe(R.feed.get(id)); node(id); });
  st.pipes.forEach(pipe); st.nodes.forEach(n=>node(n.id));
  return M;
}

/* the calculation from the source (or the last open tank) to one outlet, one line per pipe:
   end = start - outlet and bend losses + level - pipe friction + (what the item at the end adds or takes) */
function pathTo(R, id){
  const N = new Map(R.st.nodes.map(n=>[n.id,n])), rows=[]; let x=id, cum=0;
  if(!R.nodes.get(id)) return null;
  while(x!=null){ const fp=R.feed.get(x); if(!fp) break; const r=R.pipes.get(fp.id), a=N.get(fp.a), b=N.get(x), ua=R.nodes.get(a.id), ub=R.nodes.get(x);
    if(!r||!ua||!ub) break;
    const exit=r.exitDp||0, lift=E.gamma(r.t)*(a.z-b.z);
    rows.unshift({pipe:fp.id, a:a.id, b:x, za:a.z, zb:b.z, r, start:ua.p, exit, lift, dp:r.dp, at:ub.pin, dev:ub.p-ub.pin, end:ub.p, le:r.le, l:r.l});
    if(a.k==='tank' || a.k==='main') break; x=a.id; }
  rows.forEach(w=>{ cum+=w.l; w.cum=cum; });
  const src = rows.length ? rows[0].a : id, o=R.nodes.get(id), s=R.nodes.get(src);
  const sum = k => rows.reduce((t,w)=>t+w[k],0);
  return {id, src, rows, start:s.p, end:o.p, req:o.req, margin:o.margin, lift:sum('lift'), dp:sum('dp'), exit:sum('exit'), dev:sum('dev'), len:cum,
    dw:rows.reduce((t,w)=>t+w.r.dpDW,0), hw:rows.reduce((t,w)=>t+w.r.dpHW,0), residual: s.p + sum('lift') - sum('dp') - sum('exit') + sum('dev') - o.p};
}

/* pump: its own curve and the system curve it works against. H(Q) = static + friction x (Q/Qduty)^2, set by the outlet that needs the most */
function pumpCurve(R, id){
  const N = new Map(R.st.nodes.map(n=>[n.id,n])), n=N.get(id), r=R.nodes.get(id), fp=R.feed.get(id); if(!n||n.k!=='pump'||!r||!fp) return null;
  const Q0=R.pipes.get(fp.id).q; if(!(Q0>0)) return null;
  const rise = (x, stop)=>{ let lift=0, root=null; while(x!=null && x!==stop){ const f=R.feed.get(x); if(!f) break; const a=N.get(f.a);
      lift += E.gamma(R.pipes.get(f.id).t)*(a.z-N.get(x).z); x=a.id; root=a; if(['tank','main','pump','prv'].includes(a.k)) break; } return {lift,root}; };
  // targets on this pump's side: outlets, tanks to fill, and the inlet of a PRV (it needs its set pressure plus the least difference)
  let best=null; const kids=new Map(); R.parent.forEach((p,c)=>{ if(p!=null){ if(!kids.has(p)) kids.set(p,[]); kids.get(p).push(c); } });
  const stack=[...(kids.get(id)||[])];
  while(stack.length){ const x=stack.pop(), b=N.get(x), rb=R.nodes.get(x); if(!rb) continue; let need=null, go=true;
    if(b.k==='tank'){ need=E.gamma(R.set.tc)*rb.tank.th; go=false; }
    else if(b.k==='prv'){ need=(rb.target??num(b.set,E.DEF.prv.set))+Math.max(0,num(b.dmin,E.DEF.prv.dmin)); go=false; }
    else if(b.k==='pump') go=false; else if(b.k==='ptank' && !rb.vfd && (kids.get(x)||[]).length) return null;
    else if(rb.req!=null) need=rb.req;
    if(need!=null && Number.isFinite(rb.pin)){ const m = rb.pin - (b.k==='heat'||b.k==='tank'?(rb.fit||0):0) - need; if(!best || m<best.m) best={x,need,m}; }
    if(go) stack.push(...(kids.get(x)||[])); }
  if(!best) return null;
  const dn=rise(best.x,id), up=rise(id,null), root=up.root&&R.nodes.get(up.root.id); if(!root) return null;
  // everything between the static head and the total needed at the duty flow is loss, and grows with the square of the flow
  const need0 = r.boost - best.m, stat = best.need - dn.lift - up.lift - root.p, fr = need0 - stat;
  const D=E.DEF.pump, mode=n.mode||D.mode, np=r.np||1, ser=!!r.ser; let curve=null;
  if(mode==='curve'){ const P0=num(n.p0,D.p0), Pd=Math.min(P0,num(n.pd,D.pd)), Qd=Math.max(0.01,num(n.qd,D.qd)); curve=Q=>{ const q=ser?Q:Q/np; return (ser?np:1)*(P0-(P0-Pd)*Math.pow(q/Qd,2)); }; }
  const sys = Q=>stat+fr*Math.pow(Q/Q0,2); let op=null;
  if(curve){ let a=0,b=Q0*6; if(curve(0)>sys(0)){ for(let i=0;i<60;i++){ const m=(a+b)/2; if(curve(m)>sys(m)) a=m; else b=m; } op=[a,curve(a)]; } }
  return {Q0, boost:r.boost, need:need0, stat, fr, sys, curve, op, target:best.x, np, ser, rho:E.gamma(R.pipes.get(fp.id).t)};
}

/* design cases: the same drawing under harder conditions */
function cases(st){
  const copy = f => { const s=JSON.parse(JSON.stringify(st)); s.set=s.set||{}; f(s); return s; }, has = k => st.nodes.some(k), out=[];
  const low = s => s.nodes.forEach(n=>{ if(n.k==='main'){ if((n.mm||'fixed')==='test'){ n.pt=num(n.pt,E.DEF.main.pt)*0.9; n.pr=num(n.pr,E.DEF.main.pr)*0.9; } else n.p=num(n.p,E.DEF.main.p)*0.9; } });
  const dem = s => { s.set.div=num(s.set.div,1)*1.2; }, age = s => { s.set.age='aged'; };
  const run = (key, s) => { const R=E.solve(s); let short=0, high=0, fast=0, vmax=0; R.nodes.forEach(r=>{ if(r.margin!=null){ if(r.margin<-0.01) short++; if(r.ps>R.set.pmax+0.01) high++; } }); R.pipes.forEach(r=>{ if(r.v>vmax) vmax=r.v; if(r.q>0&&r.v>r.vmax+1e-9) fast++; });
    const c=R.crit?R.nodes.get(R.crit):null; out.push({key, crit:R.crit, p:c?c.p:null, req:c?c.req:null, margin:c?c.margin:null, short, high, fast, vmax, bad:R.issues.filter(i=>i.lv==='bad').length, vac:!!(c&&c.p<R.pvac)}); };
  run('base', copy(()=>{}));
  if(has(n=>n.k==='main')) run('main', copy(low));
  run('dem', copy(dem));
  if((st.set||{}).age!=='aged') run('age', copy(age));
  if(has(n=>n.k==='pump' && Math.round(num(n.np,1))>1 && Math.round(num(n.nt,num(n.np,1)))<=Math.round(num(n.np,1)) && n.arr!=='ser')) run('pump', copy(s=>s.nodes.forEach(n=>{ if(n.k==='pump'){ const np=Math.round(num(n.np,1)), nt=Math.round(num(n.nt,np)); if(np>1 && nt<=np && n.arr!=='ser'){ n.np=np-1; n.nt=np-1; } } })));
  // a ring is there so that one part can be shut: try every ring pipe closed in turn and keep the worst
  const B0=E.solve(st); if(B0.rings && !st.pipes.some(p=>p.shut)){ let w=null; const outlet=new Set(st.nodes.filter(n=>['fix','hose','heat'].includes(n.k)).map(n=>n.id)); const ids=B0.rings.flatMap(g=>g.pipes), step=Math.max(1,Math.ceil(ids.length/60));
    for(let i=0;i<ids.length;i+=step){ const s=copy(s=>{ const p=s.pipes.find(p=>p.id===ids[i]); if(p) p.shut=1; }), R=E.solve(s), c=R.crit&&R.nodes.get(R.crit), un=R.issues.filter(x=>x.code==='unreached'&&outlet.has(String(x.id).replace(/#h$/,''))).length, m=un?-1e6:c?c.margin:1e9; if(!w||m<w.m) w={m,s,id:ids[i],un}; }
    if(w){ run('ring', w.s); out[out.length-1].shut=w.id; out[out.length-1].cut=w.un; } }
  run('all', copy(s=>{ low(s); dem(s); age(s); }));
  return out;
}

/* compliance table: every check the program runs, by requirement, with its clause in each code */
const RULES = [
  ['r_press','IPC 604.3','UPC 608.1',['low','neg','vacuum','abovetank'], s=>s.out],
  ['r_static','IPC 604.8','UPC 608.2',['high'], s=>s.out],
  ['r_velo','CDA','CDA',['vel','suctvel','transition'], s=>s.pipe],
  ['r_service','IPC 603.1','',['svcsize'], s=>s.k.main],
  ['r_branch','IPC T604.5','UPC T610.3',['fixsize'], s=>s.fv],
  ['r_relief','IPC 504.4','UPC 608.3',['norelief','reliefset','reliefclose'], s=>s.store],
  ['r_expan','IPC 607.3','UPC 608.3',['expansion','xsmall','xpmax','xpre','xrelief','xopen'], s=>s.store],
  ['r_hotlen','IPC 607.2','',['hotlen'], s=>s.k.heat],
  ['r_temper','IPC 419.5','UPC 407.3',['pubtemp'], s=>s.publav],
  ['r_mix','ASSE 1017','ASSE 1017',['tmvbal','tmvcold','tmvhot','tmvnohot','tmvcap'], s=>s.k.tmv],
  ['r_hotcold','IPC 607.1','UPC 601.2',['nocoldtap','nohottap','tapclash','portmis'], s=>s.k.heat],
  ['r_hammer','IPC 604.9','UPC 609.10',['hammer'], s=>s.quick],
  ['r_cross','IPC 608','UPC 603',['npcross','npnoback','npfix','sysmis'], s=>s.pipe],
  ['r_iso','IPC 606.1','UPC 606',['isoval'], s=>s.pipe],
  ['r_boost','IPC 606.5.5','',['lpcut'], s=>s.k.pump],
  ['r_pump','HI 9.6','HI 9.6',['npsh','npsht','npshl','suction','pumpcap','pumpright','pumpidle','pumpcheck','nostandby','noptank','noptankv','ptorder','ptpre','ptrun','ptlow','ptcut','liftnotank','boosttank'], s=>s.k.pump],
  ['r_tank','IPC 606.5','UPC 607',['tankfill','tanklv'], s=>s.k.tank],
  ['r_circ','ASPE','ASPE',['circlow','retopen','retnoheat','retnopump'], s=>s.k.circ||s.ret],
  ['r_equip','','',['meterq3','meterq4','prvcap','prvopen','ratedq','strncap','heatrate','hwumax','hwumin','hotmat','hotT'], s=>s.pipe],
  ['r_vent','','',['airtrap','novent','nodrain'], s=>s.pipe],
  ['r_model','','',['nosrc','unreached','loop','twofeed','mainfed','short','mainp','mainext','shutno'], ()=>true]
];
const accKey = i => i.code+'|'+(i.id||'');
function compliance(st, R, acc){
  const k={}; st.nodes.forEach(n=>k[n.k]=(k[n.k]||0)+1); acc=acc||{};
  const s={k, out:(k.fix||0)+(k.hose||0)+(k.heat||0), pipe:st.pipes.length, ret:(R.ret&&R.ret.size)||0,
    fv:st.nodes.some(n=>n.k==='fix'&&['wcfv','wcfvb','ur'].includes(n.ft)), store:st.nodes.some(n=>n.k==='heat'&&n.hsub!=='hwu'), publav:(st.set||{}).occ==='pub'&&st.nodes.some(n=>n.k==='fix'&&n.ft==='lav'),
    quick:st.nodes.some(n=>n.k==='sol'||(n.k==='fix'&&((E.FIX[n.ft]||{}).valve||n.ft==='dw'||n.ft==='wm')))};
  const upc=(st.set||{}).code==='upc', known=new Set(RULES.flatMap(r=>r[3])), rows = RULES.map(r=>({key:r[0], ref:upc?r[2]:r[1], codes:new Set(r[3]), on:!!r[4](s)}));
  rows.forEach(w=>{ w.list=R.issues.filter(i=>w.codes.has(i.code) || (w.key==='r_model' && !known.has(i.code))); });
  rows.forEach(w=>{ w.open=w.list.filter(i=>!acc[accKey(i)]); w.acc=w.list.length-w.open.length; w.ref=w.ref||'';
    w.st = w.open.some(i=>i.lv==='bad') ? 'bad' : w.open.some(i=>i.lv==='warn') ? 'warn' : w.open.length ? 'info' : w.acc ? 'acc' : w.on ? 'ok' : 'na'; });
  return rows;
}
const refOf = (code, upc) => { const r=RULES.find(r=>r[3].includes(code)); return r ? (upc?r[2]:r[1]) : ''; };

/* material take-off: pipe by system, material and size; items by kind and size. A drawn bend counts as an elbow. */
function takeoff(st, R){
  const N=new Map(st.nodes.map(n=>[n.id,n])), P=new Map(), I=new Map(), feed=new Map(); st.pipes.forEach(p=>{ if(!feed.has(p.b)) feed.set(p.b,p); });
  const add=(k,kind,sz,mat,q)=>{ if(!I.has(k)) I.set(k,{kind,sz,mat,n:0}); I.get(k).n+=q; };
  for(const p of st.pipes){ const r=R.pipes.get(p.id), sys=(r&&r.sys)||p.sys||'cw', sz=E.sizeName(p), k=[sys,p.mat,p.sz|0].join('|'); const a=N.get(p.a), b=N.get(p.b); if(!a||!b) continue;
    if(!P.has(k)) P.set(k,{sys,mat:p.mat,sz,d:E.bore(p),l:0,n:0}); const e=P.get(k); e.l+= r?r.l:Math.abs(a.x-b.x)+Math.abs(a.z-b.z); e.n++;
    const bn=E.bendsOf(p,a,b); if(bn) add('el90|'+p.mat+'|'+sz,'el90',sz,p.mat,bn); }
  for(const n of st.nodes){ const fp=feed.get(n.id) || st.pipes.find(p=>p.a===n.id), ex=R.exits&&R.exits.get(n.id), sz=(ex&&ex.size)||(fp?E.sizeName(fp):''), mat=fp?fp.mat:'';
    if(n.k==='jn') continue;
    const kind = n.k==='fix' ? 'fix:'+n.ft : n.k==='heat' ? 'heat:'+(n.hsub||'boiler') : n.k==='pump' ? 'pump:'+(n.role||'boost') : n.k, fit=['el90','el45','tee','red'].includes(n.k);
    const eq=n.k==='fix'||['main','tank','pump','ptank','heat','xtank'].includes(n.k); add([kind, eq?'':sz, fit?mat:''].join('|'), kind, eq?'':sz, fit?mat:'', n.k==='fix'?Math.max(1,num(n.n,1)):n.k==='pump'?Math.max(1,num(n.nt,num(n.np,1))):1); }
  const ord=['cw','pw','hw','ww','hwr','npcw'];
  return {pipes:[...P.values()].sort((a,b)=>ord.indexOf(a.sys)-ord.indexOf(b.sys)||a.mat.localeCompare(b.mat)||a.d-b.d), items:[...I.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.sz.localeCompare(b.sz))};
}

/* ---------- files: .xlsx (Office Open XML in a stored zip) and .dxf (R12), written here, no library ---------- */
const CRC=(()=>{ const t=new Uint32Array(256); for(let i=0;i<256;i++){ let c=i; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[i]=c>>>0; } return t; })();
const crc32=b=>{ let c=0xFFFFFFFF; for(let i=0;i<b.length;i++) c=CRC[(c^b[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; };
function zip(files){ const te=new TextEncoder(), parts=[], cd=[]; let off=0;
  const u=(n,b)=>{ const a=[]; for(let i=0;i<b;i++) a.push((n>>>(8*i))&255); return a; };
  for(const [nm,txt] of files){ const d=te.encode(txt), n=te.encode(nm), c=crc32(d), h=[...u(20,2),...u(0x0800,2),0,0,0,0,...u(0x5C21,2),...u(c,4),...u(d.length,4),...u(d.length,4),...u(n.length,2),0,0];
    parts.push(new Uint8Array([80,75,3,4,...h]),n,d); cd.push(new Uint8Array([80,75,1,2,...u(20,2),...h,...u(0,2),...u(0,2),...u(0,2),...u(0,4),...u(off,4)]),n); off+=30+n.length+d.length; }
  const cl=cd.reduce((t,x)=>t+x.length,0); const all=[...parts,...cd,new Uint8Array([80,75,5,6,0,0,0,0,...u(files.length,2),...u(files.length,2),...u(cl,4),...u(off,4),0,0])];
  const o=new Uint8Array(all.reduce((t,x)=>t+x.length,0)); let k=0; all.forEach(x=>{ o.set(x,k); k+=x.length; }); return o; }
const xe=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const col=i=>{ let s=''; i++; while(i){ const r=(i-1)%26; s=String.fromCharCode(65+r)+s; i=(i-r-1)/26; } return s; };
/* cell: text, number, null, or {v, f (formula), s (style)}; styles below */
const XS={txt:0,head:1,title:2,n0:3,n1:4,n2:5,n3:6,bold:7,ok:8,warn:9,bad:10,b1:11,b2:12,wrap:13,n4:14};
function xlsx(sheets, rtl){
  const F=[['',164,'0'],['',165,'0.0'],['',166,'0.00'],['',167,'0.000'],['',168,'0.0000']];
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="5">${F.map(x=>`<numFmt numFmtId="${x[1]}" formatCode="${x[2]}"/>`).join('')}</numFmts>`
   +`<fonts count="7"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="14"/><color rgb="FF0A62C9"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF08673A"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF9A5B00"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFC4142D"/><name val="Arial"/></font></fonts>`
   +`<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B3D74"/><bgColor indexed="64"/></patternFill></fill></fills>`
   +`<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
   +(()=>{ const X=[[0,0,0,1],[0,1,2,0,'<alignment horizontal="center" vertical="center" wrapText="1"/>'],[0,2,0,0],[164,0,0,1],[165,0,0,1],[166,0,0,1],[167,0,0,1],[0,3,0,1],[0,4,0,1],[0,5,0,1],[0,6,0,1],[165,3,0,1],[166,3,0,1],[0,0,0,1,'<alignment vertical="top" wrapText="1"/>'],[168,0,0,1]];
      return `<cellXfs count="${X.length}">${X.map(x=>`<xf numFmtId="${x[0]}" fontId="${x[1]}" fillId="${x[2]}" borderId="${x[3]}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${x[4]?` applyAlignment="1">${x[4]}</xf>`:'/>'}`).join('')}</cellXfs>`; })()
   +`<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const used=new Set(), nm=sheets.map((s,i)=>{ let t=String(s.name).replace(/[\\\/?*\[\]:']/g,' ').slice(0,31).trim()||('Sheet'+(i+1)); while(used.has(t.toLowerCase())) t=t.slice(0,28)+' '+(i+1); used.add(t.toLowerCase()); return t; });
  const sheet=s=>{ let mw=0; const body=s.rows.map((r,i)=>{ mw=Math.max(mw,r.length); return `<row r="${i+1}">${r.map((c,j)=>{ if(c==null||c==='') return ''; const o=(typeof c==='object')?c:{v:c}, ref=col(j)+(i+1), v=o.v;
      if(o.f) return `<c r="${ref}" s="${o.s??XS.n1}"><f>${xe(o.f)}</f>${Number.isFinite(v)?`<v>${v}</v>`:''}</c>`;
      if(typeof v==='number') return Number.isFinite(v)?`<c r="${ref}" s="${o.s??XS.n2}"><v>${v}</v></c>`:'';
      return `<c r="${ref}" s="${o.s??0}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`; }).join('')}</row>`; }).join('');
    const h=s.head||0; return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${rtl?' rightToLeft="1"':''} showGridLines="0">${h?`<pane ySplit="${h}" topLeftCell="A${h+1}" activePane="bottomLeft" state="frozen"/>`:''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
      +`<cols>${Array.from({length:Math.max(1,mw)},(_,j)=>`<col min="${j+1}" max="${j+1}" width="${(s.w&&s.w[j])||12}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${h&&s.rows.length>h?`<autoFilter ref="A${h}:${col(s.rows[h-1].length-1)}${s.last||s.rows.length}"/>`:''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`; };
  return zip([['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${nm.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
   ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nm.map((n,i)=>`<sheet name="${xe(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
   ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nm.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${nm.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml',styles], ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheet(s)])]);
}
/* DXF: ents = {t:'pl', l:layer, p:[[x,y]...], c:closed} | {t:'tx', l, x, y, h, s, a:'l'|'c'|'r'} | {t:'ci', l, x, y, r}; millimetres */
function dxf(ents, layers){
  const o=[], w=(c,v)=>o.push(String(c),String(v)), n=v=>(Math.round(v*1000)/1000).toString(), T=s=>[...String(s)].map(ch=>{ const u=ch.codePointAt(0); return u>126 ? (u<=0xffff?'\\U+'+u.toString(16).toUpperCase().padStart(4,'0'):'?') : u<32?' ':ch; }).join('').slice(0,250);
  let x0=1e12,y0=1e12,x1=-1e12,y1=-1e12; const ext=(x,y)=>{ x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y); };
  ents.forEach(e=>{ if(e.t==='pl') e.p.forEach(q=>ext(q[0],q[1])); else ext(e.x,e.y); }); if(x0>x1){ x0=y0=0;x1=y1=1; }
  w(0,'SECTION');w(2,'HEADER');w(9,'$ACADVER');w(1,'AC1009');w(9,'$EXTMIN');w(10,n(x0));w(20,n(y0));w(9,'$EXTMAX');w(10,n(x1));w(20,n(y1));w(0,'ENDSEC');
  w(0,'SECTION');w(2,'TABLES');w(0,'TABLE');w(2,'LTYPE');w(70,1);w(0,'LTYPE');w(2,'CONTINUOUS');w(70,0);w(3,'Solid');w(72,65);w(73,0);w(40,0);w(0,'ENDTAB');
  w(0,'TABLE');w(2,'LAYER');w(70,layers.length);layers.forEach(([l,c])=>{ w(0,'LAYER');w(2,l);w(70,0);w(62,c);w(6,'CONTINUOUS'); });w(0,'ENDTAB');w(0,'ENDSEC');
  w(0,'SECTION');w(2,'ENTITIES');
  for(const e of ents){
    if(e.t==='pl'){ if(e.p.length<2) continue; w(0,'POLYLINE');w(8,e.l);w(66,1);w(10,0);w(20,0);w(30,0);w(70,e.c?1:0); e.p.forEach(q=>{ w(0,'VERTEX');w(8,e.l);w(10,n(q[0]));w(20,n(q[1]));w(30,0); }); w(0,'SEQEND');w(8,e.l); }
    else if(e.t==='ci'){ w(0,'CIRCLE');w(8,e.l);w(10,n(e.x));w(20,n(e.y));w(30,0);w(40,n(e.r)); }
    else if(e.t==='tx'){ const s=T(e.s); if(!s.trim()) continue; const a={l:0,c:1,r:2}[e.a||'l']; w(0,'TEXT');w(8,e.l);w(10,n(e.x));w(20,n(e.y));w(30,0);w(40,n(e.h));w(1,s); if(a){ w(72,a);w(11,n(e.x));w(21,n(e.y));w(31,0); } } }
  w(0,'ENDSEC');w(0,'EOF'); return o.join('\r\n')+'\r\n'; }

return {marks, pathTo, pumpCurve, cases, compliance, refOf, accKey, takeoff, xlsx, XS, dxf, RULES};
})();
if(typeof module!=='undefined') module.exports = WPP;
/* ===== Water supply pressure: text (English / Arabic). Units and digits stay Latin. ===== */
const WPT = {
en:{
  pm_curve:'Pump curve (fixed speed)', p0:'Shut-off pressure', p0n:'Pressure at zero flow, from the pump curve. Used for the static check', qd:'Duty flow', pd:'Duty pressure', eta:'Pump efficiency',
   npshr:'NPSH required', npshrn:'From the pump curve at the duty flow',
  o_qeach:'Flow per pump', o_qmaxp:'Most flow the pumps can give', o_bs:'Added with no flow (static)', o_npsha:'NPSH available / required', o_kw:'Shaft power',
  mm:'Supply data', mm_fixed:'Fixed pressures', mm_test:'Flow test result', pt:'Static pressure at the test', ptn:'From the water authority hydrant flow test', pr:'Residual pressure', qt:'Test flow', o_qmain:'Flow taken',
  fo:'Falloff at rated flow', fon:'How far the outlet drops at the rated flow', dmin:'Minimum difference', dminn:'The inlet must exceed the outlet by this much to regulate',
  o_target:'Outlet at this flow', o_reg:'Regulating', yes:'Yes', no:'No, it is fully open',
  vol:'Storage volume', ht:'Outlet temperature', rate:'Pressure rating', raten:'Working pressure on the heater plate', qmin:'Flow to switch on', qmax:'Maximum flow', dpmax:'Loss at maximum flow',
  o_rate:'Static / rating', o_closed:'Closed by', o_qsmall:'Smallest hot tap',
  cp:'Opening pressure', cpn:'Pressure needed to open the check valve',
  msz:'Meter size', m_custom:'Other (enter the rated flow)', dpq3:'Loss at Q3', o_q3:'Permanent flow Q3', o_pctq3:'Design flow / Q3', o_fitloss:'Pressure loss',
  o_qact:'Flow delivered at this pressure',
  i_mainext:'{name}: the flow taken is far beyond the test flow, so the pressure estimate is less certain.',
  i_pumpcap:'{name}: the flow needed is more than the pump can give.', i_pumpright:'{name}: running well past its duty flow. Check the pump curve.',
  i_npsh:'{name}: NPSH available is {p} m against {r} m required: risk of cavitation. The fastest suction pipe {pipe} runs at {v} m/s.',
  i_prvcap:'{name}: the flow is above the valve’s rated flow.',
  i_heatrate:'{name}: the static pressure is above the heater’s rating. Add a pressure reducing valve before it.',
  i_expansion:'{name}: a check valve, backflow preventer or PRV upstream closes the system. IPC 607.3.2 needs a thermal expansion tank.',
  i_hwumax:'{name}: the hot water flow is above the heater’s maximum flow.', i_hwumin:'{name}: the smallest hot tap may not draw enough flow to switch the heater on.',
  i_meterq3:'{name}: the design flow is above the meter’s permanent flow Q3.', i_meterq4:'{name}: the design flow is above the meter’s overload flow Q4. Use a larger meter.',
  i_novent:'{name} is a high point where air collects. Add an air vent.',
  zTank:'Outlet level (tank bottom)', th:'Tank height', lw:'Low water level', lwn:'Above the outlet. Used for pressures at fixtures (worst case)', hw:'High water level', hwn:'Above the outlet. Used for the static check (full tank)', tl:'Tank length', tw:'Tank width',
  o_vol:'Tank volume', o_store:'Storage, low to high water', o_qout:'Peak outflow', o_last:'Lasts at peak demand', o_size:'Size', o_run:'Run', o_branch:'Branch', o_exit:'Loss leaving',
  k_run:'run', k_branch:'branch', k_contr:'smaller pipe', k_expan:'larger pipe', k_entr:'tank outlet', k_tee:'Tee', Kr:'K, run (straight through)', Kb:'K, branch (90° turn)',
  i_tanklv:'{name}: check the levels. Low water must be below high water, and high water below the tank top.',
  fx_tank:'Raise the low water level of {name} by {head} m (a higher tank, or keep it fuller), or add a booster pump after it.',
  pal:'Symbols', palHint:'Tap to add, or drag onto the drawing. Drop a fitting on a pipe to insert it.',
  g_src:'Sources', g_fit:'Valves and fittings', g_eq:'Equipment', g_fix:'Fixtures',
  k_main:'City main', k_tank:'Tank (open)', k_pump:'Pump', k_prv:'Pressure reducing valve', k_gate:'Gate valve', k_ball:'Ball valve', k_globe:'Globe valve',
  k_check:'Check valve', k_el90:'Elbow 90°', k_el45:'Elbow 45°', k_teer:'Tee, run', k_teeb:'Tee, branch', k_red:'Reducer', k_meter:'Water meter',
  k_bfp:'Backflow preventer (RPZ)', k_jn:'Junction', k_fix:'Fixture', k_hose:'Hose bibb / constant flow', k_heat:'Water heater', k_aav:'Air vent',
  f_wc:'Water closet, flush tank', f_wcft:'Water closet, flushometer tank', f_wcfv:'Water closet, flush valve (siphonic)', f_wcfvb:'Water closet, flush valve (blowout)',
  f_ur:'Urinal, flush valve', f_lav:'Lavatory', f_shr:'Shower (pressure-balance valve)', f_bt:'Bathtub (pressure-balance valve)', f_ks:'Kitchen sink',
  f_ss:'Service sink', f_dw:'Dishwasher', f_wm:'Washing machine', f_lt:'Laundry tray', f_bd:'Bidet', f_df:'Drinking fountain', f_cf:'Combination fixture',
  h_boiler:'Boiler / storage heater', h_hwu:'Instantaneous heater', h_solar:'Solar water heater',
  m_cu:'Copper, Type L', m_ppr:'PP-R, PN20', m_pex:'PEX, SDR 9', m_cpvc:'CPVC, SDR 11', m_pvc:'PVC, Sch 40 (cold only)', m_pe:'PE100, SDR 11 (cold only)', m_gs:'Galvanised steel, Sch 40',
  mode_sel:'Select / move', mode_pipe:'Draw pipe', mode_level:'Add level', mode_box:'Box select',
  undo:'Undo', redo:'Redo', del:'Delete', dup:'Duplicate', rot:'Rotate', fit:'Fit', zin:'Zoom in', zout:'Zoom out', snap:'Snap', size:'Size pipes',
  ex:'Examples', ex_pick:'Load an example…', ex1:'Direct from the main, 3 floors', ex2:'Booster pump, 7 floors', ex3:'Break tank, pump and roof tank, 8 floors', ex4:'Flat with a water heater (hot and cold)', exNew:'Empty drawing',
  sh_p:'Pressures', sh_s:'Static', sh_lab:'Pipe labels', sh_col:'Pressure columns',
  canvasHint:'Drag empty space to pan · Ctrl + wheel or pinch to zoom · double-click a symbol to rename it',
  scaleNote:'Levels and lengths are drawn to true scale', vscale:'Level (m)',
  props:'Properties', nothing:'Nothing selected. Pick a symbol, a pipe or a level line, or change the design basis below.',
  basis:'Design basis', s_method:'Friction method', s_dw:'Darcy-Weisbach (Colebrook-White)', s_hw:'Hazen-Williams',
  s_occ:'Fixture units', s_priv:'Private (dwellings)', s_pub:'Public', s_curve:'Demand curve', s_auto:'Automatic', s_tank:'Mainly flush tanks', s_valve:'Mainly flush valves',
  s_tc:'Cold water', s_th:'Hot water', s_vc:'Max velocity, cold', s_vh:'Max velocity, hot', s_vhh:'Max velocity, copper above 60 °C', s_pmax:'Max static at outlets', s_div:'Demand factor',
  s_divn:'1 uses the table as printed', floors:'Add floor levels', fl_n:'Floors', fl_h:'Floor to floor', fl_b:'Ground level', fl_go:'Add levels',
  label:'Name', x:'Horizontal position (x)', z:'Level (z)', type:'Type', qty:'Quantity', conn:'Connection', c_auto:'Automatic', c_cold:'Cold', c_hot:'Hot', c_both:'Cold and hot (one feed)',
  req:'Required pressure', reqn:'Blank uses the IPC Table 604.3 value', qo:'Outlet flow', qon:'Blank uses the IPC Table 604.3 value',
  p_min:'Main pressure, minimum', p_minn:'Lowest pressure the main gives at peak hour: used for design', p_max:'Main pressure, maximum', p_maxn:'Highest static pressure: used for the 552 kPa check',
  pm:'Pump setting', pm_boost:'Adds a fixed pressure', pm_head:'From its head', pm_out:'Holds an outlet pressure', boost:'Pressure added', head:'Pump head', outp:'Outlet pressure',
  prvset:'Set pressure', K:'Loss coefficient K', Kn:'Typical value. Use the maker’s figure where you have it.', qr:'Rated flow', dpr:'Loss at rated flow', dpf:'Loss when flowing',
  hsub:'Heater type', hreq:'Minimum inlet pressure', hreqn:'Maker’s figure', hq:'Constant flow',
  mat:'Material', sz:'Size', len:'Length', lenn:'Blank uses the drawn length', xl:'Extra length for fittings', xln:'Equivalent length not drawn as symbols', qman:'Flow',
  qmann:'Blank works it out from the fixtures downstream', route:'Route', r_hv:'Across, then up or down', r_vh:'Up or down, then across', rev:'Reverse flow direction', ins:'Insert on this pipe…',
  lvl:'Level line', o_p:'Pressure when flowing', o_ps:'Static pressure', o_req:'Required', o_marg:'Margin', o_in:'Inlet pressure', o_boost:'Pressure added', o_fill:'Pressure arriving to fill',
  o_bore:'Bore', o_q:'Flow', o_fu:'Fixture units', o_v:'Velocity', o_re:'Reynolds number', o_f:'Friction factor', o_dw:'Loss, Darcy-Weisbach', o_hw:'Loss, Hazen-Williams', o_t:'Water', o_l:'Drawn length',
  hot:'hot', cold:'cold', limit:'limit', auto:'auto', of:'of', sel_n:'items selected', align_h:'Line up across', align_v:'Line up in a column',
  r_crit:'Pressure at the critical outlet', r_req:'Needed there', r_stat:'Highest static at an outlet', r_vel:'Highest velocity',
  st_ok:'Every outlet gets its pressure and flow.', st_none:'Add a source and at least one fixture to see results.',
  st_low:'{n} outlet(s) short of pressure. The critical one, {name}, needs {need} kPa more.',
  fx_main:'Raise the minimum main pressure by {need} kPa, or add a booster pump.', fx_prv:'Raise the set pressure of {name} by {need} kPa.', fx_pump:'Raise the outlet pressure of {name} by {need} kPa.', fx_size:'Or press “Size pipes” to cut friction where it helps.',
  w_head:'Checks', i_nosrc:'There is no source. Add a city main or a tank.', i_unreached:'{name} is not connected to a source.', i_loop:'Pipe {name} closes a loop that cannot be balanced: it passes through equipment (a pump, tank, heater, check valve, PRV...) or is fed from two places. Only the first feed is used, so do not rely on these results.',
  i_twofeed:'{name} has more than one pipe feeding it. Only the first is used.', i_mainfed:'{name} has a pipe flowing into it. A city main must be a starting point.',
  i_vel:'{name}: {v} m/s is above the {max} m/s limit.', i_transition:'{name}: flow is between laminar and turbulent (Re {re}); losses are less certain.',
  i_hotmat:'{name} carries hot water but the material is for cold water only.', i_hotT:'{name}: hot water at {t} °C. Check the pipe’s rating.',
  i_short:'{name}: the length typed is shorter than the rise or fall it spans.', i_tankfill:'{name} cannot fill at {q} l/s: the pressure at its inlet would be {p} kPa below zero. The fill pipe runs at {v} m/s: enlarge it, or type a lower fill flow on the pipe into the tank.',
  i_suction:'{name} has {p} kPa at its inlet (suction lift). Check NPSH with the pump maker.', i_pumpidle:'{name} is set below its inlet pressure, so it adds nothing.',
  i_prvopen:'{name} gets less than its set pressure, so it does not regulate.', i_neg:'{name} is below atmospheric pressure ({p} kPa).',
  i_low:'{name}: {p} kPa, needs {req} kPa.', i_high:'{name}: static {p} kPa is above {max} kPa. IPC 604.8 needs a pressure reducing valve.',
  t_out:'Outlets', t_pipes:'Pipes', c_name:'Name', c_lvl:'Level', c_p:'Flowing', c_ps:'Static', c_req:'Needs', c_res:'Result', c_from:'From → to', c_sz:'Size', c_l:'Length', c_q:'Flow', c_v:'Velocity', c_dp:'Loss',
  ok:'OK', short:'Short', high:'Too high', more:'Show all {n} checks', less:'Show fewer',
  conf_new:'Clear the drawing? You can undo this.', conf_ex:'Replace the drawing with this example? You can undo this.',
  sized:'Pipes sized: smallest bore within the velocity limit, then larger where an outlet was short.',
  floorL:'Floor', gfL:'Ground', roofL:'Roof',
  nm_main:'Main', nm_meter:'Meter', nm_pump:'Pump', nm_prv:'PRV', nm_tank:'Tank', nm_roof:'Roof tank', nm_break:'Break tank', nm_heat:'Heater', nm_aav:'Air vent', nm_bfp:'RPZ', nm_riser:'Riser',
  k_xtank:'Thermal expansion tank', k_ptank:'Pressure vessel', k_tmv:'Thermostatic mixing valve', k_strn:'Strainer / filter', k_circ:'Circulating pump',
  k_bfly:'Butterfly valve', k_balv:'Balancing valve', k_sol:'Solenoid valve', k_flt:'Float valve', k_soft:'Water softener', k_flex:'Flexible connector', k_relief:'T&P relief valve', k_hammer:'Water hammer arrestor', k_gauge:'Pressure gauge',
  nm_xtank:'Expansion tank', nm_strn:'Strainer', nm_tmv:'TMV', nm_circ:'Circulating pump', nm_balv:'Balancing valve', nm_relief:'T&P valve',
  ex5:'Hot water with return loop, 3 floors',
  cap:'Tank volume', pmx:'Maximum pressure', pmxn:'Highest pressure allowed while heating, below the relief valve setting', pc:'Pre-charge', pcxn:'Air charge before filling. Blank: equal to the static pressure at the tank', pcpn:'Air charge before filling. Blank: cut-in less 14 kPa',
  cin:'Cut-in pressure', cout:'Cut-out pressure', qp:'Pump flow', qpn:'Refill rate between cut-in and cut-out. Blank: the pump duty flow', mrt:'Minimum run time', mrtn:'From the motor maker; about 60 s for small pumps',
  tm:'Mixed temperature', coldin:'Cold inlet from', coldinn:'The cold-water point that feeds the valve: its share of the flow is added there, and the pressures are compared', tol:'Allowed pressure difference',
  sdp:'Clean loss at rated flow', cf:'Clogging allowance', cfn:'Loss multiplier for a part-blocked screen: 2 designs for twice the clean loss',
  kv:'Kv', kvn:'Flow in m³/h that gives a 1 bar loss, at the chosen setting', rset:'Set pressure',
  h0:'Shut-off head', hd:'Duty head', dt:'Temperature drop', dtn:'Supply to return, usually 5 °C', wl:'Heat loss per metre', wln:'Insulated pipe about 10–15 W/m',
  ret:'Hot-water return', retn:'Return pipes carry only the circulation flow and are drawn dashed. Pipes to and from a circulating pump are return pipes automatically', no2:'No',
  n_hammer:'Place it close to quick-closing valves (flush valves, solenoid valves, washing machines). Size it from the maker’s table (PDI-WH 201).', n_gauge:'Reads the pressure here: running and static.',
  o_vs:'Heater storage behind the same valve', o_pc:'Pre-charge', o_vreq:'Volume needed', o_pump:'Pump pressure at design flow', o_dd:'Drawdown', o_prun:'Pump run time, no draw-off', o_cyc:'Most starts per hour',
  o_mix:'Mixed flow', o_hotf:'Hot share', o_pbal:'Hot / cold inlet', o_clean:'Loss when clean', o_qc:'Circulation flow', o_loss:'Heat loss', o_lhot:'Hot + return pipe length', o_hreq:'Head needed (+10 %)', o_hav:'Pump head at this flow', o_rel:'Static / set pressure',
  i_xsmall:'{name}: too small. About {v} L is needed for the heaters behind the same valve.', i_xpmax:'{name}: the static pressure is already above the maximum pressure.', i_xopen:'{name}: the supply is open (no check valve, backflow preventer or PRV before it), so it is not needed here.',
  i_xpre:'{name}: set the pre-charge to the static pressure at the tank.', i_xrelief:'{name}: the maximum pressure must stay below the relief valve setting.',
  i_ptorder:'{name}: the cut-out pressure must be above the cut-in pressure.', i_ptpre:'{name}: the pre-charge is above the cut-in pressure, so the tank stores almost nothing.', i_ptrun:'{name}: the pump runs only {s} s per cycle. Use a larger tank or a wider pressure band.',
  i_ptlow:'{name}: at the design flow the pump gives less than the cut-in pressure.', i_ptcut:'{name}: the pump cannot reach the cut-out pressure, so it never stops.',
  i_tmvbal:'{name}: the hot and cold inlet pressures differ by {x} %. Balance them, or the outlet temperature will swing.', i_tmvcold:'{name}: a mixing valve needs a cold inlet. Draw a pipe from the cold supply into it, or pick its cold inlet.',
  i_tmvhot:'{name}: the hot supply is not hotter than the mixed temperature.', i_tmvnohot:'{name}: fed with cold water. Connect it after a water heater.', i_tmvcap:'{name}: the mixed flow is above its rated flow.',
  i_strncap:'{name}: the flow is above the rated flow.', i_ratedq:'{name}: the flow is above the rated flow.', i_reliefclose:'{name}: the static pressure is within 10 % of the set pressure, so it may weep.',
  i_circlow:'{name}: too weak for the return loop, which needs {h} m.', i_retopen:'{name}: the return loop is not connected at both ends.', i_retnoheat:'{name}: the return does not come back to a water heater feeding it.', i_retnopump:'Return pipes are drawn but there is no circulating pump.',
  start:'Start', m_tut:'Guided tutorial', m_tuts:'Hands-on, about 5 minutes', m_new:'New empty drawing', m_news:'Start from a blank page', m_ex:'Open an example', m_keys:'Keyboard shortcuts', k_nudge:'Nudge the selection', k_ren:'Rename the selection',
  tu_step:'Step {i} of {n}', tu_done:'Done', tu_doit:'Your turn', tu_wait:'Not connected yet', tu_live:'{z} · now {p} (was {p0})', tu_livep:'WC now {p}',
  tu_go:'Start the tutorial', tu_later:'Not now', tu_back:'Back', tu_next:'Next', tu_skip:'Skip this step', tu_exit:'Exit', tu_keep:'Keep this drawing', tu_mine:'Back to my drawing', tu_close:'Close',
  tu_welcome:'New here? A 5-minute hands-on tutorial builds a small water supply with you, step by step. You can open it any time from Start.',
  tu_intro_h:'Welcome to PressureSimulator', tu_intro:'You will build a small water supply and watch its pressures update as you work. Each step waits until you have done it. Your current drawing is put aside and comes back at the end.',
  tu_main_h:'Add the water source', tu_main:'Drag the City main from the symbols list onto the drawing, near the bottom left. (On a phone, tap it.)',
  tu_press_h:'Set its pressure', tu_press:'The panel on the right shows the selected symbol. Type the “Main pressure, minimum”, for example 300 kPa: the lowest pressure the water authority guarantees.', eg:'e.g. {v}', m_newp:'New project', full:'Full screen workspace (Esc to return)', psrch:'Search symbols  ( / )', psrchL:'Search symbols', pnone:'No symbol matches. Try another word, an abbreviation (PRV, TMV) or the Arabic name.', conns:'Connections', connsn:'How the pipes meet this equipment. Shift + click the symbol to step through them', flip:'Flip (mirror)', cl_toast:'{name}: {lay} ({i} of {n}). Shift + click for the next', cl_tmv0:'HW left, CW below, WW right (inline)', cl_tmv1:'HW and CW on the sides, WW out the top (under-basin)', cl_tmv2:'HW and CW from below, WW out the top (wall box)', cl_heat0:'CW at the bottom, HW at the top', cl_heat1:'CW low on the side, HW high on the side', cl_heat2:'CW and HW on top', cl_bas0:'From below (angle stops)', cl_bas1:'From the wall, on the sides', cl_bas2:'From above', cl_shr0:'Valve in the wall, inlets on the sides', cl_shr1:'From below', cl_shr2:'From above', cl_tank0:'Inlet at the top, outlet on the side above the floor', cl_tank1:'Inlet high on the side, outlet on the side above the floor', i_portmis:'{name}: a {t} water pipe is on the {port} connection of {node}. Move it to the right connection.', pr_h:'Print', pr_paper:'Paper', pr_ori:'Orientation', pr_land:'Landscape', pr_port:'Portrait', pr_inc:'Include', pr_all:'Drawing, results and tables', pr_sum:'Drawing and results', pr_draw:'Drawing only', pr_view:'Drawing', pr_fit:'The whole drawing, fitted to the sheet', pr_screen:'As on screen', pr_note:'Pick the same paper in the print dialog that opens next, or save it as a PDF.', pr_go:'Print', pr_cancel:'Cancel', runHint:'Click and keep clicking: turns become elbows, a pipe gets a tee, a symbol connects · double-click or Esc to finish', tconn:'Tank connection', tconnn:'The inlet always enters at the top. A pipe to a drain is the overflow unless you set it as the tank drain.', tc_out:'Discharge (bottom)', tc_ovf:'Overflow (side, below the top)', tc_drn:'Drain (bottom)', i_noovf:'{name}: a storage tank needs an overflow, piped to an open drain (IPC 606.5.4). Draw a pipe from the tank to a drain point.', vac:'vacuum', vacw:'would be {p} kPa, below what water can reach', fx_sizefirst:'Pipes on its way run at up to {v} m/s, far above the limit: press “Size pipes” first, then check again.', i_vacuum:'{name}: the pressure would fall below the vapour pressure of water, so the pipe would run partly empty and this flow cannot be delivered. The fastest pipe on its way is {pipe} at {v} m/s: size the pipes first.', i_npsht:'{name}: NPSH available {p} m, required {r} m: the pump will cavitate. It is {atm} m of atmosphere + {st} m of water above the pump − {loss} m of suction losses − {vap} m of vapour pressure. The suction pipe {pipe} runs at {v} m/s: keep pump suction below about 1.5 m/s.', i_npshl:'{name}: NPSH available {p} m, required {r} m: the pump will cavitate. It is {atm} m of atmosphere − {st} m of suction lift (the water is below the pump) − {loss} m of suction losses − {vap} m of vapour pressure. Lower the pump or raise the tank, and keep its suction pipe {pipe} below about 1.5 m/s (now {v} m/s).', i_suctvel:'{name}: its suction pipe {pipe} runs at {v} m/s. Pump suction is usually kept below about 1.5 m/s, often one size larger than the discharge.', i_abovetank:'{name} is {d} m above the low water level of {tank}, which feeds it by gravity: it can never get water from it. Raise the tank, or feed this outlet from a booster pump.', bysys:'By system (design basis)', s_matc:'Cold water pipes', s_matn_:'New pipes take these materials from the water they carry, unless the pipe tool sets one', s_math:'Hot, warm and return pipes', s_matnp:'Non-potable pipes', same_cold:'Same as cold', s_apply:'Apply these materials to the pipes already drawn', s_applied:'{n} pipes changed', sys:'System', sys_auto:'Auto', sysn:'Auto follows the water the pipe carries. PW and NPCW carry on to the Auto pipes after it.', sy_cw:'cold water', sy_hw:'hot water', sy_ww:'warm (tempered) water', sy_hwr:'hot water return', sy_pw:'potable water', sy_npcw:'non-potable cold water', newpipes:'New pipes:', pipes_n:'pipes in the selection: change them all', keep:'keep as is', sw_cold:'cold', sw_hot:'hot', sw_warm:'warm', i_sysmis:'{name}: marked {s}, but it carries {t} water. Check the system or the connection.', i_npnoback:'{name}: potable water feeds a non-potable system here. Put a backflow preventer (RPZ) or a break tank at the change.', i_npcross:'{name}: non-potable water feeds a potable pipe. Potable and non-potable systems must not be connected.', i_npfix:'{name}: fed from non-potable water. Non-potable water is only for flushing WCs and urinals, irrigation and similar uses (IPC Chapter 13).', nm_ptank:'PV', pcvfd:'about 90 % of the set pressure', ptvfd:'Constant-pressure (VFD) pump set: this small vessel covers low and no flow so the pumps do not cycle. Cut-in and cut-out apply to fixed-speed pumps only.', i_noptank:'{name}: a fixed-speed booster needs a pressure vessel on its discharge, or it starts and stops on every draw. Add one after the pumps.', i_noptankv:'{name}: even a constant-pressure (VFD) set needs a small pressure vessel on its discharge for low and no flow. Add one after the pumps.', i_tapclash:'{name}: set to a single tap, but a cold pipe and a hot pipe both run into it. Set Taps to a mixer, or remove one pipe.', taps:'Taps', t_mix:'Mixer: hot and cold', t_cold:'Single tap: cold', t_hot:'Single tap: hot or tempered', tapsn:'A mixer takes a cold pipe and a hot pipe into this same symbol', o_phot:'Hot tap (HW)', side:'Continues the', side_c:'cold supply', side_h:'hot supply', siden:'This pipe leaves a mixer that has both supplies: say which one it carries on', i_pumpcheck:'{name}: a single pump needs a check valve on its discharge, or the water runs back through it when it stops.', i_nocoldtap:'{name}: a mixer with a hot pipe but no cold pipe. Draw the cold pipe into it, or set Taps to a single hot tap.', i_nohottap:'{name}: it gets cold water only. Washing and bathing fixtures need hot or tempered water (IPC 607.1): draw a hot pipe into it.', warmw:'warm (mixed)', coldtmv:'cold, to the mixing valve', coldpiped:'Cold inlet: piped. It carries the cold share of the mix, and its friction counts in the pressure balance.', s_code:'Plumbing code', s_coden:'Sets the fixture units, the demand curve, the minimum pressure and the checks',
  i_high_u:'{name}: static {p} kPa is above {max} kPa. UPC 608.2 needs a pressure regulator with a strainer.', i_fixsize_u:'{name}: a flush-valve fixture needs a branch of at least {min} (UPC Table 610.3).',
  i_pubtemp_u:'{name}: hot water at public lavatories is limited to 49 °C (120 °F); it gets {t} °C. Fit a limiting device (ASSE 1070) (UPC 407.3).',
  i_expansion_u:'{name}: a check valve, backflow preventer or regulator upstream closes the system. UPC 608.3 needs an expansion tank between it and the heater.',
  i_norelief_u:'{name}: a storage water heater needs a temperature and pressure relief valve (UPC 608.3). Add a T&P valve on it.', i_svcsize:'{name}: the water service must be at least 3/4" (IPC 603.1).', i_fixsize:'{name}: a flush-valve fixture needs a supply of at least {min} (IPC Table 604.5).',
  i_hammer:'{name}: quick-closing valve. Fit a water hammer arrestor (ASSE 1010) on its branch (IPC 604.9).', i_lpcut:'{name}: suction falls to {p} kPa at design flow. A booster on the main needs a low-pressure cutoff at 10 psi (69 kPa), which would stop it (IPC 606.5.5).',
  i_norelief:'{name}: a storage water heater needs a temperature and pressure relief valve (IPC 504.4). Add a T&P valve on it.', i_reliefset:'{name}: its setting is above the water heater’s rated pressure (IPC 504.4).',
  i_pubtemp:'{name}: public hand-washing lavatories must get tempered water, 43 °C at most; it gets {t} °C. Add a mixing valve (IPC 419.5, 607.1.2).',
  i_hotlen:'{name}: {v} m of hot pipe from the water heater or the circulation loop; IPC 607.2 allows 15.2 m (50 ft). Extend the return loop or move the heater closer.',
  o_hotlen:'Hot pipe from the source', n_prvstr:'IPC 604.8: fit a strainer before it, or use a PRV with an integral strainer.', n_tankag:'Inlet air gap at least 4 inches above the overflow (IPC 606.5.6); overflow, drain and a tight cover.',
  n_hosevb:'Needs a hose-connection vacuum breaker (ASSE 1011).', n_shrv:'Shower valve: pressure-balance or thermostatic, limited to 49 °C (ASSE 1016).', n_btv:'Bathtub filler: temperature-limiting device, 49 °C at most (ASSE 1070).',
  n_lpcut:'Fed straight from the main: fit a low-pressure cutoff on the suction side, set at 10 psi (69 kPa) (IPC 606.5.5).', i_isoval:'{name}: add an isolating valve {where}.', iv_both:'on both sides, so it can be serviced', iv_in:'on its supply side, so it can be serviced', iv_out:'after it, so it can be serviced', iv_heat:'on its cold supply (IPC 606.1)', iv_tankin:'on its supply (IPC 606.1)', iv_down:'at the top of its down-feed (IPC 606.1)', iv_riser:'at the base of this riser (IPC 606.1)', iv_floor:'where its floor branch leaves the riser, so this floor can be shut off on its own', iv_zone:'where the supply enters {zone} (IPC 606.1, dwelling unit)', mode_zone:'Zone', zone:'Zone', zname:'Zone name', zgroup:'Group into a zone', o_zfix:'Fixtures inside', o_zmin:'Lowest pressure', o_zstat:'Highest static', o_zsize:'Size', zhint:'A named dashed box for a room or a group of fixtures. Drag its name or edge to move it with what is inside; drag the corner square to resize.', k_drain:'Drain valve', nm_drain:'Drain valve',
  n_drain:'Hose-outlet drain valve at the base of a riser or at a low point, so that part can be emptied for repairs. Discharge to a drain.',
  n_aav:'Lets air out of the high point. Pipe its outlet to a drain point (or fit a safe tray), with an isolating valve below it and access for maintenance.',
  n_heatpan:'Where a leak would cause damage, set it in a drain pan piped to a drain (IPC 504.7). Pipe the T&P relief discharge to a safe, visible place (IPC 504.6).',
  i_airtrap:'{name}: air trap on hot water. Air comes out of heated water and collects at this high point; add an air vent or let the pipe rise steadily.',
  i_nodrain:'{name}: riser base or low point without a drain valve. Add one so this part can be drained for repairs.', newdone:'New empty drawing: start with a water source from the symbols list', k_bpump:'Booster pump set', k_tpump:'Transfer (lifting) pump',
  prole:'Pump type', role_b:'Booster: raises the pressure for the outlets', role_l:'Transfer / lifting: fills a tank', role_bn:'Feeds the outlets directly, usually from a break tank or the main', role_ln:'Lifts water into a tank (roof or intermediate); the tank feeds the outlets',
  pset:'Pumps in the set', arr1:'Simplex (1 pump)', arr2:'Duplex (2 pumps)', arr3:'Triplex (3 pumps)', arr4:'Quadruplex (4 pumps)',
  np:'Duty pumps (run together)', npn:'The others are standby: they take over when a duty pump fails or is serviced, and pumps are rotated', stby:'standby',
  parr:'Duty pumps connected in', c_par:'Parallel: flows add', c_ser:'Series: pressures add', c_parn:'Each duty pump carries the flow ÷ duty pumps at the full pressure rise', c_sern:'Each pump carries the full flow and adds its share of the pressure', c_par1:', parallel', c_ser1:', series',
  o_pset:'Set', o_psetv:'{d} duty + {s} standby{c}', o_each:'Each duty pump', o_kwe:'Power, running pumps',
  i_nostandby:'{name}: no standby pump. If a pump fails the outlets lose pressure; a standby pump is normal practice.', i_liftnotank:'{name}: a transfer pump should discharge into a tank. For outlets, use a booster pump.', i_boosttank:'{name}: it only fills a tank, so it is a transfer (lifting) pump.', i_mainp:'{name}: enter the minimum main pressure. 300 kPa is used until you do.', tu_notyet:'Do this step first, or press Skip this step',
  tu_wc_h:'Add an outlet', tu_wc:'Find the WC under Fixtures and drag it onto the drawing: to the right of the main and about 3 m higher.',
  tu_tool_h:'Pick the pipe tool', tu_tool:'Pipes connect the symbols. Press “Draw pipe” in the toolbar (or the P key).',
  tu_draw_h:'Draw the pipe', tu_draw:'Press on the main, drag to the WC and let go. The pipe takes a right-angle route, and its length comes from the drawing, which is to true scale.',
  tu_res_h:'Read the results', tu_res:'Pressures now show on the drawing. The boxes give the pressure at the critical outlet, the pressure it needs, the highest static pressure and the highest velocity. Green means the outlet is supplied.',
  tu_valve_h:'Insert a valve', tu_valve:'Drag a valve, for example a Gate valve, onto the pipe. The pipe lights up when you are close enough; let go and the valve joins the pipe. Its loss is counted at once.',
  tu_move_h:'Raise the WC', tu_move:'Drag the WC up by a metre or more. Watch its pressure fall: about 9.8 kPa for every metre of height.',
  tu_size_h:'Change a pipe size', tu_size:'Click a pipe, then change its Size in the panel. A smaller pipe loses more pressure to friction and runs faster.',
  tu_auto_h:'Let it size the pipes', tu_auto:'Press “Size pipes”. It picks the smallest sizes that still supply every outlet and keep velocities within limits.',
  tu_level_h:'Mark a floor level', tu_level:'Press “Add level”, then click the drawing at a height to draw a floor line. Double-click its name to rename it.',
  tu_tools_h:'The toolbar', tu_tools:'Select, draw pipe, add level, box select; undo, redo, duplicate, rotate, delete; zoom, fit and snap to grid. Ctrl+Z undoes anything.',
  tu_warn_h:'Warnings', tu_warn:'Anything wrong is listed here: low or high pressure, high velocity, a missing vent, a pump on suction, an undersized tank, and more, each naming the symbol.',
  tu_ex_h:'Examples', tu_ex:'The Start menu opens five examples, from a direct supply to a ten-floor building with tanks and pumps and a hot-water return, and has the keyboard shortcuts.',
  tu_share_h:'Share and print', tu_share:'Copy a link that reopens exactly this drawing, or print it: it prints as you see it on screen.',
  tu_end_h:'You are ready', tu_end:'Build your own system, or start from an example. Every change is checked against the code you pick in the design basis (IPC or UPC) as you go. You can run this tutorial again from Start.'
},
ar:{
  pm_curve:'منحنى المضخة (سرعة ثابتة)', p0:'ضغط الإغلاق', p0n:'الضغط عند تدفق صفر من منحنى المضخة. يُستخدم للفحص الساكن', qd:'تدفق التشغيل', pd:'ضغط التشغيل', eta:'كفاءة المضخة',
   npshr:'NPSH المطلوب', npshrn:'من منحنى المضخة عند تدفق التشغيل',
  o_qeach:'التدفق لكل مضخة', o_qmaxp:'أقصى تدفق تعطيه المضخات', o_bs:'المضاف دون تدفق (ساكن)', o_npsha:'NPSH المتاح / المطلوب', o_kw:'قدرة العمود',
  mm:'بيانات التغذية', mm_fixed:'ضغوط ثابتة', mm_test:'نتيجة اختبار التدفق', pt:'الضغط الساكن عند الاختبار', ptn:'من اختبار تدفق الحنفية لدى جهة المياه', pr:'الضغط المتبقي', qt:'تدفق الاختبار', o_qmain:'التدفق المسحوب',
  fo:'هبوط الضغط عند التدفق المقنن', fon:'مقدار انخفاض ضغط الخروج عند التدفق المقنن', dmin:'أدنى فرق ضغط', dminn:'يجب أن يزيد ضغط الدخول عن الخروج بهذا المقدار ليعمل المحبس',
  o_target:'ضغط الخروج عند هذا التدفق', o_reg:'يخفّض الضغط', yes:'نعم', no:'لا، مفتوح بالكامل',
  vol:'سعة التخزين', ht:'درجة حرارة الخروج', rate:'الضغط المقنن', raten:'ضغط التشغيل على لوحة السخان', qmin:'تدفق التشغيل', qmax:'أقصى تدفق', dpmax:'الفقد عند أقصى تدفق',
  o_rate:'الساكن / المقنن', o_closed:'مغلق بسبب', o_qsmall:'أصغر حنفية ساخنة',
  cp:'ضغط الفتح', cpn:'الضغط اللازم لفتح محبس عدم الرجوع',
  msz:'مقاس العداد', m_custom:'آخر (أدخل التدفق المقنن)', dpq3:'الفقد عند Q3', o_q3:'التدفق الدائم Q3', o_pctq3:'تدفق التصميم / Q3', o_fitloss:'فقد الضغط',
  o_qact:'التدفق الواصل عند هذا الضغط',
  i_mainext:'{name}: التدفق المسحوب أعلى بكثير من تدفق الاختبار، فتقدير الضغط أقل دقة.',
  i_pumpcap:'{name}: التدفق المطلوب أكبر مما تعطيه المضخة.', i_pumpright:'{name}: تعمل بعيدًا بعد تدفق التشغيل. راجع منحنى المضخة.',
  i_npsh:'{name}: NPSH المتاح {p} m والمطلوب {r} m: خطر التكهف. أسرع ماسورة سحب {pipe} بسرعة {v} m/s.',
  i_prvcap:'{name}: التدفق أعلى من التدفق المقنن للمحبس.',
  i_heatrate:'{name}: الضغط الساكن أعلى من الضغط المقنن للسخان. أضف محبس تخفيض ضغط قبله.',
  i_expansion:'{name}: محبس عدم رجوع أو مانع ارتداد أو PRV قبله يجعل النظام مغلقًا. يتطلب IPC 607.3.2 خزان تمدد حراري.',
  i_hwumax:'{name}: تدفق المياه الساخنة أعلى من أقصى تدفق للسخان.', i_hwumin:'{name}: قد لا تسحب أصغر حنفية ساخنة تدفقًا كافيًا لتشغيل السخان.',
  i_meterq3:'{name}: تدفق التصميم أعلى من التدفق الدائم Q3 للعداد.', i_meterq4:'{name}: تدفق التصميم أعلى من تدفق الحمل الزائد Q4. استخدم عدادًا أكبر.',
  i_novent:'{name} نقطة مرتفعة يتجمع فيها الهواء. أضف مخرج هواء.',
  zTank:'منسوب المخرج (قاع الخزان)', th:'ارتفاع الخزان', lw:'منسوب الماء الأدنى', lwn:'فوق المخرج. يُستخدم لضغوط الأجهزة (أسوأ حالة)', hw:'منسوب الماء الأعلى', hwn:'فوق المخرج. يُستخدم للفحص الساكن (خزان ممتلئ)', tl:'طول الخزان', tw:'عرض الخزان',
  o_vol:'حجم الخزان', o_store:'التخزين بين المنسوبين', o_qout:'تدفق الخروج وقت الذروة', o_last:'يكفي عند طلب الذروة', o_size:'المقاس', o_run:'المسار المستقيم', o_branch:'الفرع', o_exit:'الفقد عند الخروج',
  k_run:'مستقيم', k_branch:'فرع', k_contr:'ماسورة أصغر', k_expan:'ماسورة أكبر', k_entr:'مخرج الخزان', k_tee:'تيه (Tee)', Kr:'K، المسار المستقيم', Kb:'K، الفرع (انعطاف 90°)',
  i_tanklv:'{name}: راجع المناسيب. يجب أن يكون المنسوب الأدنى تحت الأعلى، والأعلى تحت سقف الخزان.',
  fx_tank:'ارفع منسوب الماء الأدنى في {name} بمقدار {head} m (خزان أعلى أو أكثر امتلاءً)، أو أضف مضخة تقوية بعده.',
  pal:'الرموز', palHint:'اضغط للإضافة، أو اسحب إلى الرسم. أفلت قطعة على ماسورة لإدراجها فيه.',
  g_src:'المصادر', g_fit:'المحابس والقطع', g_eq:'المعدات', g_fix:'الأجهزة الصحية',
  k_main:'الخط العمومي (Main)', k_tank:'خزان مفتوح', k_pump:'مضخة', k_prv:'محبس تخفيض ضغط (PRV)', k_gate:'محبس بوابة (Gate)', k_ball:'محبس كروي (Ball)', k_globe:'محبس كروي الجسم (Globe)',
  k_check:'محبس عدم رجوع (Check)', k_el90:'كوع 90°', k_el45:'كوع 45°', k_teer:'تيه، مسار مستقيم', k_teeb:'تيه، فرع', k_red:'مسلوب (Reducer)', k_meter:'عداد مياه',
  k_bfp:'مانع ارتداد (RPZ)', k_jn:'نقطة تفرع', k_fix:'جهاز صحي', k_hose:'حنفية خارجية / تدفق ثابت', k_heat:'سخان مياه', k_aav:'مخرج هواء (AAV)',
  f_wc:'مرحاض بصندوق طرد', f_wcft:'مرحاض بصندوق طرد مضغوط', f_wcfv:'مرحاض بمحبس طرد (Siphonic)', f_wcfvb:'مرحاض بمحبس طرد (Blowout)',
  f_ur:'مبولة بمحبس طرد', f_lav:'مغسلة', f_shr:'دش (خلاط موازنة ضغط)', f_bt:'بانيو (خلاط موازنة ضغط)', f_ks:'حوض مطبخ',
  f_ss:'حوض خدمة', f_dw:'غسالة صحون', f_wm:'غسالة ملابس', f_lt:'حوض غسيل', f_bd:'شطاف (Bidet)', f_df:'مشرب مياه', f_cf:'جهاز مركّب',
  h_boiler:'سخان بخزان', h_hwu:'سخان فوري', h_solar:'سخان شمسي',
  m_cu:'نحاس Type L', m_ppr:'PP-R، PN20', m_pex:'PEX، SDR 9', m_cpvc:'CPVC، SDR 11', m_pvc:'PVC، Sch 40 (بارد فقط)', m_pe:'PE100، SDR 11 (بارد فقط)', m_gs:'حديد مجلفن Sch 40',
  mode_sel:'تحديد / تحريك', mode_pipe:'رسم ماسورة', mode_level:'إضافة منسوب', mode_box:'تحديد بمستطيل',
  undo:'تراجع', redo:'إعادة', del:'حذف', dup:'تكرار', rot:'تدوير', fit:'ملاءمة', zin:'تكبير', zout:'تصغير', snap:'محاذاة للشبكة', size:'تحجيم المواسير',
  ex:'أمثلة', ex_pick:'تحميل مثال…', ex1:'تغذية مباشرة من الخط العمومي، 3 طوابق', ex2:'مضخة تقوية، 7 طوابق', ex3:'خزان أرضي ومضخة وخزان علوي، 8 طوابق', ex4:'شقة بسخان مياه (بارد وساخن)', exNew:'رسم فارغ',
  sh_p:'الضغوط', sh_s:'الضغط الساكن', sh_lab:'بيانات المواسير', sh_col:'أعمدة الضغط',
  canvasHint:'اسحب المساحة الفارغة للتحريك · Ctrl مع عجلة الفأرة أو القرص بإصبعين للتكبير · انقر نقرًا مزدوجًا على رمز لتغيير اسمه',
  scaleNote:'المناسيب والأطوال مرسومة بمقياس حقيقي', vscale:'المنسوب (m)',
  props:'الخصائص', nothing:'لا شيء محدد. اختر رمزًا أو ماسورة أو خط منسوب، أو عدّل أسس التصميم أدناه.',
  basis:'أسس التصميم', s_method:'طريقة حساب الاحتكاك', s_dw:'Darcy-Weisbach (Colebrook-White)', s_hw:'Hazen-Williams',
  s_occ:'وحدات التحميل', s_priv:'خاص (مساكن)', s_pub:'عام', s_curve:'منحنى الطلب', s_auto:'تلقائي', s_tank:'غالبًا صناديق طرد', s_valve:'غالبًا محابس طرد',
  s_tc:'المياه الباردة', s_th:'المياه الساخنة', s_vc:'أقصى سرعة، بارد', s_vh:'أقصى سرعة، ساخن', s_vhh:'أقصى سرعة، نحاس فوق 60 °C', s_pmax:'أقصى ضغط ساكن عند المخارج', s_div:'معامل الطلب',
  s_divn:'القيمة 1 تستخدم الجدول كما هو', floors:'إضافة مناسيب الطوابق', fl_n:'عدد الطوابق', fl_h:'ارتفاع الطابق', fl_b:'منسوب الأرضي', fl_go:'إضافة المناسيب',
  label:'الاسم', x:'الموضع الأفقي (x)', z:'المنسوب (z)', type:'النوع', qty:'العدد', conn:'التوصيل', c_auto:'تلقائي', c_cold:'بارد', c_hot:'ساخن', c_both:'بارد وساخن (تغذية واحدة)',
  req:'الضغط المطلوب', reqn:'اتركه فارغًا لاستخدام قيمة جدول IPC 604.3', qo:'تدفق المخرج', qon:'اتركه فارغًا لاستخدام قيمة جدول IPC 604.3',
  p_min:'ضغط الخط العمومي، الأدنى', p_minn:'أقل ضغط وقت الذروة: يُستخدم للتصميم', p_max:'ضغط الخط العمومي، الأقصى', p_maxn:'أعلى ضغط ساكن: يُستخدم لفحص 552 kPa',
  pm:'تشغيل المضخة', pm_boost:'تضيف ضغطًا ثابتًا', pm_head:'من رفعها (Head)', pm_out:'تثبّت ضغط الخروج', boost:'الضغط المضاف', head:'رفع المضخة', outp:'ضغط الخروج',
  prvset:'ضغط الضبط', K:'معامل الفقد K', Kn:'قيمة نموذجية. استخدم قيمة المصنّع إن توفرت.', qr:'التدفق المقنن', dpr:'الفقد عند التدفق المقنن', dpf:'الفقد أثناء التدفق',
  hsub:'نوع السخان', hreq:'أدنى ضغط دخول', hreqn:'قيمة المصنّع', hq:'تدفق ثابت',
  mat:'المادة', sz:'المقاس', len:'الطول', lenn:'اتركه فارغًا لاستخدام الطول المرسوم', xl:'طول إضافي للقطع', xln:'طول مكافئ لقطع غير مرسومة', qman:'التدفق',
  qmann:'اتركه فارغًا ليُحسب من الأجهزة بعده', route:'المسار', r_hv:'أفقي ثم رأسي', r_vh:'رأسي ثم أفقي', rev:'عكس اتجاه التدفق', ins:'إدراج على هذه الماسورة…',
  lvl:'خط منسوب', o_p:'الضغط أثناء التدفق', o_ps:'الضغط الساكن', o_req:'المطلوب', o_marg:'الفائض', o_in:'ضغط الدخول', o_boost:'الضغط المضاف', o_fill:'الضغط الواصل للتعبئة',
  o_bore:'القطر الداخلي', o_q:'التدفق', o_fu:'وحدات التحميل', o_v:'السرعة', o_re:'رقم رينولدز', o_f:'معامل الاحتكاك', o_dw:'الفقد، Darcy-Weisbach', o_hw:'الفقد، Hazen-Williams', o_t:'المياه', o_l:'الطول المرسوم',
  hot:'ساخن', cold:'بارد', limit:'الحد', auto:'تلقائي', of:'من', sel_n:'عناصر محددة', align_h:'محاذاة أفقية', align_v:'محاذاة رأسية',
  r_crit:'الضغط عند المخرج الحرج', r_req:'المطلوب عنده', r_stat:'أعلى ضغط ساكن عند مخرج', r_vel:'أعلى سرعة',
  st_ok:'كل المخارج تحصل على الضغط والتدفق المطلوبين.', st_none:'أضف مصدرًا وجهازًا صحيًا واحدًا على الأقل لعرض النتائج.',
  st_low:'{n} مخرج ينقصه الضغط. المخرج الحرج ({name}) يحتاج {need} kPa إضافية.',
  fx_main:'ارفع أدنى ضغط للخط العمومي بمقدار {need} kPa، أو أضف مضخة تقوية.', fx_prv:'ارفع ضغط ضبط {name} بمقدار {need} kPa.', fx_pump:'ارفع ضغط خروج {name} بمقدار {need} kPa.', fx_size:'أو اضغط «تحجيم المواسير» لتقليل الاحتكاك حيث يفيد.',
  w_head:'الفحوص', i_nosrc:'لا يوجد مصدر. أضف خطًا عموميًا أو خزانًا.', i_unreached:'{name} غير متصل بمصدر.', i_loop:'الماسورة {name} تغلق حلقة لا يمكن توزيع تدفقها: تمر بمعدات (مضخة أو خزان أو سخان أو محبس عدم رجوع أو مخفض ضغط...) أو تُغذى من مكانين. يُستخدم أول مسار تغذية فقط، فلا تعتمد على هذه النتائج.',
  i_twofeed:'{name} تغذيه أكثر من ماسورة. تُستخدم الأولى فقط.', i_mainfed:'{name} تدخل إليه ماسورة. الخط العمومي يجب أن يكون نقطة بداية.',
  i_vel:'{name}: السرعة {v} m/s أعلى من الحد {max} m/s.', i_transition:'{name}: التدفق انتقالي (Re {re})، والفقد أقل دقة.',
  i_hotmat:'{name} ينقل مياهًا ساخنة لكن مادته للمياه الباردة فقط.', i_hotT:'{name}: مياه ساخنة عند {t} °C. تحقق من تصنيف الماسورة.',
  i_short:'{name}: الطول المُدخل أقصر من فرق المنسوب الذي يقطعه.', i_tankfill:'{name} لا يمتلئ بتدفق {q} l/s: سيكون الضغط عند مدخله أقل من صفر بمقدار {p} kPa. ماسورة التعبئة تعمل بسرعة {v} m/s: كبّرها، أو اكتب تدفق تعبئة أقل على الماسورة الداخلة إلى الخزان.',
  i_suction:'{name} عند دخوله {p} kPa (سحب). تحقق من NPSH مع مصنّع المضخة.', i_pumpidle:'{name} مضبوطة على أقل من ضغط دخولها، فلا تضيف شيئًا.',
  i_prvopen:'{name} يصله أقل من ضغط ضبطه، فلا يخفّض الضغط.', i_neg:'{name} تحت الضغط الجوي ({p} kPa).',
  i_low:'{name}: {p} kPa، والمطلوب {req} kPa.', i_high:'{name}: الضغط الساكن {p} kPa أعلى من {max} kPa. يتطلب IPC 604.8 محبس تخفيض ضغط.',
  t_out:'المخارج', t_pipes:'المواسير', c_name:'الاسم', c_lvl:'المنسوب', c_p:'أثناء التدفق', c_ps:'ساكن', c_req:'المطلوب', c_res:'النتيجة', c_from:'من ← إلى', c_sz:'المقاس', c_l:'الطول', c_q:'التدفق', c_v:'السرعة', c_dp:'الفقد',
  ok:'مقبول', short:'ناقص', high:'مرتفع', more:'عرض كل الفحوص ({n})', less:'عرض أقل',
  conf_new:'مسح الرسم؟ يمكنك التراجع.', conf_ex:'استبدال الرسم بهذا المثال؟ يمكنك التراجع.',
  sized:'تم تحجيم المواسير: أصغر قطر ضمن حد السرعة، ثم أكبر حيث نقص الضغط عند مخرج.',
  floorL:'الطابق', gfL:'الأرضي', roofL:'السطح',
  nm_main:'الخط العمومي', nm_meter:'العداد', nm_pump:'مضخة', nm_prv:'PRV', nm_tank:'خزان', nm_roof:'الخزان العلوي', nm_break:'الخزان الأرضي', nm_heat:'سخان', nm_aav:'مخرج هواء', nm_bfp:'RPZ', nm_riser:'الصاعد',
  k_xtank:'خزان تمدد حراري', k_ptank:'وعاء ضغط', k_tmv:'محبس خلط ثرموستاتي', k_strn:'مصفاة / فلتر', k_circ:'مضخة تدوير',
  k_bfly:'محبس فراشة', k_balv:'محبس اتزان', k_sol:'محبس كهربائي (Solenoid)', k_flt:'محبس عوامة', k_soft:'جهاز تيسير المياه', k_flex:'وصلة مرنة', k_relief:'صمام أمان ضغط وحرارة (T&P)', k_hammer:'ماص مطرقة مائية', k_gauge:'مقياس ضغط',
  nm_xtank:'خزان التمدد', nm_strn:'المصفاة', nm_tmv:'TMV', nm_circ:'مضخة التدوير', nm_balv:'محبس الاتزان', nm_relief:'صمام T&P',
  ex5:'مياه ساخنة بخط راجع، 3 طوابق',
  cap:'حجم الخزان', pmx:'أقصى ضغط', pmxn:'أعلى ضغط مسموح أثناء التسخين، أقل من ضغط صمام الأمان', pc:'الشحن المسبق', pcxn:'ضغط الهواء قبل الملء. فارغ: يساوي الضغط الساكن عند الخزان', pcpn:'ضغط الهواء قبل الملء. فارغ: ضغط التشغيل ناقص 14 kPa',
  cin:'ضغط التشغيل (cut-in)', cout:'ضغط الإيقاف (cut-out)', qp:'تدفق المضخة', qpn:'معدل إعادة الملء بين ضغط التشغيل والإيقاف. فارغ: تدفق تشغيل المضخة', mrt:'أدنى زمن تشغيل', mrtn:'من صانع المحرك؛ نحو 60 s للمضخات الصغيرة',
  tm:'درجة حرارة الخلط', coldin:'مدخل البارد من', coldinn:'نقطة المياه الباردة التي تغذي المحبس: يضاف نصيبها من التدفق هناك وتقارن الضغوط', tol:'فرق الضغط المسموح',
  sdp:'الفقد وهي نظيفة عند التدفق المقنن', cf:'معامل الانسداد', cfn:'مضاعف الفقد لشبكة مسدودة جزئيًا: 2 يعني التصميم على ضعف فقد الحالة النظيفة',
  kv:'Kv', kvn:'التدفق بوحدة m³/h الذي يعطي فقد 1 bar عند الضبط المختار', rset:'ضغط الفتح',
  h0:'الضاغط عند الغلق', hd:'ضاغط التشغيل', dt:'انخفاض درجة الحرارة', dtn:'بين الذهاب والراجع، عادة 5 °C', wl:'الفقد الحراري لكل متر', wln:'الأنابيب المعزولة نحو 10–15 W/m',
  ret:'خط راجع للمياه الساخنة', retn:'الخطوط الراجعة تحمل تدفق التدوير فقط وترسم متقطعة. الخطوط من مضخة التدوير وإليها راجعة تلقائيًا', no2:'لا',
  n_hammer:'ضعه قرب المحابس سريعة الغلق (محابس الدفق، المحابس الكهربائية، الغسالات). اختر مقاسه من جدول الصانع (PDI-WH 201).', n_gauge:'يقرأ الضغط هنا: أثناء التشغيل والساكن.',
  o_vs:'تخزين السخانات خلف المحبس نفسه', o_pc:'الشحن المسبق', o_vreq:'الحجم المطلوب', o_pump:'ضغط المضخة عند التدفق التصميمي', o_dd:'الحجم القابل للسحب', o_prun:'زمن تشغيل المضخة دون سحب', o_cyc:'أقصى عدد تشغيل في الساعة',
  o_mix:'التدفق المخلوط', o_hotf:'نصيب الساخن', o_pbal:'مدخل الساخن / البارد', o_clean:'الفقد وهي نظيفة', o_qc:'تدفق التدوير', o_loss:'الفقد الحراري', o_lhot:'طول الساخن + الراجع', o_hreq:'الضاغط المطلوب (+10 %)', o_hav:'ضاغط المضخة عند هذا التدفق', o_rel:'الساكن / ضغط الفتح',
  i_xsmall:'{name}: صغير جدًا. يلزم نحو {v} L للسخانات خلف المحبس نفسه.', i_xpmax:'{name}: الضغط الساكن أعلى بالفعل من أقصى ضغط.', i_xopen:'{name}: النظام مفتوح (لا يوجد محبس عدم رجوع أو مانع ارتداد أو PRV قبله)، فلا حاجة إليه هنا.',
  i_xpre:'{name}: اضبط الشحن المسبق على الضغط الساكن عند الخزان.', i_xrelief:'{name}: يجب أن يبقى أقصى ضغط أقل من ضغط فتح صمام الأمان.',
  i_ptorder:'{name}: يجب أن يكون ضغط الإيقاف أعلى من ضغط التشغيل.', i_ptpre:'{name}: الشحن المسبق أعلى من ضغط التشغيل، فلا يخزن الخزان شيئًا تقريبًا.', i_ptrun:'{name}: تعمل المضخة {s} s فقط في كل دورة. استخدم خزانًا أكبر أو نطاق ضغط أوسع.',
  i_ptlow:'{name}: عند التدفق التصميمي تعطي المضخة أقل من ضغط التشغيل.', i_ptcut:'{name}: لا تصل المضخة إلى ضغط الإيقاف، فلا تتوقف أبدًا.',
  i_tmvbal:'{name}: يختلف ضغط مدخلي الساخن والبارد بنسبة {x} %. وازن بينهما وإلا تذبذبت درجة حرارة المخرج.', i_tmvcold:'{name}: محبس الخلط يحتاج مدخل مياه باردة. ارسم ماسورة من التغذية الباردة إليه، أو اختر مدخل البارد له.',
  i_tmvhot:'{name}: المياه الساخنة الواصلة ليست أسخن من درجة الخلط.', i_tmvnohot:'{name}: يتغذى بمياه باردة. صله بعد سخان مياه.', i_tmvcap:'{name}: التدفق المخلوط أعلى من التدفق المقنن.',
  i_strncap:'{name}: التدفق أعلى من التدفق المقنن.', i_ratedq:'{name}: التدفق أعلى من التدفق المقنن.', i_reliefclose:'{name}: الضغط الساكن ضمن 10 % من ضغط الفتح، فقد يسرب.',
  i_circlow:'{name}: أضعف من أن تدير الخط الراجع، الذي يحتاج {h} m.', i_retopen:'{name}: الخط الراجع غير موصول من الطرفين.', i_retnoheat:'{name}: الخط الراجع لا يعود إلى سخان يغذيه.', i_retnopump:'رسمت خطوط راجعة لكن لا توجد مضخة تدوير.',
  start:'ابدأ', m_tut:'جولة تعليمية', m_tuts:'تطبيق عملي، نحو 5 دقائق', m_new:'رسم جديد فارغ', m_news:'ابدأ من صفحة بيضاء', m_ex:'افتح مثالًا', m_keys:'اختصارات لوحة المفاتيح', k_nudge:'تحريك المحدد قليلًا', k_ren:'إعادة تسمية المحدد',
  tu_step:'الخطوة {i} من {n}', tu_done:'تم', tu_doit:'دورك الآن', tu_wait:'لم يتصل بعد', tu_live:'{z} · الآن {p} (كان {p0})', tu_livep:'المرحاض الآن {p}',
  tu_go:'ابدأ الجولة', tu_later:'ليس الآن', tu_back:'رجوع', tu_next:'التالي', tu_skip:'تخطَّ هذه الخطوة', tu_exit:'خروج', tu_keep:'احتفظ بهذا الرسم', tu_mine:'عد إلى رسمي', tu_close:'إغلاق',
  tu_welcome:'جديد هنا؟ جولة عملية مدتها 5 دقائق تبني معك شبكة مياه صغيرة خطوة بخطوة. يمكنك فتحها في أي وقت من «ابدأ».',
  tu_intro_h:'مرحبًا بك في محاكي ضغط الماء', tu_intro:'ستبني شبكة مياه صغيرة وتشاهد ضغوطها تتحدث أثناء عملك. كل خطوة تنتظر حتى تنفذها. يُحفظ رسمك الحالي جانبًا ويعود في النهاية.',
  tu_main_h:'أضف مصدر المياه', tu_main:'اسحب «الخط العمومي» من قائمة الرموز إلى الرسم، قرب أسفل اليسار. (على الهاتف، انقر عليه.)',
  tu_press_h:'اضبط ضغطه', tu_press:'تعرض اللوحة الجانبية الرمز المحدد. اكتب «ضغط الخط العمومي، الأدنى»، مثلًا 300 kPa: أقل ضغط تضمنه جهة المياه.', eg:'مثال: {v}', m_newp:'مشروع جديد', full:'مساحة عمل بملء الشاشة (Esc للرجوع)', psrch:'ابحث عن رمز  ( / )', psrchL:'ابحث عن رمز', pnone:'لا يوجد رمز مطابق. جرّب كلمة أخرى أو اختصارًا (PRV، TMV) أو الاسم بالإنجليزية.', conns:'التوصيلات', connsn:'كيف تلتقي المواسير بهذا الجهاز. اضغط Shift مع النقر على الرمز للتنقل بينها', flip:'قلب (انعكاس)', cl_toast:'{name}: {lay} ({i} من {n}). Shift مع النقر للتالي', cl_tmv0:'الساخن يسارًا، البارد من الأسفل، الدافئ يمينًا (على الخط)', cl_tmv1:'الساخن والبارد على الجانبين، والدافئ من الأعلى (أسفل المغسلة)', cl_tmv2:'الساخن والبارد من الأسفل، والدافئ من الأعلى (صندوق جداري)', cl_heat0:'البارد من الأسفل، والساخن من الأعلى', cl_heat1:'البارد منخفضًا على الجانب، والساخن مرتفعًا على الجانب', cl_heat2:'البارد والساخن من الأعلى', cl_bas0:'من الأسفل (محابس زاوية)', cl_bas1:'من الجدار على الجانبين', cl_bas2:'من الأعلى', cl_shr0:'خلاط في الجدار، المداخل على الجانبين', cl_shr1:'من الأسفل', cl_shr2:'من الأعلى', cl_tank0:'الدخول من الأعلى، والخروج من الجانب فوق القاع', cl_tank1:'الدخول مرتفعًا من الجانب، والخروج من الجانب فوق القاع', i_portmis:'{name}: ماسورة مياه {t} على توصيلة {port} في {node}. انقلها إلى التوصيلة الصحيحة.', pr_h:'طباعة', pr_paper:'الورق', pr_ori:'الاتجاه', pr_land:'أفقي', pr_port:'رأسي', pr_inc:'المحتوى', pr_all:'الرسم والنتائج والجداول', pr_sum:'الرسم والنتائج', pr_draw:'الرسم فقط', pr_view:'الرسم', pr_fit:'الرسم كاملًا مُلاءمًا للورقة', pr_screen:'كما على الشاشة', pr_note:'اختر الورق نفسه في نافذة الطباعة التي تفتح بعد ذلك، أو احفظه PDF.', pr_go:'طباعة', pr_cancel:'إلغاء', runHint:'انقر وتابع النقر: الانعطافات أكواع، والماسورة تيه، والرمز توصيل · نقر مزدوج أو Esc للإنهاء', tconn:'توصيلة الخزان', tconnn:'المدخل يدخل دائمًا من الأعلى. والماسورة إلى نقطة صرف هي الفائض ما لم تضبطها كتصريف الخزان.', tc_out:'السحب (من الأسفل)', tc_ovf:'الفائض (من الجانب أسفل القمة)', tc_drn:'التصريف (من الأسفل)', i_noovf:'{name}: خزان التخزين يحتاج ماسورة فائض إلى صرف مفتوح (IPC 606.5.4). ارسم ماسورة من الخزان إلى نقطة صرف.', vac:'تفريغ', vacw:'سيكون {p} kPa، أقل مما يمكن أن تصل إليه المياه', fx_sizefirst:'المواسير في طريقه تعمل بسرعات تصل إلى {v} m/s، أعلى كثيرًا من الحد: اضغط “تحجيم المواسير” أولًا ثم أعد الفحص.', i_vacuum:'{name}: سينخفض الضغط تحت ضغط بخار الماء، فتجري الماسورة ممتلئة جزئيًا ولا يمكن توصيل هذا التدفق. أسرع ماسورة في طريقه {pipe} بسرعة {v} m/s: حجّم المواسير أولًا.', i_npsht:'{name}: NPSH المتاح {p} m والمطلوب {r} m: ستتكهف المضخة. وهو {atm} m ضغط جوي + {st} m مياه فوق المضخة − {loss} m فواقد السحب − {vap} m ضغط البخار. ماسورة السحب {pipe} تعمل بسرعة {v} m/s: اجعل سرعة السحب أقل من نحو 1.5 m/s.', i_npshl:'{name}: NPSH المتاح {p} m والمطلوب {r} m: ستتكهف المضخة. وهو {atm} m ضغط جوي − {st} m ارتفاع سحب (المياه تحت المضخة) − {loss} m فواقد السحب − {vap} m ضغط البخار. اخفض المضخة أو ارفع الخزان، واجعل سرعة ماسورة السحب {pipe} أقل من نحو 1.5 m/s (الآن {v} m/s).', i_suctvel:'{name}: ماسورة السحب {pipe} تعمل بسرعة {v} m/s. تُبقى سرعة سحب المضخة عادة أقل من نحو 1.5 m/s، وغالبًا بمقاس أكبر من الطرد.', i_abovetank:'{name} أعلى بمقدار {d} m من منسوب المياه المنخفض في {tank} الذي يغذيه بالجاذبية: لن تصله المياه منه أبدًا. ارفع الخزان، أو غذِّ هذا المخرج بمضخة دفع.', bysys:'حسب النظام (أساس التصميم)', s_matc:'مواسير المياه الباردة', s_matn_:'تأخذ المواسير الجديدة هذه المواد حسب المياه التي تحملها، ما لم تحدد أداة الرسم مادة', s_math:'مواسير الساخن والدافئ والراجع', s_matnp:'مواسير المياه غير الصالحة للشرب', same_cold:'مثل البارد', s_apply:'طبّق هذه المواد على المواسير المرسومة', s_applied:'تم تغيير {n} ماسورة', sys:'النظام', sys_auto:'تلقائي', sysn:'التلقائي يتبع المياه التي تحملها الماسورة. ويستمر PW وNPCW إلى المواسير التلقائية بعدها.', sy_cw:'مياه باردة', sy_hw:'مياه ساخنة', sy_ww:'مياه دافئة (مخلوطة)', sy_hwr:'راجع المياه الساخنة', sy_pw:'مياه صالحة للشرب', sy_npcw:'مياه باردة غير صالحة للشرب', newpipes:'المواسير الجديدة:', pipes_n:'مواسير في التحديد: غيّرها كلها', keep:'دون تغيير', sw_cold:'باردة', sw_hot:'ساخنة', sw_warm:'دافئة', i_sysmis:'{name}: مُعلَّمة {s}، لكنها تحمل مياهًا {t}. راجع النظام أو التوصيل.', i_npnoback:'{name}: مياه الشرب تغذي هنا نظامًا غير صالح للشرب. ضع مانع ارتداد (RPZ) أو خزان كسر عند نقطة التغيير.', i_npcross:'{name}: مياه غير صالحة للشرب تغذي ماسورة مياه شرب. لا يجوز توصيل النظامين ببعضهما.', i_npfix:'{name}: يتغذى من مياه غير صالحة للشرب. هذه المياه لطرد المراحيض والمباول والري وما شابه فقط (IPC Chapter 13).', nm_ptank:'PV', pcvfd:'نحو 90 % من ضغط الضبط', ptvfd:'مجموعة مضخات بضغط ثابت (VFD): هذا الوعاء الصغير يغطي التدفق المنخفض والمعدوم حتى لا تتكرر دورات المضخات. ضغطا التشغيل والإيقاف للمضخات ثابتة السرعة فقط.', i_noptank:'{name}: مضخة الدفع ثابتة السرعة تحتاج وعاء ضغط على خط الطرد، وإلا تعمل وتتوقف مع كل سحب. أضف وعاءً بعد المضخات.', i_noptankv:'{name}: حتى مجموعة الضغط الثابت (VFD) تحتاج وعاء ضغط صغيرًا على خط الطرد للتدفق المنخفض والمعدوم. أضف وعاءً بعد المضخات.', i_tapclash:'{name}: مضبوط كصنبور واحد، لكن تدخل إليه ماسورة باردة وماسورة ساخنة. اجعل الصنابير خلاطًا، أو احذف إحدى الماسورتين.', taps:'الصنابير', t_mix:'خلاط: ساخن وبارد', t_cold:'صنبور واحد: بارد', t_hot:'صنبور واحد: ساخن أو مخلوط', tapsn:'الخلاط تدخل إليه ماسورة باردة وماسورة ساخنة في الرمز نفسه', o_phot:'الصنبور الساخن (HW)', side:'تكمل', side_c:'التغذية الباردة', side_h:'التغذية الساخنة', siden:'تخرج هذه الماسورة من خلاط له تغذيتان: حدد أيهما تكمل', i_pumpcheck:'{name}: المضخة المفردة تحتاج محبس عدم رجوع على خط الطرد، وإلا ترجع المياه عبرها عند توقفها.', i_nocoldtap:'{name}: خلاط له ماسورة ساخنة دون ماسورة باردة. ارسم الماسورة الباردة إليه، أو اجعل الصنابير صنبورًا ساخنًا واحدًا.', i_nohottap:'{name}: تصله مياه باردة فقط. أجهزة الغسيل والاستحمام تحتاج مياهًا ساخنة أو مخلوطة (IPC 607.1): ارسم ماسورة ساخنة إليه.', warmw:'دافئ (مخلوط)', coldtmv:'بارد، إلى محبس الخلط', coldpiped:'مدخل البارد: بماسورة. تحمل نصيب البارد من الخلط، ويُحسب احتكاكها في اتزان الضغط.', s_code:'كود السباكة', s_coden:'يحدد وحدات التحميل ومنحنى الطلب وأدنى ضغط والفحوص',
  i_high_u:'{name}: الضغط الساكن {p} kPa أعلى من {max} kPa. يتطلب UPC 608.2 منظم ضغط مع مصفاة.', i_fixsize_u:'{name}: الجهاز ذو محبس الدفق يحتاج فرعًا لا يقل عن {min} (UPC Table 610.3).',
  i_pubtemp_u:'{name}: المياه الساخنة في المغاسل العامة محددة بـ 49 °C (120 °F)؛ ويصلها {t} °C. ركّب جهاز تحديد حرارة (ASSE 1070) (UPC 407.3).',
  i_expansion_u:'{name}: محبس عدم رجوع أو مانع ارتداد أو منظم قبله يجعل النظام مغلقًا. يتطلب UPC 608.3 خزان تمدد بينه وبين السخان.',
  i_norelief_u:'{name}: سخان التخزين يحتاج صمام أمان للضغط والحرارة (UPC 608.3). أضف صمام T&P عليه.', i_svcsize:'{name}: يجب ألا يقل خط التغذية العمومي عن 3/4" (IPC 603.1).', i_fixsize:'{name}: الجهاز ذو محبس الدفق يحتاج تغذية لا تقل عن {min} (IPC Table 604.5).',
  i_hammer:'{name}: محبس سريع الغلق. ركّب ماص مطرقة مائية (ASSE 1010) على فرعه (IPC 604.9).', i_lpcut:'{name}: ينخفض ضغط السحب إلى {p} kPa عند التدفق التصميمي. مضخة التقوية الموصولة بالخط العمومي تحتاج مفتاح ضغط منخفض عند 10 psi (69 kPa)، وسيوقفها (IPC 606.5.5).',
  i_norelief:'{name}: سخان التخزين يحتاج صمام أمان للضغط والحرارة (IPC 504.4). أضف صمام T&P عليه.', i_reliefset:'{name}: ضغط فتحه أعلى من الضغط المقنن للسخان (IPC 504.4).',
  i_pubtemp:'{name}: مغاسل الأيدي العامة يجب أن تصلها مياه معتدلة لا تزيد عن 43 °C؛ ويصلها {t} °C. أضف محبس خلط (IPC 419.5، 607.1.2).',
  i_hotlen:'{name}: {v} m من ماسورة المياه الساخنة من السخان أو خط التدوير؛ ويسمح IPC 607.2 بـ 15.2 m (50 ft). مدّ خط الراجع أو قرّب السخان.',
  o_hotlen:'ماسورة الساخن من المصدر', n_prvstr:'IPC 604.8: ركّب مصفاة قبله، أو استخدم PRV بمصفاة مدمجة.', n_tankag:'فجوة هوائية عند المدخل لا تقل عن 4 بوصات فوق الفائض (IPC 606.5.6)؛ مع فائض وتصريف وغطاء محكم.',
  n_hosevb:'يحتاج مانع فراغ لوصلة الخرطوم (ASSE 1011).', n_shrv:'محبس الدش: موازنة ضغط أو ثرموستاتي، بحد أقصى 49 °C (ASSE 1016).', n_btv:'خلاط حوض الاستحمام: جهاز تحديد حرارة بحد أقصى 49 °C (ASSE 1070).',
  n_lpcut:'تتغذى مباشرة من الخط العمومي: ركّب مفتاح ضغط منخفض على جهة السحب عند 10 psi (69 kPa) (IPC 606.5.5).', i_isoval:'{name}: أضف محبس عزل {where}.', iv_both:'على الجانبين لإمكانية الصيانة', iv_in:'على جهة التغذية لإمكانية الصيانة', iv_out:'بعده لإمكانية الصيانة', iv_heat:'على تغذيته الباردة (IPC 606.1)', iv_tankin:'على تغذيته (IPC 606.1)', iv_down:'أعلى خط التغذية الهابط منه (IPC 606.1)', iv_riser:'عند قاعدة هذا الصاعد (IPC 606.1)', iv_floor:'حيث يخرج فرع الطابق من الصاعد، ليمكن عزل هذا الطابق وحده', iv_zone:'حيث تدخل التغذية إلى {zone} (IPC 606.1، وحدة سكنية)', mode_zone:'منطقة', zone:'منطقة', zname:'اسم المنطقة', zgroup:'تجميع في منطقة', o_zfix:'الأجهزة داخلها', o_zmin:'أقل ضغط', o_zstat:'أعلى ضغط ساكن', o_zsize:'المقاس', zhint:'إطار متقطع مسمّى لغرفة أو مجموعة أجهزة. اسحب اسمه أو حافته لتحريكه مع ما بداخله؛ واسحب المربع في الركن لتغيير حجمه.', k_drain:'محبس تصريف', nm_drain:'محبس التصريف',
  n_drain:'محبس تصريف بمخرج خرطوم عند قاعدة الصاعد أو عند نقطة منخفضة، لتفريغ هذا الجزء عند الإصلاح. يُصرف إلى نقطة صرف.',
  n_aav:'يخرج الهواء من النقطة المرتفعة. صِل مخرجه بنقطة صرف (أو ركّب صينية تجميع)، مع محبس عزل أسفله وإمكانية وصول للصيانة.',
  n_heatpan:'حيث يسبب التسريب ضررًا، يوضع في صينية تصريف موصولة بالصرف (IPC 504.7). ويُوجَّه تصريف صمام T&P إلى مكان آمن ظاهر (IPC 504.6).',
  i_airtrap:'{name}: محبس هواء في المياه الساخنة. يخرج الهواء من الماء المسخن ويتجمع في هذه النقطة المرتفعة؛ أضف مخرج هواء أو اجعل الماسورة تصعد باستمرار.',
  i_nodrain:'{name}: قاعدة صاعد أو نقطة منخفضة بلا محبس تصريف. أضف واحدًا ليمكن تفريغ هذا الجزء عند الإصلاح.', newdone:'رسم جديد فارغ: ابدأ بمصدر مياه من قائمة الرموز', k_bpump:'مجموعة مضخات تقوية (Booster)', k_tpump:'مضخة رفع / نقل (Transfer)',
  prole:'نوع المضخة', role_b:'تقوية: ترفع الضغط للمخارج', role_l:'رفع / نقل: تملأ خزانًا', role_bn:'تغذي المخارج مباشرة، عادة من خزان أرضي أو من الخط العمومي', role_ln:'ترفع المياه إلى خزان (علوي أو وسيط)؛ والخزان يغذي المخارج',
  pset:'عدد المضخات في المجموعة', arr1:'مفردة Simplex (مضخة واحدة)', arr2:'ثنائية Duplex (مضختان)', arr3:'ثلاثية Triplex (3 مضخات)', arr4:'رباعية Quadruplex (4 مضخات)',
  np:'المضخات العاملة (تعمل معًا)', npn:'الباقي احتياطي: تعمل عند تعطل مضخة عاملة أو صيانتها، ويُبدَّل التشغيل بين المضخات', stby:'احتياطي',
  parr:'توصيل المضخات العاملة', c_par:'على التوازي: تُجمع التدفقات', c_ser:'على التوالي: تُجمع الضغوط', c_parn:'كل مضخة عاملة تحمل التدفق ÷ عدد العاملة عند كامل رفع الضغط', c_sern:'كل مضخة تحمل كامل التدفق وتضيف نصيبها من الضغط', c_par1:'، توازي', c_ser1:'، توالي',
  o_pset:'المجموعة', o_psetv:'{d} عاملة + {s} احتياطي{c}', o_each:'كل مضخة عاملة', o_kwe:'القدرة، المضخات العاملة',
  i_nostandby:'{name}: لا توجد مضخة احتياطية. إذا تعطلت مضخة فقدت المخارج ضغطها؛ والمضخة الاحتياطية ممارسة معتادة.', i_liftnotank:'{name}: مضخة الرفع يجب أن تصب في خزان. للمخارج استخدم مضخة تقوية.', i_boosttank:'{name}: تملأ خزانًا فقط، فهي مضخة رفع (Transfer).', i_mainp:'{name}: أدخل أدنى ضغط للخط العمومي. يُستخدم 300 kPa حتى تدخله.', tu_notyet:'نفّذ هذه الخطوة أولًا، أو اضغط «تخطَّ هذه الخطوة»',
  tu_wc_h:'أضف مخرجًا', tu_wc:'ابحث عن المرحاض (WC) ضمن الأجهزة الصحية واسحبه إلى الرسم: يمين الخط العمومي وأعلى منه بنحو 3 m.',
  tu_tool_h:'اختر أداة المواسير', tu_tool:'المواسير تصل بين الرموز. اضغط «رسم ماسورة» في شريط الأدوات (أو المفتاح P).',
  tu_draw_h:'ارسم الماسورة', tu_draw:'اضغط على الخط العمومي واسحب إلى المرحاض ثم اترك. تأخذ الماسورة مسارًا بزوايا قائمة، ويؤخذ طولها من الرسم لأنه بمقياس حقيقي.',
  tu_res_h:'اقرأ النتائج', tu_res:'تظهر الضغوط الآن على الرسم. تعطي المربعات الضغط عند المخرج الحرج، والضغط الذي يحتاجه، وأعلى ضغط ساكن، وأعلى سرعة. الأخضر يعني أن المخرج يصله ما يكفي.',
  tu_valve_h:'أدخل محبسًا', tu_valve:'اسحب محبسًا، مثل «محبس بوابة»، إلى الماسورة. تضيء الماسورة عندما تقترب بما يكفي؛ اترك فيدخل المحبس في الماسورة ويُحسب فقده فورًا.',
  tu_move_h:'ارفع المرحاض', tu_move:'اسحب المرحاض إلى أعلى بمقدار متر أو أكثر. لاحظ هبوط ضغطه: نحو 9.8 kPa لكل متر ارتفاع.',
  tu_size_h:'غيّر مقاس ماسورة', tu_size:'انقر على ماسورة ثم غيّر «المقاس» في اللوحة. الماسورة الأصغر تفقد ضغطًا أكبر بالاحتكاك وتزيد فيها السرعة.',
  tu_auto_h:'دعه يحجم المواسير', tu_auto:'اضغط «تحجيم المواسير». يختار أصغر المقاسات التي تغذي كل المخارج مع إبقاء السرعات ضمن الحدود.',
  tu_level_h:'حدد منسوب طابق', tu_level:'اضغط «إضافة منسوب» ثم انقر على الرسم عند ارتفاع ما لرسم خط الطابق. انقر مرتين على اسمه لإعادة تسميته.',
  tu_tools_h:'شريط الأدوات', tu_tools:'التحديد، رسم ماسورة، إضافة منسوب، التحديد بالإطار؛ تراجع، إعادة، تكرار، تدوير، حذف؛ تكبير، ملاءمة، والالتقاط بالشبكة. ‎Ctrl+Z‎ يتراجع عن أي شيء.',
  tu_warn_h:'التحذيرات', tu_warn:'يُذكر هنا أي خطأ: ضغط منخفض أو مرتفع، سرعة عالية، تهوية ناقصة، مضخة على سحب، خزان صغير، وغيرها، مع اسم الرمز.',
  tu_ex_h:'الأمثلة', tu_ex:'تفتح قائمة «ابدأ» خمسة أمثلة، من تغذية مباشرة إلى مبنى من عشرة طوابق بخزانات ومضخات وخط راجع للمياه الساخنة، وفيها اختصارات لوحة المفاتيح.',
  tu_share_h:'المشاركة والطباعة', tu_share:'انسخ رابطًا يعيد فتح هذا الرسم تمامًا، أو اطبعه: يُطبع كما تراه على الشاشة.',
  tu_end_h:'أنت جاهز', tu_end:'ابنِ شبكتك الخاصة أو ابدأ من مثال. يُفحص كل تغيير وفق الكود الذي تختاره في أساس التصميم (IPC أو UPC) أثناء العمل. يمكنك إعادة هذه الجولة من «ابدأ».'
}};
/* text for the professional layer (English / Arabic). Units, codes and digits stay Latin. */
Object.assign(WPT.en, {
  r_dem:'Peak demand from the sources', dk:'Results', dk_q:'Filter the table', dk_copy:'Copy table', dk_copied:'Table copied: paste it into Excel', dk_nocopy:'The browser did not allow copying. Use the Excel export instead', dk_none:'Nothing to list',
  dt_checks:'Checks', dt_path:'Critical path', dt_out:'Outlets', dt_pipes:'Pipes', dt_equip:'Equipment', dt_mto:'Take-off', dt_cases:'Design cases',
  c_mk:'Mark', c_place:'Floor / zone', c_qty:'Qty', c_fu:'Fixture units', c_need:'Required', c_ok:'Result', c_grad:'Friction rate', c_start:'Start', c_lift:'Level', c_fric:'Pipe friction', c_fitl:'Outlets and bends', c_dev:'Item at the end', c_end:'End', c_vlim:'Velocity limit', c_duty:'Duty and data', c_runs:'Runs', c_case:'Case', c_crit:'Critical outlet', c_nshort:'Outlets short', c_nfast:'Pipes too fast',
  total:'Total', ex6:'Ring main: two joined risers, 4 floors', o_ring:'On a ring', ring_ok:'balanced within {e}', shut:'Ring pipe', shut_n:'Open', shut_y:'Closed', shutn:'Close it to see the building fed the other way round', i_shutno:'{name}: marked closed, but it is not part of a ring that can be balanced, so it is still treated as open.', cs_ring:'Worst ring pipe closed for repair', rp_ring:'Ring mains: {n} loops balanced by Newton’s method, remaining difference {e}.', rp_tbl:'Table', tu_share:'Copy a link that reopens this exact drawing. Under Project you can save it as a file, print a calculation report to sign, and export to Excel or CAD.', off:'Off', sh_mk:'Marks', o_bends:'Bends as drawn', k_bend:'bend', k_tpump:'Transfer (lifting) pump',
  d_res:'residual', d_stat:'static', d_each:'each', d_shaft:'shaft', d_mode_curve:'fixed speed', d_mode_out:'constant pressure (VFD)', d_mode_boost:'fixed rise', d_mode_head:'fixed head',
  st_err:'{n} errors to resolve. See Checks below.', st_warn:'{n} warnings to review.',
  ck_bad:'Error', ck_warn:'Warning', ck_info:'Advice', ck_acc:'Accepted', ck_show:'Show', ck_accb:'Accept…', ck_re:'Reopen', ck_why:'Reason', ck_ph:'Why is this acceptable? The reason is printed in the report', ck_save:'Accept', ck_none:'No findings: every check passes.', ck_lv:'Level', ck_t:'Finding',
  pa_to:'Path to', pa_crit:'The critical outlet', pa_sum:'Starts at {a} and arrives with {b}; {r} is required, so the margin is {m}. Pipe friction on the path: {dw} by Darcy-Weisbach, {hw} by Hazen-Williams.',
  pa_eq:'End = start + level − pipe friction − outlets and bends ± item at the end (valve, meter, pump...). The path begins at the source or at the last open tank, where the pressure starts again.', pa_xl:'Path to {m}. Required {r}. The Start, End and Total cells are formulas.',
  ch_len:'Length along the path', ch_head:'Level and head', ch_hgl:'Hydraulic grade', ch_need:'Needed at outlet', ch_pipe:'Pipe level', ch_path:'Hydraulic grade line along the path', ch_ph:'Pressure rise', ch_pump:'Pump and system curves', ch_pc:'Pump', ch_sys:'System',
  ch_pumpn:'Duty: {q} at {h}. The system needs {n} to serve {t} ({s} of it static), so the pump has {m} to spare.', ch_pumpo:'Left to itself it would settle at {q}, {h}.',
  mt_p:'Pipe', mt_i:'Fittings, valves and equipment', mt_n:'Net quantities from the drawing. A bend in a pipe counts as one elbow. Add your own allowance for waste, couplings and supports.',
  cs_n:'The same drawing, solved again under harder conditions. A pump set to a constant outlet pressure holds it in every case, so check its duty flow too.', cs_base:'Design case', cs_main:'City main 10 % lower', cs_dem:'Peak demand 20 % higher', cs_age:'Pipes after years of use (rougher bore)', cs_pump:'One duty pump out of service (sets without a standby)', cs_all:'Lower main, higher demand and aged pipes together', cs_ok:'Every outlet served', cs_fail:'Outlets short',
  b_code:'Code, units and demand', b_lim:'Limits and temperatures', b_loss:'Losses', b_mat:'Pipe materials', s_un:'Units', s_si:'Metric (kPa, l/s, m)', s_us:'US (psi, gpm, ft)', s_rmax:'Max friction rate', s_rmaxn:'Also used by Size pipes. Leave empty for no limit', s_age:'Pipe condition', s_agen:'Aged uses typical long-service roughness and C values', age_new:'New pipe', age_aged:'Aged pipe', s_bend:'Bends drawn in a pipe', bend_on:'Count each as an elbow (K 0.75)', bend_off:'Do not count (I add them by hand)',
  pj:'Project', pj_un:'Untitled project', pj_h:'Project details', pj_det:'Project details', pj_dets:'Name, client, engineer, revision, assumptions', pj_name:'Project name', pj_no:'Project number', pj_client:'Client', pj_loc:'Location', pj_co:'Company', pj_by:'Prepared by', pj_chk:'Checked by', pj_app:'Approved by', pj_rev:'Revision', pj_date:'Date', pj_stat:'Status (for example: for review)', pj_notes:'Assumptions and notes',
  pj_note:'Printed in the report and saved with the drawing, in its file and in its link. Anyone you send the link to can read them.', pj_ok:'Save details', pj_open:'Open a project file', pj_opens:'Or drop the file on the drawing', pj_save:'Save project file', pj_last:'Reopen my last drawing', pj_saved:'Project file saved to your downloads', pj_opened:'Project opened', pj_badfile:'This is not a PressureSimulator project file', pj_conf:'Replace the drawing on screen with this file? You can undo it.',
  rep:'Calculation report', rep_s:'Title block, code checks, calculations, schedules', ex_xls:'Export to Excel', ex_xlss:'All schedules, with formulas in the calculation', ex_dxf:'Export to CAD (DXF)', ex_dxfs:'True scale in millimetres, one layer per system', ex_done:'File saved to your downloads',
  xl_sum:'Summary', rp_h:'Water supply pressure calculation', rp_res:'Result', rp_vok:'Every outlet receives its required flow and pressure, and no check is open.', rp_vbad:'{n} outlets do not reach their required pressure.', rp_sum:'{o} outlets and {p} pipes checked. Peak demand from the sources: {q}.', rp_comp:'Checks against the code and design limits', rp_compn:'Automatic checks on this drawing. They do not replace a full review by the engineer of record.', co_req:'Requirement', co_ref:'Reference', co_ok:'Pass', co_na:'Not applicable', co_warn:'Review', co_bad:'Fail', co_info:'Advice', co_acc:'Accepted by the engineer', rp_find:'Findings', rp_draw:'Drawing', rp_drawn:'Levels and lengths to scale. Marks match the schedules. Numbers above the symbols are residual pressures.', rp_path:'Calculation to the critical outlet, {m}', rp_out:'Outlet schedule', rp_pipes:'Pipe schedule', rp_equip:'Equipment schedule', rp_meth:'Method, limits and sign-off',
  rp_metht:'Demand: fixture units and the demand table of the selected code, never less than the largest single outlet served. Friction: Darcy-Weisbach with the Colebrook-White friction factor, or Hazen-Williams, on real bores. Valves, fittings and bends: K values on the velocity head; meters, valves and heaters: rated loss scaled by the square of the flow. Water properties follow its temperature.',
  rp_lim:'Ring mains of pipe, fittings and shut-off valves are balanced; loops through equipment or with two sources are not, and are reported as errors. Ring pipes carry the code demand for their share of the fixture units, which is on the safe side. Water hammer, noise and pipe stress are not calculated. K values and equipment data are typical unless entered: confirm them against the manufacturers’ data.', rp_sig:'Signature and date', rp_by:'Calculated with PressureSimulator (beta) · abolbeil.com', rp_print:'Print or save as PDF', rp_close:'Close', rs_draw:'Drawing', rs_path:'Critical path', rs_sched:'Schedules', rs_mto:'Take-off', rs_cases:'Design cases',
  r_press:'Residual pressure at every outlet', r_static:'Static pressure at outlets', r_velo:'Pipe velocity', r_service:'Smallest water service', r_branch:'Supply size to flush-valve fixtures', r_relief:'Temperature and pressure relief on storage heaters', r_expan:'Thermal expansion in closed systems', r_hotlen:'Hot pipe length to each outlet', r_temper:'Temperature at public lavatories', r_mix:'Mixing valve supplies', r_hotcold:'Hot and cold supply to fixtures', r_hammer:'Water hammer arrestors', r_cross:'Cross-connection and system separation', r_iso:'Isolating valves', r_boost:'Booster low-suction cutoff', r_pump:'Pump duty, suction, standby and vessel', r_tank:'Tank filling and levels', r_circ:'Hot-water circulation', r_equip:'Equipment within its ratings', r_vent:'Air vents and drain points', r_model:'Drawing and input data'
});
Object.assign(WPT.ar, {
  r_dem:'الطلب الأقصى من المصادر', dk:'النتائج', dk_q:'تصفية الجدول', dk_copy:'نسخ الجدول', dk_copied:'نُسخ الجدول: الصقه في Excel', dk_nocopy:'لم يسمح المتصفح بالنسخ. استخدم التصدير إلى Excel', dk_none:'لا يوجد ما يُعرض',
  dt_checks:'الفحوص', dt_path:'المسار الحرج', dt_out:'المخارج', dt_pipes:'المواسير', dt_equip:'المعدات', dt_mto:'حصر الكميات', dt_cases:'حالات التصميم',
  c_mk:'الرمز', c_place:'الطابق / المنطقة', c_qty:'العدد', c_fu:'وحدات التجهيزات', c_need:'المطلوب', c_ok:'النتيجة', c_grad:'معدل الاحتكاك', c_start:'البداية', c_lift:'المنسوب', c_fric:'احتكاك الماسورة', c_fitl:'التفرعات والأكواع', c_dev:'العنصر في النهاية', c_end:'النهاية', c_vlim:'حد السرعة', c_duty:'التشغيل والبيانات', c_runs:'القطع', c_case:'الحالة', c_crit:'المخرج الحرج', c_nshort:'مخارج ناقصة', c_nfast:'مواسير سريعة',
  total:'المجموع', ex6:'شبكة حلقية: صاعدان متصلان، 4 طوابق', o_ring:'ضمن حلقة', ring_ok:'موزونة بفرق {e}', shut:'ماسورة الحلقة', shut_n:'مفتوحة', shut_y:'مغلقة', shutn:'أغلقها لترى المبنى يُغذى من الجهة الأخرى', i_shutno:'{name}: مضبوطة كمغلقة، لكنها ليست ضمن حلقة يمكن توزيع تدفقها، فتُعامل كمفتوحة.', cs_ring:'إغلاق أسوأ ماسورة في الحلقة للصيانة', rp_ring:'الشبكات الحلقية: عدد الحلقات الموزونة بطريقة Newton هو {n}، والفرق المتبقي {e}.', rp_tbl:'جدول', tu_share:'انسخ رابطًا يعيد فتح هذا الرسم تمامًا. ومن قائمة «المشروع» يمكنك حفظه ملفًا، وطباعة تقرير حسابي للتوقيع، والتصدير إلى Excel أو CAD.', off:'بلا حد', sh_mk:'الرموز', o_bends:'الأكواع كما رُسمت', k_bend:'كوع', k_tpump:'مضخة نقل (رفع)',
  d_res:'أثناء التدفق', d_stat:'ساكن', d_each:'لكل مضخة', d_shaft:'على العمود', d_mode_curve:'سرعة ثابتة', d_mode_out:'ضغط ثابت (VFD)', d_mode_boost:'رفع ثابت', d_mode_head:'ارتفاع ثابت',
  st_err:'أخطاء يجب حلها: {n}. انظر الفحوص أدناه.', st_warn:'تحذيرات للمراجعة: {n}.',
  ck_bad:'خطأ', ck_warn:'تحذير', ck_info:'نصيحة', ck_acc:'مقبول هندسيًا', ck_show:'أظهره', ck_accb:'قبول…', ck_re:'إعادة فتح', ck_why:'السبب', ck_ph:'لماذا هذا مقبول؟ يُطبع السبب في التقرير', ck_save:'قبول', ck_none:'لا ملاحظات: كل الفحوص ناجحة.', ck_lv:'المستوى', ck_t:'الملاحظة',
  pa_to:'المسار إلى', pa_crit:'المخرج الحرج', pa_sum:'يبدأ عند {a} ويصل {b}، والمطلوب {r}، فالهامش {m}. احتكاك المواسير على المسار: {dw} حسب Darcy-Weisbach، و{hw} حسب Hazen-Williams.',
  pa_eq:'النهاية = البداية + المنسوب − احتكاك الماسورة − التفرعات والأكواع ± العنصر في النهاية (محبس، عداد، مضخة...). يبدأ المسار من المصدر أو من آخر خزان مفتوح، حيث يبدأ الضغط من جديد.', pa_xl:'المسار إلى {m}. المطلوب {r}. خلايا البداية والنهاية والمجموع معادلات.',
  ch_len:'الطول على المسار', ch_head:'المنسوب والضاغط', ch_hgl:'خط الضاغط', ch_need:'المطلوب', ch_pipe:'منسوب الماسورة', ch_path:'خط التدرج الهيدروليكي على المسار', ch_ph:'رفع الضغط', ch_pump:'منحنيات المضخة والنظام', ch_pc:'المضخة', ch_sys:'النظام',
  ch_pumpn:'التشغيل: {q} عند {h}. يحتاج النظام {n} لخدمة {t} (منها {s} ساكنة)، ففائض المضخة {m}.', ch_pumpo:'لو تُركت وحدها لاستقرت عند {q} و{h}.',
  mt_p:'المواسير', mt_i:'القطع والمحابس والمعدات', mt_n:'كميات صافية من الرسم. كل انحناء في ماسورة يُحسب كوعًا واحدًا. أضف نسبتك للهدر والوصلات والحوامل.',
  cs_n:'الرسم نفسه محسوبًا من جديد في ظروف أصعب. المضخة المضبوطة على ضغط خروج ثابت تحافظ عليه في كل الحالات، فافحص تدفق تشغيلها أيضًا.', cs_base:'حالة التصميم', cs_main:'ضغط الخط العمومي أقل بنسبة 10 %', cs_dem:'الطلب الأقصى أعلى بنسبة 20 %', cs_age:'المواسير بعد سنوات من الاستخدام (خشونة أعلى)', cs_pump:'تعطل مضخة عاملة (للمجموعات بلا احتياط)', cs_all:'ضغط أقل وطلب أعلى ومواسير قديمة معًا', cs_ok:'كل المخارج مخدومة', cs_fail:'مخارج ناقصة',
  b_code:'الكود والوحدات والطلب', b_lim:'الحدود ودرجات الحرارة', b_loss:'الفواقد', b_mat:'مواد المواسير', s_un:'الوحدات', s_si:'مترية (kPa, l/s, m)', s_us:'أمريكية (psi, gpm, ft)', s_rmax:'أقصى معدل احتكاك', s_rmaxn:'يستخدمه أيضًا زر تحديد المقاسات. اتركه فارغًا لعدم التحديد', s_age:'حالة المواسير', s_agen:'المواسير القديمة تستخدم قيمًا معتادة للخشونة وC بعد الخدمة الطويلة', age_new:'مواسير جديدة', age_aged:'مواسير قديمة', s_bend:'الانحناءات المرسومة في الماسورة', bend_on:'يُحسب كل منها كوعًا (K 0.75)', bend_off:'لا تُحسب (أضيفها يدويًا)',
  pj:'المشروع', pj_un:'مشروع بلا اسم', pj_h:'بيانات المشروع', pj_det:'بيانات المشروع', pj_dets:'الاسم والعميل والمهندس والمراجعة والافتراضات', pj_name:'اسم المشروع', pj_no:'رقم المشروع', pj_client:'العميل', pj_loc:'الموقع', pj_co:'الشركة', pj_by:'إعداد', pj_chk:'مراجعة', pj_app:'اعتماد', pj_rev:'رقم المراجعة', pj_date:'التاريخ', pj_stat:'الحالة (مثل: للمراجعة)', pj_notes:'الافتراضات والملاحظات',
  pj_note:'تُطبع في التقرير وتُحفظ مع الرسم، في ملفه وفي رابطه. كل من ترسل إليه الرابط يستطيع قراءتها.', pj_ok:'حفظ البيانات', pj_open:'فتح ملف مشروع', pj_opens:'أو أسقط الملف على الرسم', pj_save:'حفظ ملف المشروع', pj_last:'إعادة فتح آخر رسم لي', pj_saved:'حُفظ ملف المشروع في التنزيلات', pj_opened:'فُتح المشروع', pj_badfile:'هذا ليس ملف مشروع من محاكي ضغط الماء', pj_conf:'هل تستبدل الرسم الحالي بهذا الملف؟ يمكنك التراجع.',
  rep:'التقرير الحسابي', rep_s:'بيانات المشروع وفحوص الكود والحسابات والجداول', ex_xls:'تصدير إلى Excel', ex_xlss:'كل الجداول، مع معادلات في الحساب', ex_dxf:'تصدير إلى CAD (DXF)', ex_dxfs:'مقياس حقيقي بالملليمتر، طبقة لكل نظام', ex_done:'حُفظ الملف في التنزيلات',
  xl_sum:'الملخص', rp_h:'حساب ضغط تغذية المياه', rp_res:'النتيجة', rp_vok:'كل مخرج يحصل على التدفق والضغط المطلوبين، ولا توجد ملاحظات مفتوحة.', rp_vbad:'عدد المخارج التي لا تبلغ الضغط المطلوب: {n}.', rp_sum:'المخارج المفحوصة: {o}، والمواسير: {p}. الطلب الأقصى من المصادر: {q}.', rp_comp:'الفحوص مقابل الكود وحدود التصميم', rp_compn:'فحوص آلية على هذا الرسم. لا تغني عن المراجعة الكاملة من المهندس المسؤول.', co_req:'المتطلب', co_ref:'المرجع', co_ok:'ناجح', co_na:'لا ينطبق', co_warn:'للمراجعة', co_bad:'غير ناجح', co_info:'نصيحة', co_acc:'مقبول من المهندس', rp_find:'الملاحظات', rp_draw:'الرسم', rp_drawn:'المناسيب والأطوال بمقياس حقيقي. الرموز تطابق الجداول. الأرقام فوق الرموز هي الضغوط أثناء التدفق.', rp_path:'الحساب حتى المخرج الحرج، {m}', rp_out:'جدول المخارج', rp_pipes:'جدول المواسير', rp_equip:'جدول المعدات', rp_meth:'الطريقة والحدود والتوقيع',
  rp_metht:'الطلب: وحدات التجهيزات وجدول الطلب في الكود المختار، ولا يقل عن أكبر مخرج منفرد. الاحتكاك: Darcy-Weisbach مع معامل Colebrook-White، أو Hazen-Williams، على الأقطار الداخلية الحقيقية. المحابس والقطع والأكواع: قيم K على ضاغط السرعة. العدادات والمحابس والسخانات: الفقد المقنن مضروبًا في مربع نسبة التدفق. خواص الماء تتبع درجة حرارته.',
  rp_lim:'تُوزَّع التدفقات في الحلقات المكوّنة من مواسير وقطع ومحابس عزل؛ أما الحلقات المارة بمعدات أو ذات المصدرين فلا تُحسب وتُذكر كأخطاء. تحمل مواسير الحلقة طلب الكود لنصيبها من وحدات التجهيزات، وهذا في جانب الأمان. لا تُحسب المطرقة المائية ولا الضوضاء ولا إجهادات المواسير. قيم K وبيانات المعدات قيم معتادة ما لم تُدخلها: تأكد منها من بيانات الصانعين.', rp_sig:'التوقيع والتاريخ', rp_by:'حُسب بواسطة محاكي ضغط الماء (نسخة تجريبية) · abolbeil.com', rp_print:'طباعة أو حفظ PDF', rp_close:'إغلاق', rs_draw:'الرسم', rs_path:'المسار الحرج', rs_sched:'الجداول', rs_mto:'الكميات', rs_cases:'حالات التصميم',
  r_press:'الضغط أثناء التدفق عند كل مخرج', r_static:'الضغط الساكن عند المخارج', r_velo:'السرعة في المواسير', r_service:'أصغر مقاس لخط التغذية', r_branch:'مقاس تغذية تجهيزات محبس الدفق', r_relief:'صمام أمان الحرارة والضغط على سخانات التخزين', r_expan:'التمدد الحراري في الأنظمة المغلقة', r_hotlen:'طول ماسورة الماء الساخن حتى كل مخرج', r_temper:'درجة الحرارة عند المغاسل العامة', r_mix:'تغذية محابس الخلط', r_hotcold:'التغذية الباردة والساخنة للتجهيزات', r_hammer:'مانعات المطرقة المائية', r_cross:'منع التلوث والفصل بين الأنظمة', r_iso:'محابس العزل', r_boost:'فصل المضخة عند انخفاض ضغط السحب', r_pump:'تشغيل المضخات والسحب والاحتياط ووعاء الضغط', r_tank:'ملء الخزانات ومناسيبها', r_circ:'تدوير الماء الساخن', r_equip:'المعدات ضمن حدودها المقننة', r_vent:'محابس الهواء ونقاط التصريف', r_model:'الرسم والبيانات المدخلة'
});
/* ===== Water supply pressure: editor (true-scale elevation drawing) ===== */
(()=>{
'use strict';
const host = document.getElementById('wp'); if(!host) return;
const HASH_AT_LOAD = location.hash;
const E = WPE, LANG = (document.documentElement.lang||'en').slice(0,2)==='ar' ? 'ar' : 'en', T = WPT[LANG];
const tr = (k,o)=>{ let s = T[k]!=null ? T[k] : (WPT.en[k]!=null ? WPT.en[k] : k); if(o) for(const x in o) s = s.split('{'+x+'}').join(o[x]); return s; };
const f = (v,d)=> Number.isFinite(v) ? v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/^-(?=[0.,]*$)/,'') : '—';
/* units: the engine always works in SI. The display can be US customary; numbers with a unit are converted on the way out, typed values on the way in */
const UN = {'kPa':['psi',0.1450377,0,1], 'Pa/m':['psi/100ft',0.00442075,0,2], 'kPa/m':['psi/ft',0.0442075,0,3], 'l/s':['gpm',15.850323,0,1], 'l/h':['gph',0.264172,0,1], 'm/s':['ft/s',3.28084,0,1], 'm³/h':['gpm',4.402868,0,1], 'm³':['gal',264.172,0,0],
  'm':['ft',3.28084,0,1], 'mm':['in',0.0393701,0,3], 'L':['gal',0.264172,0,1], 'kW':['hp',1.341022,0,2], 'W/m':['BTU/h·ft',1.039957,0,1], 'W':['BTU/h',3.412142,0,0], '°C':['°F',1.8,32,0]};
const US = ()=> ST.set.un==='us', uv = (v,u)=> US() && UN[u] && Number.isFinite(v) ? v*UN[u][1]+UN[u][2] : v, uu = u=> US() && UN[u] ? UN[u][0] : (u||''), ud = (u,d)=> US() && UN[u] ? UN[u][3] : d;
const fu = (v,u,d)=> f(uv(v,u), ud(u,d));   // number only, in the display unit
const URX = /((?:[-+]?\d[\d,]*\.?\d*\s*(?:×|\/|–)\s*)*[-+]?\d[\d,]*\.?\d*)\s?(kPa\/m|kPa|Pa\/m|l\/s|l\/h|m\/s|m³\/h|m³|mm|kW|W\/m|°C|m|L|W)(?![\w³\/"(])/g;
const NUR = new RegExp('((?:[-+−]?\\d[\\d,]*\\.?\\d*\\s*(?:×|\\/|–)\\s*)*[-+−]?\\d[\\d,]*\\.?\\d*)\\s?('+[...Object.keys(UN),...Object.values(UN).map(x=>x[0])].sort((a,b)=>b.length-a.length).join('|')+')(?![\\w³\\/"(])','g');
const uTxt = t => LANG==='ar' ? String(uTx0(t)).replace(NUR,'\u2066$&\u2069') : uTx0(t);   // in Arabic text a number and its unit stay in left-to-right order
function uTx0(t){ if(!US()) return t;
  t = String(t).replace(/[\d.]+ (?:m|kPa|°C) \(([\d.]+ (?:ft|psi|°F))\)/g,'$1').replace(/([\d.]+ psi) \([\d.]+ kPa\)/g,'$1');
  return t.replace(URX,(all,nums,u)=> nums.replace(/[-+]?\d[\d,]*\.?\d*/g, x=>{ const v=+x.replace(/,/g,''); return (x[0]==='+'&&v>=0?'+':'')+f(v*UN[u][1]+UN[u][2], UN[u][3]); })+' '+UN[u][0]); }
const esc = s=> String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

/* ---------- styles (scoped) ---------- */
const css = `
#wp{--hotc:light-dark(#c62828,#ff7a7a);--warmc:light-dark(#8e24aa,#d59be3);--npc:light-dark(#2e7d32,#7bd389);--cold:var(--blue);--sel:light-dark(#e07800,#ffb020)}
#wp .wpbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
#wp .wpbar .grp{display:flex;gap:4px;margin:0;padding:0}
#wp .wpbar .sep{width:1px;height:26px;background:var(--line);margin:0 4px}
#wp .ib{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:var(--card);font:600 13.5px "IBM Plex Sans",sans-serif;white-space:nowrap}
#wp .ib svg{width:17px;height:17px;flex:none}
#wp .ib:hover{border-color:var(--blue)}
#wp .ib:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#wp .ib[aria-pressed=true]{background:var(--blue);border-color:var(--blue);color:light-dark(#fff,#06121f)}
#wp .ib[disabled]{opacity:.4;pointer-events:none}
#wp .ib.icon span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
#wp select.ib{appearance:auto;padding:6px 8px}
#wp .wpgrid{display:grid;grid-template-columns:204px minmax(0,1fr) 330px;gap:14px;align-items:start}
@media(max-width:1180px){#wp .wpgrid{grid-template-columns:180px minmax(0,1fr)}#wp .wpprops{grid-column:1/-1}}
@media(max-width:760px){#wp .wpgrid{grid-template-columns:1fr}}
#wp .wppal{padding:12px;max-height:calc(clamp(420px,66vh,720px) + 44px);overflow-y:auto;scrollbar-width:thin}
@media(max-width:760px){#wp .wppal{max-height:none}}
#wp .wppal h4{margin:12px 2px 6px;font:600 12px "IBM Plex Sans",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
#wp .wppal h4:first-of-type{margin-top:2px}
#wp .wppal .psrch{width:100%;box-sizing:border-box;margin:2px 0 6px;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:var(--bg,transparent);color:var(--ink);font:inherit;font-size:14px}
#wp .wppal .psrch:focus{outline:2px solid var(--blue);outline-offset:1px}
#wp .wppal .pi.hit{outline:2px solid var(--blue);outline-offset:-2px}
#wp .wppal [hidden]{display:none!important}
#wp .pl{display:grid;gap:3px}
#wp .pi{all:unset;cursor:grab;display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:8px;font-size:13.5px;line-height:1.2;touch-action:pan-y;user-select:none;-webkit-user-select:none}
#wp .pi:hover{background:color-mix(in srgb,var(--blue) 10%,transparent)}
#wp .pi:focus-visible{outline:2px solid var(--blue)}
#wp .pi svg{width:28px;height:28px;flex:none;overflow:visible}
#wp .hint2{font-size:12.5px}
@media(max-width:760px){#wp .pl{grid-auto-flow:column;grid-auto-columns:max-content;overflow-x:auto;padding-bottom:4px}#wp .pi{flex-direction:column;gap:3px;font-size:11.5px;max-width:86px;text-align:center;white-space:normal;touch-action:pan-x}}
#wp .wpcv{position:relative;padding:0}
#wp .wpcv .toggles{display:flex;flex-wrap:wrap;gap:6px 14px;padding:8px 12px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)}
#wp .wpcv .toggles label{display:inline-flex;gap:7px;align-items:center;cursor:pointer;min-height:28px;padding:0 4px;border-radius:6px}
#wp .wpcv .toggles input{accent-color:var(--blue);width:18px;height:18px;margin:0}
#wp .stage{position:relative;height:clamp(420px,66vh,720px);overflow:hidden;border-radius:0 0 16px 16px}
#wp .stage svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;cursor:default}
#wp .stage.m-pipe svg,#wp .stage.m-level svg{cursor:crosshair}
#wp .stage .cvhint{position:absolute;left:62px;bottom:8px;right:120px;font-size:12px;color:var(--muted);pointer-events:none;text-align:start}
#wp .stage input.lbl{position:absolute;z-index:3;font:600 13px "IBM Plex Sans",sans-serif;padding:3px 6px;border:2px solid var(--blue);border-radius:7px;background:var(--card);color:inherit;width:160px;transform:translate(-50%,0)}
#wp .ghost{position:fixed;z-index:50;pointer-events:none;width:34px;height:34px;transform:translate(-50%,-50%);opacity:.85}
#wp .wpprops{padding:14px 16px;max-height:calc(clamp(420px,66vh,720px) + 44px);overflow-y:auto;scrollbar-width:thin;box-sizing:border-box}
@media(max-width:1180px){#wp .wpprops{max-height:none}}
#wp .wpprops h3{display:flex;justify-content:space-between;gap:8px;align-items:center}
#wp .wpprops .f{grid-template-columns:minmax(0,1fr) 100px 52px;gap:8px}
#wp .wpprops .f.w2{grid-template-columns:1fr;gap:4px}
#wp .wpprops details .grp{margin-top:10px}
#wp .wpprops .f.w2 select{text-align:start;text-align-last:auto;font:600 13.5px "IBM Plex Sans",sans-serif}
#wp .wpprops .f input[type=text]{text-align:start;font-family:"IBM Plex Sans",sans-serif}
#wp .wpprops .ro{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 10px;font-size:13.5px;margin:10px 0;padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--blue) 6%,transparent);border:1px solid var(--line)}
#wp .wpprops .ro span{color:var(--muted)}
#wp .wpprops .ro b{font:600 14px "IBM Plex Mono",monospace;text-align:end;overflow-wrap:anywhere;max-width:100%;direction:ltr;unicode-bidi:isolate}
html[dir=rtl] #wp .wpprops .ro b{text-align:left}
#wp .wpprops .ro b.ok{color:var(--ok)} #wp .wpprops .ro b.bad{color:var(--bad)} #wp .wpprops .ro b.warn{color:var(--warn)}
#wp .wpprops .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#wp .wpprops details{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}
#wp .wpprops summary{cursor:pointer;font-weight:600;font-size:14px}
#wp .ib.danger{color:var(--bad)}
#wp .wpres{margin-top:14px}
#wp .status small{display:block;font-weight:500;color:inherit;opacity:.9;margin-top:2px}
#wp .status{align-items:flex-start}
#wp .status::before{margin-top:5px}
#wp .wpwarn{display:grid;gap:6px;margin-bottom:12px}
#wp .wpwarn .status{margin:0;font-weight:500;font-size:14px;padding:8px 12px;cursor:pointer}
#wp .wpwarn .status b{font-weight:600}
#wp .wpwarn button.more{all:unset;cursor:pointer;color:var(--blue);font-weight:600;font-size:13.5px;justify-self:start}
#wp .wptab{overflow-x:auto}
#wp .wptab table{min-width:520px}
#wp table.ref td.mono{white-space:nowrap}
#wp table.ref td.ok{color:var(--ok);font-weight:600} #wp table.ref td.bad{color:var(--bad);font-weight:600} #wp table.ref td.warn{color:var(--warn);font-weight:600}
#wp table.ref tbody tr{cursor:pointer}
#wp table.ref tbody tr:hover td{background:color-mix(in srgb,var(--blue) 6%,transparent)}
.wpsvg text{font-family:"IBM Plex Sans",sans-serif;fill:var(--draw);paint-order:stroke;stroke:var(--card);stroke-width:3.5px;stroke-linejoin:round}
.wpsvg .sym text{stroke:none}
.wpsvg .mono{font-family:"IBM Plex Mono",monospace}
.wpsvg .grid{stroke:var(--line);stroke-width:1;opacity:.55}
.wpsvg .ruler{stroke:var(--muted);stroke-width:1}
.wpsvg .rt{fill:var(--muted);font-size:11px}
.wpsvg .lv{stroke:var(--muted);stroke-width:1.2;stroke-dasharray:7 5}
.wpsvg .lv.sel{stroke:var(--sel);stroke-width:2}
.wpsvg .lvt{font-size:12px;font-weight:600;fill:var(--muted)}
.wpsvg .pp{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke:var(--cold)}
.wpsvg .pp.hot{stroke:var(--hotc)}
.wpsvg .pp.warm{stroke:var(--warmc)}
.wpsvg .pp.shut{stroke-dasharray:2 7;opacity:.7}
.wpsvg .pp.np{stroke:var(--npc);stroke-dasharray:10 4}
#wp .fbtn{grid-column:1/-1;margin:4px 0 8px}
#wp .wbtn{display:block;width:100%;min-height:36px;padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;font-size:13.5px;font-weight:600;text-align:center;cursor:pointer;white-space:normal}
#wp .wbtn:hover{border-color:var(--blue)}
#wp .wbtn:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#wp.wpfull{position:fixed;inset:0;z-index:55;margin:0;max-width:none;overflow:auto;padding:10px 12px;background:var(--bg,#0b1220);box-sizing:border-box}
#wp.wpfull .wpgrid{grid-template-columns:220px minmax(0,1fr) 330px}
#wp.wpfull .stage{height:calc(100vh - 176px);min-height:420px}
#wp.wpfull .wppal{max-height:calc(100vh - 110px)}
#wp.wpfull .wpprops{max-height:calc(100vh - 110px);overflow:auto}
@media(max-width:1100px){#wp.wpfull .wpgrid{grid-template-columns:180px minmax(0,1fr)}}
@media(max-width:760px){#wp.wpfull .wpgrid{grid-template-columns:1fr}#wp.wpfull .stage{height:calc(100vh - 190px)}}
html.wpfull-on{overflow:hidden}
#wp .wpprint{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}
#wp .wpprint .box{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:18px 20px;width:min(420px,100%);box-shadow:0 20px 60px rgba(0,0,0,.4)}
#wp .wpprint h3{margin:0 0 12px}
#wp .wpprint .f{display:grid;grid-template-columns:9em 1fr;gap:8px;align-items:center;margin:8px 0}
#wp .wpprint select{font:inherit;padding:6px 8px}
#wp .wpprint .row{display:flex;gap:8px;margin-top:14px}
#wp .pbar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:-4px 0 10px;font-size:.85rem}
#wp .pbar[hidden]{display:none}
#wp .pbar label{display:flex;gap:4px;align-items:center}
#wp .pbar select{font:inherit;padding:2px 4px}
.wpsvg .pp.vw{stroke:var(--warn)}
#wp #wa_ex{width:12.5rem;max-width:100%;text-overflow:ellipsis}
#wp .wpbar .brk{flex-basis:100%;height:0}
@media (max-width:560px){#wp .wpbar .grp{flex-wrap:wrap}}
.wpsvg .zn{fill:none;stroke:color-mix(in srgb,var(--ink) 55%,transparent);stroke-width:1.4px;stroke-dasharray:7 5;pointer-events:none}
.wpsvg .zn.sel{stroke:var(--sel);stroke-width:2.2}
.wpsvg .znt{font:600 11px "IBM Plex Mono",monospace;letter-spacing:.05em;fill:color-mix(in srgb,var(--ink) 80%,transparent);stroke:var(--card);stroke-width:5px;paint-order:stroke;pointer-events:none}
.wpsvg .znh{fill:var(--sel);stroke:var(--card);stroke-width:2;cursor:nwse-resize}
.wpsvg .snapp{fill:none;stroke:var(--sel);stroke-width:12;stroke-opacity:.28;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.wpsvg .box.zbox{stroke-dasharray:8 5;fill:color-mix(in srgb,var(--sel) 8%,transparent)}
.wpsvg .snapc{fill:none;stroke:var(--sel);stroke-width:2.5;pointer-events:none}
.wpsvg .pp.ret{stroke-dasharray:1 6;stroke-width:3.6px}
.wpsvg .ph{fill:none;stroke:transparent;stroke-width:16;cursor:pointer}
.wpsvg .psel{fill:none;stroke:var(--sel);stroke-width:3;stroke-dasharray:5 4}
.wpsvg .pflow{fill:none;stroke:#ffffffc0;stroke-width:1.6;stroke-dasharray:2 12;stroke-linecap:round;animation:wpflow 1.1s linear infinite;pointer-events:none}
@keyframes wpflow{to{stroke-dashoffset:-28}}
.wpsvg .plab{font-size:10.5px;fill:var(--muted)}
.wpsvg .sym{color:var(--draw)}
.wpsvg .sym .bg{fill:var(--card)}
.wpsvg .nd{cursor:move}
.wpsvg .ring{fill:none;stroke:var(--sel);stroke-width:2.4}
.wpsvg .crit{fill:none;stroke:var(--bad);stroke-width:2;stroke-dasharray:3 3}
.wpsvg .nlab{font-size:11.5px;font-weight:600}
.wpsvg .pv{font-family:"IBM Plex Mono",monospace;font-size:11.5px;font-weight:600}
.wpsvg .pv.ok{fill:var(--ok)} .wpsvg .pv.bad{fill:var(--bad)} .wpsvg .pv.warn{fill:var(--warn)}
.wpsvg .psv{font-family:"IBM Plex Mono",monospace;font-size:10.5px;fill:var(--muted)}
.wpsvg .col{fill:color-mix(in srgb,var(--blue) 22%,transparent);stroke:var(--blue);stroke-width:1}
.wpsvg .col.bad{fill:color-mix(in srgb,var(--bad) 20%,transparent);stroke:var(--bad)}
.wpsvg .rub{stroke:var(--sel);stroke-width:2;stroke-dasharray:5 4;fill:none}
.wpsvg .box{fill:color-mix(in srgb,var(--sel) 10%,transparent);stroke:var(--sel);stroke-dasharray:4 3}
.wpsvg .sbar{stroke:var(--draw);stroke-width:2}
@media (prefers-reduced-motion:reduce){.wpsvg .pflow{animation:none;display:none}}
@media print{#toast,.toast{display:none!important}main,.band{padding-top:0!important;padding-bottom:0!important}.wrap,main,section,.tool,.card:has(#wp){max-width:none!important;width:auto!important;margin-left:0!important;margin-right:0!important;padding-left:0!important;padding-right:0!important}#wp .wpprint,#wp .wpbar,#wp .pbar,#wp .wppal,#wp .wpprops,#wp .toggles,#wp .cvhint,#wp .wpwarn button.more{display:none!important}html.pr-draw .tool header p{display:none!important}html.pr-draw #wp .wpres,html.pr-draw #wp .dock,html.pr-sum #wp .dock,#wp .dtabs,#wp .dtools,#wp .ackb{display:none!important}#wp .dpan{display:block!important;max-height:none!important;overflow:visible!important}#wp .stage{border:0;box-shadow:none}#wp .wpgrid{display:block}#wp .stage{height:auto}#wp .stage svg{height:100%}#wp .wpcv{break-inside:avoid}#wp .wpwarn .status{break-inside:avoid}}
`;
const sty = document.createElement('style'); sty.textContent = css + '\n#wp .wpstart{position:relative}\n#wp #wa_start{background:color-mix(in srgb,var(--blue) 14%,var(--card));border-color:color-mix(in srgb,var(--blue) 45%,var(--line))}\n#wp .wpmenu{position:absolute;inset-inline-start:0;top:calc(100% + 6px);z-index:30;min-width:270px;padding:6px;border-radius:12px;border:1px solid var(--line);background:var(--card);box-shadow:0 14px 40px rgba(0,0,0,.28)}\n#wp .wpmenu button{all:unset;box-sizing:border-box;cursor:pointer;display:grid;grid-template-columns:22px 1fr;gap:2px 10px;align-items:center;width:100%;padding:8px 10px;border-radius:8px;font-size:14px}\n#wp .wpmenu button:hover,#wp .wpmenu button:focus-visible{background:color-mix(in srgb,var(--blue) 12%,transparent)}\n#wp .wpmenu button svg{width:20px;height:20px;grid-row:span 2}\n#wp .wpmenu button b{font-weight:600}\n#wp .wpmenu button small{color:var(--muted);font-size:12.5px;grid-column:2}\n#wp .wpmenu button.sub{grid-template-columns:1fr;padding:6px 10px 6px 42px;font-size:13.5px}\n[dir=rtl] #wp .wpmenu button.sub{padding:6px 42px 6px 10px}\n#wp .wpmenu hr{border:0;border-top:1px solid var(--line);margin:5px 4px}\n#wp .wpmenu .keys{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;padding:6px 12px 8px;font-size:13px}\n#wp .wpmenu .keys kbd{font:600 12px "IBM Plex Mono",monospace;padding:1px 6px;border:1px solid var(--line);border-radius:5px;white-space:nowrap;direction:ltr}\n.wptut-spot{position:fixed;z-index:9998;border-radius:12px;pointer-events:none;box-shadow:0 0 0 3px var(--blue),0 0 0 9999px rgba(4,9,20,.50);transition:left .25s,top .25s,width .25s,height .25s}\n.wptut-spot.pulse{animation:wptutp 1.6s ease-in-out infinite}\n@keyframes wptutp{50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--blue) 70%,transparent),0 0 0 9999px rgba(4,9,20,.50)}}\n.wptut-bub{position:fixed;z-index:9999;width:min(350px,calc(100vw - 24px));box-sizing:border-box;padding:14px 16px 12px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--ink);box-shadow:0 18px 50px rgba(0,0,0,.35);font:14.5px/1.5 "IBM Plex Sans",system-ui,sans-serif;transition:left .25s,top .25s}\n.wptut-bub .tc{display:flex;align-items:center;gap:8px;font:600 12px "IBM Plex Sans",sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}\n.wptut-bub .tc .bar{flex:1;height:4px;border-radius:4px;background:var(--line);overflow:hidden}\n.wptut-bub .tc .bar i{display:block;height:100%;background:var(--blue);transition:width .3s}\n.wptut-bub h4{margin:8px 0 4px;font:600 17px "IBM Plex Sans",sans-serif}\n.wptut-bub p{margin:0 0 8px}\n.wptut-bub .st{display:flex;gap:8px;align-items:center;margin:6px 0 10px;padding:7px 10px;border-radius:9px;font-size:13.5px;background:color-mix(in srgb,var(--amber,#e0a100) 14%,transparent)}\n.wptut-bub .st.ok{background:color-mix(in srgb,var(--green,#2e9d5b) 18%,transparent)}\n.wptut-bub .st b{font-variant-numeric:tabular-nums}\n.wptut-bub .bt{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.wptut-bub .bt .sp{flex:1}\n.wptut-bub button{all:unset;cursor:pointer;padding:7px 12px;border-radius:9px;border:1px solid var(--line);font:600 13.5px "IBM Plex Sans",sans-serif}\n.wptut-bub button.pr{background:var(--blue);border-color:var(--blue);color:light-dark(#fff,#06121f)}\n.wptut-bub button.pr.soft{opacity:.6}\n.wptut-bub .st.shake{animation:wptuts .4s}\n@keyframes wptuts{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}\n.wptut-bub button.ln{border-color:transparent;color:var(--muted);padding-inline:6px}\n.wptut-bub button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}\n.wptut-bub.dock{left:12px!important;right:12px;bottom:12px;top:auto!important;width:auto}\n.wptut-bub.welcome{right:18px;bottom:18px;left:auto;top:auto}\n[dir=rtl] .wptut-bub.welcome{left:18px;right:auto}\n@media print{.wptut-spot,.wptut-bub{display:none!important}}\n'; document.head.appendChild(sty);

/* ---------- symbols (centred at 0,0, about 26 px) ---------- */
const SW = 'stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"';
const bow = (extra='')=>`<path d="M-11 -7 L11 7 L11 -7 L-11 7 Z" class="bg" ${SW}/>${extra}`;
function sym(n){
  switch(n.k){
    case 'main': return `<rect x="-13" y="-9" width="26" height="18" rx="3" class="bg" ${SW}/><path d="M-8 -2 q2 -3 4 0 t4 0 t4 0 t4 0 M-8 4 q2 -3 4 0 t4 0 t4 0 t4 0" ${SW} stroke-width="1.4"/>`;
    case 'tank': return `<path d="M-14 -6 V16 H14 V-6" class="bg" ${SW}/><rect x="-12.5" y="0" width="25" height="14.5" fill="color-mix(in srgb,var(--blue) 30%,transparent)" stroke="none"/><path d="M-12.5 0 H12.5" stroke="var(--blue)" stroke-width="1.6"/><path d="M-4 -4 l4 4 l4 -4" stroke="var(--blue)" stroke-width="1.3" fill="none"/>`;
    case 'pump': { const nt=Math.max(1,Math.min(4,Math.round(+(n&&n.nt)||1))); let b=''; for(let i=nt-1;i>0;i--) b+=`<circle r="12" cx="${i*4}" cy="${-i*4}" class="bg" ${SW} opacity="${1-i*0.18}"/>`;
      return b+`<circle r="12" class="bg" ${SW}/><path d="M-6 -8 L10 0 L-6 8" ${SW}/>${n&&n.role==='lift'?`<path d="M-17 6 V-8 M-21 -4 L-17 -8 L-13 -4" ${SW}/>`:''}`; }
    case 'prv': return bow(`<path d="M0 0 V-14 M-5 -14 H5" ${SW}/><path d="M-9 9 L9 -9 M3 -9 H9 V-3" ${SW} stroke-width="1.4"/>`);
    case 'gate': return bow(`<path d="M0 0 V-14 M-5 -14 H5" ${SW}/>`);
    case 'ball': return bow(`<circle r="4" fill="currentColor"/>`);
    case 'globe': return bow(`<circle r="4.5" class="bg" ${SW}/><circle r="1.6" fill="currentColor"/>`);
    case 'check': return `<path d="M-11 -7 L11 7 L11 -7 L-11 7 Z" class="bg" ${SW}/><path d="M-11 -7 L0 0 L-11 7 Z" fill="currentColor"/>`;
    case 'el90': return `<path d="M-10 -11 V2 q0 8 8 8 H11" ${SW} stroke-width="3"/>`;
    case 'el45': return `<path d="M-12 8 H0 L10 -9" ${SW} stroke-width="3"/>`;
    case 'tee': return `<path d="M-13 0 H13 M0 0 V12" ${SW} stroke-width="3"/><circle r="2.6" fill="currentColor"/>`;
    case 'red': return `<path d="M-12 -8 L4 -4 V4 L-12 8 Z" class="bg" ${SW}/><path d="M4 0 H12" ${SW} stroke-width="3"/>`;
    case 'meter': return `<circle r="12" class="bg" ${SW}/><text y="4.5" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" style="fill:currentColor">M</text>`;
    case 'bfp': return `<rect x="-14" y="-9" width="28" height="18" rx="3" class="bg" ${SW}/><path d="M-10 -5 L-2 0 L-10 5 Z M2 -5 L10 0 L2 5 Z" fill="currentColor"/>`;
    case 'jn': return `<circle r="4.5" fill="currentColor"/>`;
    case 'fix': { const a=(E.FIX[n.ft]||E.FIX.lav).ab; return `<rect x="-15" y="-10" width="30" height="20" rx="6" class="bg" ${SW}/><text y="4" text-anchor="middle" font-size="10.5" font-weight="700" style="fill:currentColor" class="mono">${a}</text>`; }
    case 'hose': return `<path d="M-12 -4 H2 V6 M-2 6 H6" ${SW} stroke-width="2.4"/><path d="M-6 -4 V-10 M-10 -10 H-2" ${SW}/><path d="M2 10 v3 M5 11 v3" stroke="var(--blue)" stroke-width="1.6"/>`;
    case 'heat': { const s=n.hsub||'boiler';
      if(s==='solar') return `<path d="M-14 -2 L6 -12 L10 -6 L-10 4 Z" class="bg" ${SW}/><rect x="2" y="0" width="12" height="14" rx="3" class="bg" ${SW}/><path d="M8 3 v8" stroke="var(--hotc)" stroke-width="1.6"/>`;
      if(s==='hwu') return `<rect x="-10" y="-12" width="20" height="24" rx="3" class="bg" ${SW}/><path d="M-4 6 l4 -10 l4 10 Z" fill="var(--hotc)" stroke="none"/>`;
      return `<rect x="-10" y="-14" width="20" height="28" rx="9" class="bg" ${SW}/><path d="M-4 -6 q4 4 0 8 q4 4 0 8 M4 -6 q4 4 0 8 q4 4 0 8" stroke="var(--hotc)" stroke-width="1.5" fill="none"/>`; }
    case 'aav': return `<circle r="10" class="bg" ${SW}/><path d="M0 6 V-6 M-4 -2 L0 -6 L4 -2" ${SW}/><path d="M0 10 V14" ${SW}/>`;
    case 'xtank': return `<rect x="-9" y="-13" width="18" height="25" rx="9" class="bg" ${SW}/><path d="M-9 0 q4.5 4 9 0 t9 0" ${SW} stroke-width="1.3"/><path d="M-4 -6 h8" stroke="var(--hotc)" stroke-width="1.4"/>`;
    case 'ptank': return `<rect x="-11" y="-16" width="22" height="32" rx="11" class="bg" ${SW}/><path d="M-11 3 q5.5 4 11 0 t11 0" ${SW} stroke-width="1.3"/><text y="-3" text-anchor="middle" font-size="8.5" font-weight="700" style="fill:currentColor">PV</text>`;
    case 'tmv': return `<circle r="12" class="bg" ${SW}/><path d="M0 -12 A12 12 0 0 0 0 12 Z" fill="color-mix(in srgb,var(--hotc) 35%,transparent)" stroke="none"/><path d="M0 -12 A12 12 0 0 1 0 12 Z" fill="color-mix(in srgb,var(--cold) 30%,transparent)" stroke="none"/><text y="4.5" text-anchor="middle" font-size="12" font-weight="700" style="fill:currentColor">T</text>`;
    case 'strn': return `<g transform="rotate(45)"><path d="M1 -4.2 H14 V4.2 H1" class="bg" ${SW}/><path d="M4 -1.6 H12 M4 1.6 H12" stroke="currentColor" stroke-width=".9" stroke-dasharray="1.3 1.1"/><path d="M14 -6 H16.8 V6 H14 Z" class="bg" ${SW}/></g><rect x="-10" y="-6" width="20" height="12" rx="6" class="bg" ${SW}/><path d="M-13 -5 V5 M13 -5 V5" ${SW} stroke-width="2.4"/>`;
    case 'circ': return `<circle r="11" class="bg" ${SW}/><path d="M-5 -7 L8 0 L-5 7 Z" fill="var(--hotc)" stroke="none"/>`;
    case 'bfly': return bow(`<path d="M0 -7 V7" ${SW} stroke-width="3"/><path d="M0 -7 V-14 M-5 -14 H5" ${SW}/>`);
    case 'balv': return bow(`<path d="M-8 8 L8 -8 M3 -8 H8 V-3" ${SW} stroke-width="1.4"/><path d="M0 0 V-14 M-5 -14 H5" ${SW}/>`);
    case 'sol': return bow(`<path d="M0 0 V-10" ${SW}/><rect x="-6" y="-18" width="12" height="8" class="bg" ${SW}/>`);
    case 'flt': return `<path d="M-12 0 H2" ${SW} stroke-width="2.4"/><path d="M2 -6 V6" ${SW} stroke-width="3"/><path d="M2 0 L9 7" ${SW}/><circle cx="11" cy="10" r="4" class="bg" ${SW}/>`;
    case 'soft': return `<rect x="-9" y="-14" width="18" height="28" rx="4" class="bg" ${SW}/><text y="4" text-anchor="middle" font-size="11" font-weight="700" style="fill:currentColor">S</text>`;
    case 'flex': return `<path d="M-13 0 H-8 l2 -5 l3 10 l3 -10 l3 10 l3 -10 l2 5 H13" ${SW} stroke-width="1.8"/>`;
    case 'relief': return `<path d="M-11 -7 L0 0 L-11 7 Z" class="bg" ${SW}/><path d="M-7 11 L0 0 L7 11 Z" class="bg" ${SW}/><path d="M0 0 V-6 l4 -2 l-8 -2 l8 -2 l-8 -2 l4 -2" ${SW} stroke-width="1.3"/>`;
    case 'hammer': return `<rect x="-6" y="-14" width="12" height="20" rx="5" class="bg" ${SW}/><path d="M-6 -3 H6" ${SW}/><path d="M0 6 V13" ${SW}/>`;
    case 'drain': return `<path d="M0 -14 V-7" ${SW}/><path d="M-8 -7 L8 7 V-7 L-8 7 Z" class="bg" ${SW}/><path d="M0 7 V13 M-3.5 10 L0 13.5 L3.5 10" ${SW} stroke-width="1.5"/>`;
    case 'gauge': return `<circle r="11" class="bg" ${SW}/><path d="M0 0 L5 -6" ${SW}/><circle r="1.6" fill="currentColor"/>`;
  }
  return `<circle r="6" ${SW}/>`;
}
/* fittings follow their pipes: bends and tees are drawn along the connected pipes, valves lie on the pipe axis,
   pumps, check valves and reducers point the way the water flows. A manual Rotate still wins for valves and pumps. */
const DV = {r:[1,0], l:[-1,0], u:[0,-1], d:[0,1]}, ANG = {r:0, d:90, l:180, u:270}, OPP = {r:'l', l:'r', u:'d', d:'u'};
function symAuto(n, pd){
  const dirs = pd ? pd.dirs : [];
  if((n.k==='el90'||n.k==='el45'||n.k==='tee'||n.k==='jn') && dirs.length>=2){
    const L=13, end=d=>[DV[d][0]*L, DV[d][1]*L], SF='stroke="currentColor" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"';
    let path='';
    if(n.k!=='tee' && dirs.length===2 && OPP[dirs[0]]!==dirs[1]){ const a=end(dirs[0]), b=end(dirs[1]); path=`<path d="M${a[0]} ${a[1]} Q0 0 ${b[0]} ${b[1]}" ${SF}/>`; }
    else path = dirs.map(d=>{ const e=end(d); return `<path d="M0 0 L${e[0]} ${e[1]}" ${SF}/>`; }).join('');
    const dot = (n.k==='tee'||n.k==='jn'||dirs.length>2) ? `<circle r="3.2" fill="currentColor"/>` : '';
    return `<g class="sym">${path}${dot}</g>`;
  }
  const flow = pd ? (pd.out || (pd.inn ? OPP[pd.inn] : null)) : null;
  let ang = n.rot || 0;
  if(n.rot==null && flow){
    if(['check','pump','red','bfp','prv','circ'].includes(n.k)) ang = ANG[flow];
    else if(['gate','ball','globe','meter','el90','el45','tee','strn','bfly','balv','sol','flex'].includes(n.k)) ang = (flow==='u'||flow==='d') ? 90 : 0;
  }
  if(n.k==='prv' && (ang===180)) ang = 0;   // keep the spring on top when flow runs right to left
  const mir = n.flip && (n.k==='tmv' || n.k==='heat') ? ' scale(-1,1)' : '';   // flipped: the hot side of the symbol follows the HW connection
  return `<g class="sym" transform="rotate(${ang})${mir}">${sym(n)}</g>`;
}
const iconFor = (k,extra)=>`<svg viewBox="-17 -17 34 34" aria-hidden="true" class="sym" style="color:var(--draw)">${sym(Object.assign({k},extra||{}))}</svg>`;

/* ---------- state ---------- */
// pipe defaults are kept with the project: material by system (matc cold, math hot/warm/return, matn non-potable, '' = as cold),
// and the pipe tool's own choice (tsys system, tmat material, '' = by system; tbo bore in mm)
const SET0 = ()=>({code:'ipc', method:'dw', occ:'priv', curve:'auto', tc:15, th:55, vc:2.4, vh:1.5, vhh:0.9, pmax:552, div:1, matc:'cu', math:'cu', matn:'', tsys:'', tmat:'', tbo:19.94, un:'si', rmax:0, age:'new', bend:'on'});
const PRJ = ['name','no','client','loc','co','by','chk','app','rev','stat','date','notes'];   // project details, printed in the report's title block
let ST = {set:SET0(), nodes:[], pipes:[], levels:[], zones:[], prj:{}, acc:{}, seq:1};
let R = null, sel = new Set(), mode = 'sel', snap = true, view = {k:34, px:90, py:420};
let show = {p:true, s:false, lab:true, col:false, mk:false};
const SYSL = ['cw','hw','ww','hwr','pw','npcw'];
let pipeFrom = null, rubber = null, box = null, undoS = [], redoS = [];
let run = null;   // a pipe run being drawn: {last: node id, dir: 'h'|'v'|null, fresh: Set of the bend points it created}
const nid = p => p + (ST.seq++);
// lookups by id through an index (a list scan per lookup made big drawings slow); every hit is checked, so a changed list rebuilds it
const mkIdx = get=>{ let arr=null, m=null; return id=>{ const a=get()||[]; let i = (a===arr && m) ? m.get(id) : undefined;
  if(i===undefined || a[i]===undefined || a[i].id!==id){ if(a!==arr || !m || m.size!==a.length || (i!==undefined)){ arr=a; m=new Map(); a.forEach((o,k)=>m.set(o.id,k)); } i=m.get(id); if(i===undefined || !a[i] || a[i].id!==id) return undefined; }
  return a[i]; }; };
const N = mkIdx(()=>ST.nodes), P = mkIdx(()=>ST.pipes), L = mkIdx(()=>ST.levels), Zn = mkIdx(()=>ST.zones);
const snapX = v => snap ? Math.round(v/0.25)*0.25 : Math.round(v*1000)/1000;
const snapZ = v => snap ? Math.round(v/0.05)*0.05 : Math.round(v*1000)/1000;
const name = id => { if(typeof id==='string' && id.endsWith('#h')) return name(id.slice(0,-2))+' (HW)'; const n=N(id); if(n) return n.lab || defName(n); const p=P(id); if(p){ return `${name(p.a)} → ${name(p.b)}`; } const l=L(id); return l ? (l.lab||tr('lvl')) : id; };
/* short tags for equipment on the drawing (full names stay in the panel and the warnings) */
const ABBR = {main:'MAIN', tank:'WT', pump:'P', ptank:'PV', prv:'PRV', meter:'WM', bfp:'RPZ', soft:'WS', xtank:'ET', tmv:'TMV', circ:'CP', relief:'T&P', aav:'AV', drain:'DV', hammer:'WHA', gauge:'PG', hose:'HB'};
const HABBR = {boiler:'WH', hwu:'IWH', solar:'SWH'};
const KEEPNM = new Set(['nm_roof','nm_break','nm_riser']);
const NMS = new Set(Object.values(WPT).flatMap(L=>Object.keys(L).filter(k=>k.startsWith('nm_') && !KEEPNM.has(k)).map(k=>L[k])));
const isDefLab = n => !n.lab || NMS.has(n.lab);
function pumpSet(n){ const np=Math.max(1,Math.round(+n.np||1)), nt=Math.max(np,Math.round(+(n.nt??np))); return (np>1||nt>np) ? ' '+np+(nt>np?'+'+(nt-np):'')+(n.arr==='ser'&&np>1?' S':'') : ''; }
function drawName(n){ if(n.k==='pump') return (isDefLab(n) ? (n.role==='lift'?'TP':'BP') : n.lab) + pumpSet(n); if(!isDefLab(n)) return n.lab; if(n.k==='heat') return HABBR[n.hsub||'boiler']; return ABBR[n.k] || defName(n); }
function defName(n){ if(n.k==='fix') return (E.FIX[n.ft]||E.FIX.lav).ab; return tr('k_'+n.k); }

function snapshot(){ return JSON.stringify({set:ST.set, nodes:ST.nodes, pipes:ST.pipes, levels:ST.levels, zones:ST.zones||[], ...(Object.keys(ST.prj||{}).length?{prj:ST.prj}:{}), ...(Object.keys(ST.acc||{}).length?{acc:ST.acc}:{}), seq:ST.seq}); }
function pushUndo(){ const t=snapshot(); if(undoS.length && undoS[undoS.length-1]===t) return;   // no empty steps
  undoS.push(t); let bytes=undoS.reduce((a,x)=>a+x.length,0);   // keep at most 120 steps and about 16 MB of history
  while(undoS.length>1 && (undoS.length>120 || bytes>8e6)){ bytes-=undoS.shift().length; } redoS = []; }
function loadSnap(s){ const d = JSON.parse(s); ST = {set:Object.assign(SET0(), d.set||{}), nodes:d.nodes||[], pipes:d.pipes||[], levels:d.levels||[], zones:d.zones||[], prj:d.prj||{}, acc:d.acc||{}, seq:d.seq||1}; }
function undo(){ if(!undoS.length) return; redoS.push(snapshot()); loadSnap(undoS.pop()); sel.clear(); run=null; pipeFrom=null; rubber=null; changed(); }
function redo(){ if(!redoS.length) return; undoS.push(snapshot()); loadSnap(redoS.pop()); sel.clear(); run=null; pipeFrom=null; rubber=null; changed(); }

/* sanitise anything that comes from a link, a project or a file */
const own = (o,k)=> typeof k==='string' && Object.prototype.hasOwnProperty.call(o,k);   // 'constructor' or '__proto__' are never types
const safeTxt = (v,n)=> String(v==null?'':v).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,n);
function clean(d){
  const okK = Object.keys(E.TYPES), num=(v,a,b,def)=>{ v=+v; return Number.isFinite(v)?Math.max(a,Math.min(b,v)):def; };
  const s = Object.assign(SET0(), {});
  const ds = (d&&d.set)||{};
  const MK=Object.keys(E.MAT); if(MK.includes(ds.matc)) s.matc=ds.matc; if(MK.includes(ds.math)) s.math=ds.math; if(MK.includes(ds.matn)) s.matn=ds.matn;
  if(MK.includes(ds.tmat)) s.tmat=ds.tmat; if(SYSL.includes(ds.tsys)) s.tsys=ds.tsys; if(Number.isFinite(+ds.tbo) && +ds.tbo>5 && +ds.tbo<400) s.tbo=+ds.tbo;
  s.code = ds.code==='upc'?'upc':'ipc'; s.method = ds.method==='hw'?'hw':'dw'; s.occ = ds.occ==='pub'?'pub':'priv'; s.curve = ['tank','valve'].includes(ds.curve)?ds.curve:'auto';
  s.tc=num(ds.tc,1,40,15); s.th=num(ds.th,30,95,55); s.vc=num(ds.vc,0.3,6,2.4); s.vh=num(ds.vh,0.3,6,1.5); s.vhh=num(ds.vhh,0.2,6,0.9); s.pmax=num(ds.pmax,100,2000,552); s.div=num(ds.div,0.1,3,1);
  s.un = ds.un==='us'?'us':'si'; s.age = ds.age==='aged'?'aged':'new'; s.bend = ds.bend==='off'?'off':'on'; s.rmax = num(ds.rmax,0,5000,0);
  // ids go into attributes: only letters, digits and _ . - are kept (a link cannot smuggle quotes or markup); each kind has its own map
  const MAPS = {}; let idn = 0;
  const sidIn = (ns,v)=>{ const m=MAPS[ns]||(MAPS[ns]=new Map()), raw=String(v==null?'':v); if(m.has(raw)) return m.get(raw); let t=raw.slice(0,12);
    if(!/^[A-Za-z0-9_.-]+$/.test(t)) t='x'+(++idn)+'_'+t.replace(/[^A-Za-z0-9_.-]/g,'').slice(0,6); m.set(raw,t); return t; };
  const sid = v=>sidIn('n',v), idMap = { has:v=>!!(MAPS.n&&MAPS.n.has(v)), get:v=>MAPS.n.get(v) };
  const nodes = (Array.isArray(d&&d.nodes)?d.nodes:[]).slice(0,600).map(n=>{ if(n&&(n.k==='teer'||n.k==='teeb')) return Object.assign({},n,{k:'tee',K:undefined}); return n; }).filter(n=>n&&typeof n==='object'&&okK.includes(n.k)).map(n=>{
    const o={id:sid(n.id), k:n.k, x:num(n.x,-5000,5000,0), z:num(n.z,-500,1000,0)};
    if(n.lab!=null) o.lab=safeTxt(n.lab,60);
    if(n.rot!=null) o.rot=[0,90,180,270].includes(+n.rot)?+n.rot:0;
    if(n.cl!=null) o.cl=Math.max(0,Math.min(9,(+n.cl)|0)); if(n.flip!=null) o.flip=n.flip?1:0;
    for(const key of ['p','ps','boost','head','out','set','K','qr','dp','req','q','qo','n','th','lw','hw','tl','tw','Kr','Kb','pt','pr','qt','p0','qd','pd','eta','np','npshr','fo','dmin','vol','ht','rate','qmin','qmax','cp','msz','cap','pmx','pc','cin','cout','qp','mrt','tm','tol','cf','h0','hd','dt','wl','kv']) if(n[key]!=null&&n[key]!=='') { const v=+n[key]; if(Number.isFinite(v)) o[key]=v; }
    if(n.mode) o.mode=['boost','head','out','curve'].includes(n.mode)?n.mode:'boost';
    if(n.role) o.role=n.role==='lift'?'lift':'boost'; if(n.arr) o.arr=n.arr==='ser'?'ser':'par'; if(n.nt!=null) o.nt=num(n.nt,1,6,2);
    if(n.mm) o.mm=n.mm==='test'?'test':'fixed';
    if(n.ft) o.ft = own(E.FIX,n.ft)?n.ft:'lav';
    if(n.conn) o.conn=['auto','mix','cold','hot','both'].includes(n.conn)?n.conn:'auto';
    if(n.hsub) o.hsub=['boiler','hwu','solar'].includes(n.hsub)?n.hsub:'boiler';
    if(n.cold) o.cold=sid(n.cold);
    if(o.k==='fix' && o.n==null) o.n=1;
    if(o.k==='tank' && o.th==null){ o.z=Math.round((o.z-1)*1000)/1000; o.th=1.5; o.lw=1.0; o.hw=1.0; }   // older links: the point was the water level
    return o; });
  const ids = new Set(nodes.map(n=>n.id));
  const pipes = (Array.isArray(d&&d.pipes)?d.pipes:[]).slice(0,1200).filter(p=>p&&typeof p==='object'&&idMap.has(String(p.a))&&idMap.has(String(p.b))&&ids.has(idMap.get(String(p.a)))&&ids.has(idMap.get(String(p.b)))).map(p=>{
    const o={id:sidIn('p',p.id), a:idMap.get(String(p.a)), b:idMap.get(String(p.b)), mat:own(E.MAT,p.mat)?p.mat:'cu'};
    o.sz=Math.max(0,Math.min(E.MAT[o.mat].sizes.length-1, p.sz|0));
    if(p.l!=null&&p.l!==''&&Number.isFinite(+p.l)) o.l=Math.max(0,+p.l);
    if(p.xl!=null&&Number.isFinite(+p.xl)) o.xl=Math.max(0,+p.xl);
    if(p.q!=null&&p.q!==''&&Number.isFinite(+p.q)) o.q=Math.max(0,+p.q);
    if(p.r==='hv'||p.r==='vh') o.r=p.r; if(p.shut) o.shut=1;
    if(p.ret) o.ret=1; if(p.side==='hot') o.side='hot'; if(SYSL.includes(p.sys)) o.sys=p.sys; if(['ovf','out','drn'].includes(p.tc)) o.tc=p.tc; if(['in','ovf','out','drn','cw','hw','ww'].includes(p.pa)) o.pa=p.pa; if(['in','ovf','out','drn','cw','hw','ww'].includes(p.pb)) o.pb=p.pb;
    return o; });
  const levels = (Array.isArray(d&&d.levels)?d.levels:[]).slice(0,200).filter(l=>l&&typeof l==='object').map(l=>({id:sidIn('l',l.id), z:num(l.z,-500,1000,0), lab:safeTxt(l.lab,40)}));
  const zones = (Array.isArray(d&&d.zones)?d.zones:[]).slice(0,200).filter(z=>z&&typeof z==='object').map(z=>{ const a=num(z.x0,-1e4,1e4,0), b=num(z.x1,-1e4,1e4,2), c=num(z.z0,-500,1000,0), e=num(z.z1,-500,1000,2);
    return {id:sidIn('z',z.id), x0:Math.min(a,b), x1:Math.max(a,b), z0:Math.min(c,e), z1:Math.max(c,e), lab:safeTxt(z.lab,24)}; });
  const all=[...nodes,...pipes,...levels,...zones].map(o=>o.id); let seq = Math.max(1, num(d&&d.seq,1,1e7,1));
  all.forEach(id=>{ const m=/^[a-z]+(\d+)$/.exec(id); if(m) seq=Math.max(seq, +m[1]+1); });
  // ids must be unique
  const u=new Set(); for(const o of [...nodes,...pipes,...levels,...zones]){ if(u.has(o.id)) o.id='d'+(seq++); u.add(o.id); }
  const prj={}, dp=(d&&d.prj&&typeof d.prj==='object')?d.prj:{}; PRJ.forEach(k=>{ if(!own(dp,k)||dp[k]==null) return; const v = k==='notes' ? String(dp[k]).split('\n').slice(0,40).map(x=>safeTxt(x,300)).join('\n').slice(0,2000) : safeTxt(dp[k],90); if(v) prj[k]=v; });
  // accepted checks: code|id -> the engineer's reason. Ids are remapped like everything else
  const acc={}, da=(d&&d.acc&&typeof d.acc==='object')?d.acc:{}; Object.keys(da).slice(0,400).forEach(k=>{ const m=/^([a-z0-9]{2,20})\|(.*)$/.exec(k); if(!m) return; const hot=/#h$/.test(m[2]), raw=m[2].replace(/#h$/,''); let id=raw; for(const ns of ['n','p','l','z']) if(MAPS[ns]&&MAPS[ns].has(raw)){ id=MAPS[ns].get(raw); break; }
    if(id && !u.has(id)) return; const t=safeTxt(da[k],200); if(t) acc[m[1]+'|'+id+(hot?'#h':'')]=t; });
  return {set:s, nodes, pipes, levels, zones, prj, acc, seq};
}

/* ---------- layout ---------- */
const PAL = [
  ['g_src',[['main'],['tank']]],
  ['g_eq',[['pump',{role:'boost'}],['pump',{role:'lift',nt:2,np:1,mode:'head',head:30}],['ptank'],['prv'],['meter'],['bfp'],['strn'],['soft'],['heat',{hsub:'boiler'}],['heat',{hsub:'hwu'}],['heat',{hsub:'solar'}],['xtank'],['tmv'],['circ'],['relief'],['aav'],['drain'],['hammer'],['gauge']]],
  ['g_fit',[['gate'],['ball'],['bfly'],['globe'],['check'],['balv'],['sol'],['flt'],['flex'],['el90'],['el45'],['tee'],['red'],['jn']]],
  ['g_fix',[['fix',{ft:'wc'}],['fix',{ft:'wcfv'}],['fix',{ft:'ur'}],['fix',{ft:'lav'}],['fix',{ft:'shr'}],['fix',{ft:'bt'}],['fix',{ft:'ks'}],['fix',{ft:'ss'}],['fix',{ft:'dw'}],['fix',{ft:'wm'}],['fix',{ft:'lt'}],['fix',{ft:'bd'}],['fix',{ft:'df'}],['hose']]]
];
const PSYN = {main:'city main mains water supply utility municipal connection خط عمومي بلدية مصدر', tank:'tank storage break roof ground cistern reservoir خزان ارضي علوي',
  'pump:boost':'booster pump set duplex triplex vfd مضخة دفع ضغط', 'pump:lift':'transfer lifting pump مضخة نقل رفع', ptank:'pressure vessel hydropneumatic diaphragm pv وعاء ضغط',
  prv:'pressure reducing regulating valve prv منظم ضغط', meter:'water meter wm عداد', bfp:'backflow preventer rpz reduced pressure double check مانع ارتداد',
  strn:'strainer filter y strainer مصفاة فلتر', soft:'softener water treatment ws ملين معالجة', 'heat:boiler':'boiler storage water heater cylinder calorifier geyser wh سخان تخزين',
  'heat:hwu':'instantaneous tankless electric gas water heater wh سخان فوري', 'heat:solar':'solar water heater سخان شمسي', xtank:'expansion tank vessel et thermal تمدد',
  tmv:'thermostatic mixing valve mixer tmv tempering blender محبس خلط خلاط ثرموستاتي', circ:'circulation recirculating return pump cp تدوير راجع', relief:'temperature pressure relief safety valve t&p tpr صمام امان',
  aav:'air vent release valve eliminator av تنفيس هواء', drain:'drain valve washout dv تصريف', hammer:'water hammer arrestor shock absorber wha مطرقة مائية', gauge:'pressure gauge pg مانومتر عداد ضغط',
  gate:'gate valve isolation shutoff محبس بوابة', ball:'ball valve isolation shutoff quarter turn محبس كروي', bfly:'butterfly valve محبس فراشة', globe:'globe valve محبس', check:'check valve non return nrv محبس عدم رجوع',
  balv:'balancing valve commissioning محبس موازنة', sol:'solenoid valve electric محبس كهربائي', flt:'float valve ball cock عوامة', flex:'flexible connector hose braided وصلة مرنة',
  el90:'elbow 90 bend كوع', el45:'elbow 45 bend كوع', tee:'tee branch تيه فرع', red:'reducer concentric eccentric مسلوب', jn:'junction joint point نقطة وصل',
  'fix:wc':'water closet toilet wc cistern flush tank مرحاض كرسي', 'fix:wcfv':'water closet flush valve flushometer wc مرحاض فلاش', 'fix:ur':'urinal ur مبولة', 'fix:lav':'lavatory basin wash hand washbasin lav مغسلة',
  'fix:shr':'shower shr دش', 'fix:bt':'bathtub bath bt بانيو حوض استحمام', 'fix:ks':'kitchen sink ks حوض مطبخ', 'fix:ss':'service sink mop janitor ss حوض خدمة', 'fix:dw':'dishwasher dw غسالة صحون',
  'fix:wm':'washing machine clothes washer laundry cwm غسالة ملابس', 'fix:lt':'laundry tray tub lt حوض غسيل', 'fix:bd':'bidet bd شطاف بيديه', 'fix:df':'drinking fountain water cooler df برادة مياه', hose:'hose bibb tap sillcock garden hb حنفية خارجية'};
const normS = t => String(t||'').toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640\u0300-\u036f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}&]+/gu,' ').trim();
const palSearch = (k,x)=>{ const key = k==='fix' ? 'fix:'+x.ft : k==='heat' ? 'heat:'+x.hsub : k==='pump' ? 'pump:'+(x.role==='lift'?'lift':'boost') : k;
  const en = WPT.en, nm = k==='fix' ? en['f_'+x.ft] : k==='heat' ? en['h_'+x.hsub] : k==='pump' ? en[x.role==='lift'?'k_tpump':'k_bpump'] : en['k_'+k];
  return normS([palName(k,x), nm, ABBR[k], k==='fix' ? (E.FIX[x.ft]||{}).ab : '', PSYN[key]||''].join(' ')); };
const palName = (k,x)=> k==='fix' ? tr('f_'+x.ft) : k==='heat' ? tr('h_'+x.hsub) : k==='pump' ? tr(x.role==='lift'?'k_tpump':'k_bpump') : tr('k_'+k);
const I = {
  zone:'<rect x="3" y="6" width="18" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2.4"/><path d="M3 6h8v3.5H3Z" fill="currentColor"/>',
  new:'<path d="M6 3h8l4 4v14H6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 3v4h4M12 11v6M9 14h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  start:'<path d="M12 4 2 9l10 5 10-5-10-5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 11v4.5c0 1.4 2.7 3 6 3s6-1.6 6-3V11M22 9v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  sel:'<path d="M5 3l14 8-6 2-2 6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  pipe:'<path d="M4 18V9a3 3 0 013-3h13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="4" cy="18" r="2" fill="currentColor"/><circle cx="20" cy="6" r="2" fill="currentColor"/>',
  level:'<path d="M3 13h18" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><path d="M12 4v6m-3-3l3 3 3-3" fill="none" stroke="currentColor" stroke-width="2"/>',
  box:'<rect x="4" y="5" width="16" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/>',
  undo:'<path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="translate(0 -4)"/>',
  redo:'<path d="M15 7l5 5-5 5M20 12H10a6 6 0 000 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform="translate(0 -4)"/>',
  del:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  dup:'<rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 4H6a2 2 0 00-2 2v10" fill="none" stroke="currentColor" stroke-width="2"/>',
  full:'<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  file:'<path d="M3 6h6l2 3h10v10H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  rep:'<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 12h7M9 16h7M9 8h3" stroke="currentColor" stroke-width="2"/>',
  rot:'<path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flip:'<path d="M12 3v18M9 7L4 12l5 5V7zM15 7l5 5-5 5V7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  fit:'<path d="M3 8V4h4M21 8V4h-4M3 16v4h4M21 16v4h-4" fill="none" stroke="currentColor" stroke-width="2"/><rect x="7.5" y="8" width="9" height="8" fill="currentColor"/>',
  zin:'<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5M7 10h6M10 7v6" stroke="currentColor" stroke-width="2"/>',
  zout:'<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5M7 10h6" stroke="currentColor" stroke-width="2"/>',
  snap:'<path d="M4 4h16v16H4zM4 12h16M12 4v16" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  size:'<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12h8M12 8v8" stroke="currentColor" stroke-width="2"/>'
};
const ib = (id,ic,label,extra='')=>`<button type="button" class="ib${extra.includes('icon')?' icon':''}" id="${id}" title="${esc(label)}" aria-label="${esc(label)}" ${extra.replace('icon','')}><svg viewBox="0 0 24 24" aria-hidden="true">${I[ic]}</svg><span>${esc(label)}</span></button>`;

const DTABS = ['checks','path','out','pipes','equip','mto','cases'];
host.innerHTML = `
<div class="wpbar" role="toolbar" aria-label="Drawing tools">
  <div class="wpstart">${ib('wa_start','start',tr('start'),'aria-haspopup="true" aria-expanded="false"')}<div class="wpmenu" id="wa_menu" role="menu" hidden></div></div>
  ${ib('wa_new','new',tr('m_newp'))}
  <select class="ib" id="wa_ex" aria-label="${esc(tr('ex'))}"><option value="">${esc(tr('ex_pick'))}</option>${[1,2,3,4,5,6].map(i=>`<option value="${i}">${esc(tr('ex'+i))}</option>`).join('')}</select>
  ${ib('wa_size','size',tr('size'))}
  <span class="sep"></span>
  <div class="wpstart">${ib('wa_prj','file',tr('pj'),'aria-haspopup="true" aria-expanded="false"')}<div class="wpmenu" id="wa_pmenu" role="menu" hidden></div></div>
  ${ib('wa_rep','rep',tr('rep'))}
  <button type="button" class="ptitle" id="wp_ptitle"></button>
  <span class="brk"></span>
  <div class="grp" role="group">${ib('wm_sel','sel',tr('mode_sel'),'aria-pressed="true"')}${ib('wm_pipe','pipe',tr('mode_pipe'),'aria-pressed="false"')}${ib('wm_level','level',tr('mode_level'),'aria-pressed="false" icon')}${ib('wm_box','box',tr('mode_box'),'aria-pressed="false" icon')}${ib('wm_zone','zone',tr('mode_zone'),'aria-pressed="false" icon')}</div>
  <span class="sep"></span>
  <div class="grp">${ib('wa_undo','undo',tr('undo'),'icon')}${ib('wa_redo','redo',tr('redo'),'icon')}${ib('wa_dup','dup',tr('dup'),'icon')}${ib('wa_rot','rot',tr('rot'),'icon')}${ib('wa_del','del',tr('del'),'icon')}</div>
  <span class="sep"></span>
  <div class="grp">${ib('wa_zout','zout',tr('zout'),'icon')}${ib('wa_zin','zin',tr('zin'),'icon')}${ib('wa_fit','fit',tr('fit'),'icon')}${ib('wa_full','full',tr('full'),'aria-pressed="false" icon')}${ib('wa_snap','snap',tr('snap'),'aria-pressed="true" icon')}</div>
</div>
<div class="pbar" id="wp_pbar" hidden><b>${esc(tr('newpipes'))}</b>
  <label>${esc(tr('sys'))} <select id="wb_sys"><option value="">${esc(tr('sys_auto'))}</option>${SYSL.map(k=>`<option value="${k}">${k.toUpperCase()} · ${esc(tr('sy_'+k))}</option>`).join('')}</select></label>
  <label>${esc(tr('mat'))} <select id="wb_mat"><option value="">${esc(tr('bysys'))}</option>${Object.keys(E.MAT).map(k=>`<option value="${k}">${esc(tr('m_'+k))}</option>`).join('')}</select></label>
  <label>${esc(tr('sz'))} <select id="wb_sz"></select></label></div>
<div class="wpgrid">
  <div class="card wppal"><h3>${esc(tr('pal'))}</h3><p class="hint2" style="margin:0 0 6px">${esc(tr('palHint'))}</p>
    <input type="search" class="psrch" id="wp_psrch" placeholder="${esc(tr('psrch'))}" aria-label="${esc(tr('psrchL'))}" autocomplete="off" spellcheck="false">
    <p class="hint2" id="wp_pnone" hidden>${esc(tr('pnone'))}</p>
    ${PAL.map(([g,items])=>`<h4>${esc(tr(g))}</h4><div class="pl">${items.map(([k,x])=>`<button type="button" class="pi" data-k="${k}" data-s="${esc(palSearch(k,x||{}))}" data-x='${esc(JSON.stringify(x||{}))}'>${iconFor(k,x)}<span>${esc(palName(k,x||{}))}</span></button>`).join('')}</div>`).join('')}
  </div>
  <div>
    <div class="card wpcv">
      <div class="toggles">
        <label><input type="checkbox" id="wt_p" checked> ${esc(tr('sh_p'))}</label>
        <label><input type="checkbox" id="wt_s"> ${esc(tr('sh_s'))}</label>
        <label><input type="checkbox" id="wt_lab" checked> ${esc(tr('sh_lab'))}</label>
        <label><input type="checkbox" id="wt_col"> ${esc(tr('sh_col'))}</label>
        <label><input type="checkbox" id="wt_mk"> ${esc(tr('sh_mk'))}</label>
        <span style="margin-inline-start:auto">${esc(tr('scaleNote'))}</span>
      </div>
      <div class="stage" id="wstage" dir="ltr"><svg id="w_svg" class="wpsvg" role="img" aria-label="${esc(tr('scaleNote'))}" tabindex="0"></svg><div class="cvhint" id="wp_cvh">${esc(tr('canvasHint'))}</div></div>
    </div>
  </div>
  <div class="card wpprops" id="wp_props" aria-live="polite"></div>
</div>
<div class="wpres">
  <div class="res">
    <div class="main"><span>${esc(tr('r_crit'))}</span><b id="wp_o_p">—</b></div>
    <div><span>${esc(tr('r_req'))}</span><b id="wp_o_r">—</b></div>
    <div><span>${esc(tr('r_stat'))}</span><b id="wp_o_s">—</b></div>
    <div><span>${esc(tr('r_vel'))}</span><b id="wp_o_v">—</b></div>
    <div><span>${esc(tr('r_dem'))}</span><b id="wp_o_q">—</b></div>
  </div>
  <div class="status" id="wp_status"></div>
</div>
<div class="card dock" id="wp_dock">
  <div class="dtabs" role="tablist" aria-label="${esc(tr('dk'))}">${DTABS.map((k,i)=>`<button type="button" role="tab" id="wd_t_${k}" data-dt="${k}" aria-controls="wd_p_${k}" aria-selected="${i===0}" tabindex="${i?-1:0}">${esc(tr('dt_'+k))}<i></i></button>`).join('')}</div>
  <div class="dtools" id="wd_tools"><input type="search" id="wd_q" placeholder="${esc(tr('dk_q'))}" aria-label="${esc(tr('dk_q'))}" autocomplete="off"><button type="button" class="ib" id="wd_copy"><svg viewBox="0 0 24 24" aria-hidden="true">${I.dup}</svg><span>${esc(tr('dk_copy'))}</span></button></div>
  ${DTABS.map((k,i)=>`<div class="dpan wptab${k==='checks'?' wpwarn':''}" role="tabpanel" id="wd_p_${k}" aria-labelledby="wd_t_${k}" tabindex="0"${i?' hidden':''}></div>`).join('')}
</div>`;

const svg = $('w_svg'), stage = $('wstage');

/* ---------- geometry ---------- */
const sx = x => x*view.k + view.px, sy = z => -z*view.k + view.py;
const wx = X => (X-view.px)/view.k, wz = Y => -(Y-view.py)/view.k;
/* ---------- connections (ports), like connectors in BIM tools: where each pipe meets the equipment ----------
   dir is the way a pipe leaves the port; lab is shown next to it; at: 'in' or 'out' for flow direction */
const PCOL = {cw:'var(--blue)', hw:'var(--hotc)', ww:'var(--warmc)', in:'var(--draw)', out:'var(--draw)', ovf:'var(--npc)', drn:'var(--draw)'};
let HH=null; function hasHeater(){ if(HH===null) HH=ST.nodes.some(n=>n.k==='heat'); return HH; }
function isMixer(n){ if(n.k!=='fix' || n.conn==='cold' || n.conn==='hot') return false; const f=E.FIX[n.ft]||E.FIX.lav; return f.priv[0]>0 && f.priv[1]>0 && hasHeater(); }
// connector arrangements, as real equipment comes: [name key, ports]. Offsets in screen pixels from the symbol's centre.
const LAY = {
  tmv:  [['cl_tmv0', [['hw','HW',[-15,0],'l','in'], ['cw','CW',[0,15],'d','in'], ['ww','WW',[15,0],'r','out']]],     // inline valve
         ['cl_tmv1', [['hw','HW',[-15,0],'l','in'], ['cw','CW',[15,0],'r','in'], ['ww','WW',[0,-15],'u','out']]],     // under-basin: inlets on the sides
         ['cl_tmv2', [['hw','HW',[-7,15],'d','in'], ['cw','CW',[7,15],'d','in'], ['ww','WW',[0,-15],'u','out']]]],    // wall box: inlets below
  heat: [['cl_heat0',[['cw','CW',[0,17],'d','in'], ['hw','HW',[0,-17],'u','out']]],                                   // storage cylinder: cold low, hot high
         ['cl_heat1',[['cw','CW',[12,10],'r','in'], ['hw','HW',[12,-10],'r','out']]],                                 // side connections
         ['cl_heat2',[['cw','CW',[-7,-17],'u','in'], ['hw','HW',[7,-17],'u','out']]]],                                // top connections (dip tube)
  basin:[['cl_bas0', [['hw','HW',[-9,11],'d','in'], ['cw','CW',[9,11],'d','in']]],                                    // angle stops below
         ['cl_bas1', [['hw','HW',[-17,0],'l','in'], ['cw','CW',[17,0],'r','in']]],                                    // from the wall, on the sides
         ['cl_bas2', [['hw','HW',[-9,-11],'u','in'], ['cw','CW',[9,-11],'u','in']]]],                                 // from above
  shower:[['cl_shr0',[['hw','HW',[-17,0],'l','in'], ['cw','CW',[17,0],'r','in']]],                                    // valve in the wall, inlets on the sides
         ['cl_shr1', [['hw','HW',[-9,11],'d','in'], ['cw','CW',[9,11],'d','in']]],                                    // from below
         ['cl_shr2', [['hw','HW',[-9,-11],'u','in'], ['cw','CW',[9,-11],'u','in']]]],                                 // from above
  tank: [['cl_tank0'],['cl_tank1']]
};
function layKey(n){ if(n.k==='tmv'||n.k==='heat'||n.k==='tank') return n.k; if(isMixer(n)) return ['shr','bt','wm','cf'].includes(n.ft) ? 'shower' : 'basin'; return null; }
const LAY0 = {tank:1};   // default arrangement: a tank's inlet high on the side, opposite its outlet
function layOf(n){ const k=layKey(n); if(!k) return null; const L=LAY[k], c = n.cl!=null ? (n.cl|0) : (LAY0[k]||0); return {key:k, list:L, i:(c%L.length+L.length)%L.length}; }
function portsOf(n){
  const lo = layOf(n); if(!lo) return null;
  const x=sx(n.x), y=sy(n.z), fl = !!n.flip, rot=v=>{ const a=((n.rot||0)%360)*Math.PI/180, c=Math.round(Math.cos(a)), s=Math.round(Math.sin(a)); return [v[0]*c - v[1]*s, v[0]*s + v[1]*c]; };
  const RD = {u:[0,-1], d:[0,1], l:[-1,0], r:[1,0]}, dname=v=>Math.abs(v[0])>Math.abs(v[1]) ? (v[0]>0?'r':'l') : (v[1]>0?'d':'u'), MIR={l:'r', r:'l', u:'u', d:'d'};
  if(n.k==='tank'){ const b=tankBox(n);
    // the outlet leaves the side its pipe goes to, just above the floor (sediment stays behind), unless the tank was flipped by hand
    const op = ST.pipes.find(p=>p.a===n.id), ip = ST.pipes.find(p=>p.b===n.id), sideL = n.flip!=null ? !!n.flip : null;
    const outL = sideL!=null ? sideL : !!(op && N(op.b) && N(op.b).x < n.x), inL = lo.i===1 ? !outL : (sideL!=null ? !sideL : !!(ip && N(ip.a) && N(ip.a).x < n.x));
    const xs = L=> L ? b.x0 : b.x1, ds = L=> L ? 'l' : 'r';
    const IN = lo.i===0 ? {id:'in', lab:'IN', x: inL ? b.x0+b.w*0.25 : b.x1-b.w*0.25, y:b.y0, dir:'u', at:'in'}
                        : {id:'in', lab:'IN', x: xs(inL), y:b.y0+3, dir: ds(inL), at:'in'};   // side inlet, above the overflow
    return [IN, {id:'out', lab:'OUT', x: xs(outL), y:b.y1-Math.max(6, 0.075*view.k), dir: ds(outL), at:'out'}]; }
  return lo.list[lo.i][1].map(([id,lab,off,dir,at])=>{ const o0 = fl ? [-off[0], off[1]] : off, d0 = fl ? MIR[dir] : dir, o=rot(o0), d=dname(rot(RD[d0])); return {id, lab, x:x+o[0], y:y+o[1], dir:d, at}; });
}
function cycleLayout(n){ const lo=layOf(n); if(!lo) return false; pushUndo(); n.cl=(lo.i+1)%lo.list.length; changed({keepProps:false});
  toast(tr('cl_toast',{name:name(n.id), lay:tr(lo.list[n.cl][0]), i:n.cl+1, n:lo.list.length})); return true; }
function flipSel(){ const ns=ST.nodes.filter(n=>sel.has(n.id) && layOf(n)); if(!ns.length) return; pushUndo();
  ns.forEach(n=>{ if(n.k==='tank' && n.flip==null){ const ps=portsOf(n), o=ps.find(q=>q.id==='ovf'); n.flip = o && o.dir==='l' ? 0 : 1; } else n.flip = n.flip ? 0 : 1; }); changed({keepProps:true}); }
// the port a pipe end uses: the one picked when it was drawn, or the one its water calls for
function portOf(p, end){
  const id = end==='a' ? p.a : p.b, n = N(id); if(!n) return null; const ps = portsOf(n); if(!ps) return null;
  const want = end==='a' ? p.pa : p.pb; let q = want && ps.find(x=>x.id===want); if(q) return q;
  const r = R && R.pipes ? R.pipes.get(p.id) : null, hot = r ? (r.hot || r.warm || r.sys==='hw' || r.sys==='ww') : false;
  let pid = null;
  if(n.k==='tank') pid = end==='b' ? 'in' : E.tankConn(p, n, N(p.b));
  else if(n.k==='tmv') pid = end==='b' ? ((R && R.tmvc && R.tmvc.has(p.id)) ? 'cw' : 'hw') : 'ww';
  else if(n.k==='heat') pid = end==='b' ? 'cw' : 'hw';
  else if(n.k==='fix') pid = end==='b' ? (hot ? 'hw' : 'cw') : (p.side==='hot' ? 'hw' : 'cw');
  return ps.find(x=>x.id===pid) || null;
}
function portAt(X,Y,tol=9){ let best=null, bd=tol; for(const n of ST.nodes){ const ps=portsOf(n); if(!ps) continue; for(const q of ps){ const d=Math.hypot(q.x-X,q.y-Y); if(d<bd){ bd=d; best={n, q}; } } } return best; }
let RC = null;   // routes worked out once per redraw
function route(p){ if(RC){ const c=RC.get(p); if(c) return c; const r=route0(p); RC.set(p,r); return r; } return route0(p); }
function route0(p){
  const a=N(p.a), b=N(p.b); let A=[sx(a.x),sy(a.z)], B=[sx(b.x),sy(b.z)];
  const qa = portOf(p,'a'), qb = portOf(p,'b');
  if(qa || qb){ const SO=12, RD={u:[0,-1], d:[0,1], l:[-1,0], r:[1,0]};
    if(qa) A=[qa.x,qa.y]; if(qb) B=[qb.x,qb.y];
    const A1 = qa ? [A[0]+RD[qa.dir][0]*SO, A[1]+RD[qa.dir][1]*SO] : A, B1 = qb ? [B[0]+RD[qb.dir][0]*SO, B[1]+RD[qb.dir][1]*SO] : B;
    const vertFirst = qa ? (qa.dir==='u'||qa.dir==='d') : (qb.dir==='u'||qb.dir==='d');
    const C = vertFirst ? [A1[0], B1[1]] : [B1[0], A1[1]];
    const pts=[A, A1, C, B1, B], out=[pts[0]];
    for(let i=1;i<pts.length;i++){ const l=out[out.length-1]; if(Math.hypot(pts[i][0]-l[0], pts[i][1]-l[1])>0.5) out.push(pts[i]); }
    for(let i=out.length-2;i>0;i--){ const a0=out[i-1], b0=out[i], c0=out[i+1]; if((Math.abs(a0[0]-b0[0])<0.5 && Math.abs(b0[0]-c0[0])<0.5) || (Math.abs(a0[1]-b0[1])<0.5 && Math.abs(b0[1]-c0[1])<0.5)) out.splice(i,1); }
    return out; }
  const tc = E.tankConn(p,a,b);
  if(tc==='in' && a.k!=='tank'){   // the inlet comes in over the top and drops into it
    const bx=tankBox(b), px = A[0] < (bx.x0+bx.x1)/2 ? bx.x0+bx.w*0.25 : bx.x1-bx.w*0.25, P=[px,bx.y0];
    if(A[1] < bx.y0-2) return Math.abs(A[0]-px)<0.5 ? [A,P] : [A,[px,A[1]],P];
    const yc = bx.y0-14; return [A,[A[0],yc],[px,yc],P]; }
  if(tc==='ovf'){   // the overflow leaves the side just below the top, then runs down to its drain
    const bx=tankBox(a), right = B[0] >= (bx.x0+bx.x1)/2, P=[right?bx.x1:bx.x0, bx.y0+Math.max(5,bx.h*0.12)];
    if(Math.abs(B[0]-P[0])<0.5) return [P,B];
    return [P,[B[0],P[1]],B]; }
  if(Math.abs(A[0]-B[0])<0.5 || Math.abs(A[1]-B[1])<0.5) return [A,B];
  const r = E.routeOf(p,a,b);
  return r==='vh' ? [A,[A[0],B[1]],B] : [A,[B[0],A[1]],B];
}
const ptsStr = pts => pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
function midOf(pts){ let L=0; const seg=[]; for(let i=1;i<pts.length;i++){ const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]); seg.push(d); L+=d; }
  let h=L/2; for(let i=1;i<pts.length;i++){ if(h<=seg[i-1]){ const t=seg[i-1]?h/seg[i-1]:0; return {x:pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t, y:pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t, dx:pts[i][0]-pts[i-1][0], dy:pts[i][1]-pts[i-1][1]}; } h-=seg[i-1]; }
  return {x:pts[0][0],y:pts[0][1],dx:1,dy:0}; }
function distSeg(px,py,a,b){ const dx=b[0]-a[0], dy=b[1]-a[1], l=dx*dx+dy*dy; let t=l?((px-a[0])*dx+(py-a[1])*dy)/l:0; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-a[0]-t*dx, py-a[1]-t*dy); }
function pipeAt(X,Y,tol=9){ let best=null, bd=tol; for(const p of ST.pipes){ if(!N(p.a)||!N(p.b)) continue; const pts=route(p); for(let i=1;i<pts.length;i++){ const d=distSeg(X,Y,pts[i-1],pts[i]); if(d<bd){ bd=d; best=p; } } } return best; }
function tankBox(n){ const t=E.tankGeo(n), w=Math.max(34,t.tl*view.k), h=Math.max(26,t.th*view.k), x=sx(n.x), y=sy(n.z); return {x0:x-w/2, x1:x+w/2, y0:y-h, y1:y, w, h, t}; }
function nodeAt(X,Y,tol=16){ let best=null, bd=tol; for(const n of ST.nodes){ let d=Math.hypot(sx(n.x)-X, sy(n.z)-Y);
    if(n.k==='tank'){ const b=tankBox(n); if(X>=b.x0-4&&X<=b.x1+4&&Y>=b.y0-4&&Y<=b.y1+4) d=Math.min(d,1); }
    if(d<bd){ bd=d; best=n; } } return best; }

/* ---------- drawing ---------- */
let raf = 0;
function draw(){ RC = new Map(); try{ draw0(); } finally { RC = null; } }
function draw0(){
  HH = null;
  const W = printFreeze ? printFreeze.W : (stage.clientWidth||800), H = printFreeze ? printFreeze.H : (stage.clientHeight||500);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const o = [];
  // grid every metre when readable
  if(view.k>=14){ const g=view.k>=30?1:(view.k>=14?2:5);
    for(let x=Math.ceil(wx(0)/g)*g; x<=wx(W); x+=g) o.push(`<line class="grid" x1="${sx(x).toFixed(1)}" y1="0" x2="${sx(x).toFixed(1)}" y2="${H}"/>`);
    for(let z=Math.ceil(wz(H)/g)*g; z<=wz(0); z+=g) o.push(`<line class="grid" x1="0" y1="${sy(z).toFixed(1)}" x2="${W}" y2="${sy(z).toFixed(1)}"/>`); }
  // zones
  for(const z of (ST.zones||[])){ const r=zRect(z), s=sel.has(z.id), w=zLabW(z);
    if(r.x1<0||r.x0>W||r.y1<0||r.y0>H) continue;
    o.push(`<g data-z="${z.id}"><rect class="zn${s?' sel':''}" x="${r.x0.toFixed(1)}" y="${r.y0.toFixed(1)}" width="${(r.x1-r.x0).toFixed(1)}" height="${(r.y1-r.y0).toFixed(1)}" rx="6"/>`
      + `<text class="znt" x="${(r.x0+10).toFixed(1)}" y="${(r.y0+4).toFixed(1)}" direction="ltr">${esc(z.lab||'ZONE')}</text>`
      + (s ? `<rect class="znh" x="${(r.x1-6).toFixed(1)}" y="${(r.y1-6).toFixed(1)}" width="12" height="12" rx="2"/>` : '') + `</g>`); }
  // levels
  for(const l of ST.levels){ const y=sy(l.z); if(y<-20||y>H+20) continue; const s=sel.has(l.id);
    o.push(`<g data-l="${l.id}" style="cursor:ns-resize"><line x1="0" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="transparent" stroke-width="14"/><line class="lv${s?' sel':''}" x1="56" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`+
      `<text class="lvt mono" x="60" y="${(y-5).toFixed(1)}" direction="ltr">${l.z>=0?'+':''}${uTxt(f(l.z,2)+' m')}</text><text class="lvt" x="128" y="${(y-5).toFixed(1)}" text-anchor="start" direction="ltr">\u2068${esc(l.lab||tr('lvl'))}\u2069</text></g>`); }
  // pipes
  const LB = [];   // labels to place without overlaps
  const R0 = R || {pipes:new Map(), nodes:new Map(), issues:[]};
  const vw = new Set(R0.issues.filter(i=>i.code==='vel').map(i=>i.id));
  const offS = pts=>{ if(printFreeze) return false; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const q of pts){ if(q[0]<x0)x0=q[0]; if(q[0]>x1)x1=q[0]; if(q[1]<y0)y0=q[1]; if(q[1]>y1)y1=q[1]; } return x1<-40||x0>W+40||y1<-40||y0>H+40; };
  for(const p of ST.pipes){ if(!N(p.a)||!N(p.b)) continue;
    if(!sel.has(p.id) && offS(route(p))) continue;   // off screen: nothing to draw
    const r = R0.pipes.get(p.id)||{}, pts = R0.rev&&R0.rev.has(p.id) ? [...route(p)].reverse() : route(p), w = Math.max(2.2, Math.min(7, E.bore(p)/9));
    const isRet = !!(R0.ret && R0.ret.has(p.id)); const sy = isRet ? 'hwr' : (r.sys||''), cls = 'pp'+(sy==='hw'||sy==='hwr'||(!sy&&r.hot)?' hot':'')+(sy==='ww'?' warm':'')+(sy==='npcw'?' np':'')+(isRet?' ret':'')+(vw.has(p.id)?' vw':'')+(p.shut&&r.ring?' shut':'');
    if(sel.has(p.id)) o.push(`<polyline class="psel" points="${ptsStr(pts)}" stroke-width="${w+6}"/>`);
    o.push(`<polyline class="${cls}" points="${ptsStr(pts)}" stroke-width="${w.toFixed(1)}"/>`);
    if(r.q>0 && !reduce && !isRet) o.push(`<polyline class="pflow" points="${ptsStr(pts)}"/>`);
    const m = midOf(pts), ang = Math.atan2(m.dy,m.dx)*180/Math.PI;
    o.push(`<path d="M-5 -4.5 L3 0 L-5 4.5" transform="translate(${m.x.toFixed(1)},${m.y.toFixed(1)}) rotate(${ang.toFixed(0)})" fill="none" stroke="var(--card)" stroke-width="2.2"/>`);
    if(show.lab){ const vert = Math.abs(m.dy)>Math.abs(m.dx);
      const sc = (isRet ? 'HWR' : String(r.sys||'cw').toUpperCase())+' ';
      const mk = show.mk ? markOf(p.id)+' · ' : '', full = `${mk}${sc}${E.sizeName(p)} · ${fu(r.q||0,'l/s',2)} ${uu('l/s')} · ${fu(r.v||0,'m/s',2)} ${uu('m/s')}`, short = mk+sc+E.sizeName(p);
      LB.push({pri:9, sel:sel.has(p.id), alts: show.mk ? [full, short, markOf(p.id)] : [full, short], cls:'plab mono', cands: vert
        ? [[m.x+8,m.y,'start','mid'],[m.x-8,m.y,'end','mid']]
        : [[m.x,m.y+6,'middle','top'],[m.x,m.y-6,'middle','bottom']]}); }
    o.push(`<polyline class="ph" data-p="${p.id}" points="${ptsStr(pts)}"/>`);
  }
  // pressure columns: height p/γ above each node, same scale as the drawing
  if(show.col && R){ for(const n of ST.nodes){ const r=R0.nodes.get(n.id); if(!r||!Number.isFinite(r.p)) continue; const h=r.p/E.gamma(15)*view.k; if(Math.abs(h)<1) continue;
      const x=sx(n.x), y=sy(n.z); const bad = r.margin!=null && r.margin<0; o.push(`<rect class="col${bad?' bad':''}" x="${(x-3).toFixed(1)}" y="${(h>0?y-h:y).toFixed(1)}" width="6" height="${Math.abs(h).toFixed(1)}" rx="2"/>`); } }
  // nodes: which way each connected pipe leaves the symbol (screen directions), and the flow direction
  const PD = new Map(); const addD=(id,d,kind)=>{ if(!PD.has(id)) PD.set(id,{dirs:[],out:null,inn:null}); const e=PD.get(id); if(d && !e.dirs.includes(d)) e.dirs.push(d); if(kind==='out'&&!e.out) e.out=d; if(kind==='in'&&!e.inn) e.inn=d; };
  const dirOf=(p0,p1)=>{ const dx=p1[0]-p0[0], dy=p1[1]-p0[1]; if(Math.abs(dx)<0.5&&Math.abs(dy)<0.5) return null; return Math.abs(dx)>=Math.abs(dy) ? (dx>0?'r':'l') : (dy>0?'d':'u'); };
  // direction of the first real stretch of pipe from the node: tiny jogs (a fitting a few cm off the line) are skipped
  const endDir = pts=>{ for(let i=1;i<pts.length;i++){ const dx=pts[i][0]-pts[i-1][0], dy=pts[i][1]-pts[i-1][1]; if(Math.hypot(dx,dy)>=4) return dirOf(pts[i-1],pts[i]); } return dirOf(pts[0],pts[pts.length-1]); };
  const USED = new Map(), use=(id,q)=>{ if(!q) return; if(!USED.has(id)) USED.set(id,new Set()); USED.get(id).add(q.id); };
  for(const p of ST.pipes){ if(!N(p.a)||!N(p.b)) continue; const pts=route(p); addD(p.a, endDir(pts), 'out'); addD(p.b, endDir(pts.slice().reverse()), 'in'); use(p.a, portOf(p,'a')); use(p.b, portOf(p,'b')); }
  // connection markers: shown while drawing pipes, or on the selected equipment; filled when a pipe is on them
  const marks=(n, ox, oy, show)=>{ const ps=portsOf(n); if(!ps || !show) return ''; const u=USED.get(n.id)||new Set(), OFF={u:[0,-9],d:[0,10],l:[-9,0],r:[9,0]}, AN={u:'middle',d:'middle',l:'end',r:'start'};
    return ps.map(q=>{ const c=PCOL[q.id]||'var(--draw)', on=u.has(q.id), x=q.x-ox, y=q.y-oy, t=OFF[q.dir];
      return `<g class="port"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${on?c:'var(--card)'}" stroke="${c}" stroke-width="1.8"/><text x="${(x+t[0]).toFixed(1)}" y="${(y+t[1]+3).toFixed(1)}" text-anchor="${AN[q.dir]}" font-size="9.5" font-weight="700" style="fill:${c}">${q.lab}</text></g>`; }).join(''); };
  for(const n of ST.nodes){ const x=sx(n.x), y=sy(n.z); if(x<-80||x>W+80||y<-80||y>H+80) continue;
    const r = R0.nodes.get(n.id), s = sel.has(n.id);
    if(n.k==='tank'){ drawTank(o,n,r,s); o.push(`<g pointer-events="none">${marks(n, 0, 0, mode==='pipe' || s || pipeFrom===n.id)}</g>`); continue; }
    o.push(`<g class="nd" data-n="${n.id}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})">`);
    o.push(`<rect x="-20" y="-20" width="40" height="40" fill="transparent"/>`);
    if(s) o.push(`<circle class="ring" r="21"/>`);
    if(R && R.crit===n.id && r && r.margin<0) o.push(`<circle class="crit" r="25"/>`);
    if(pipeFrom===n.id) o.push(`<circle class="ring" r="24" stroke-dasharray="4 3"/>`);
    o.push(symAuto(n, PD.get(n.id)));
    o.push(marks(n, x, y, mode==='pipe' || s || pipeFrom===n.id));
    const lab = drawName(n), dense = view.k < 30, minor = !!(E.TYPES[n.k]||{}).K || ['jn','tee','red','strn','balv','sol','flt','hammer','drain'].includes(n.k);
    const outlet = n.k==='fix'||n.k==='hose'||n.k==='heat';
    const below = [];
    const fitting = (FITK.has(n.k) && isDefLab(n)) || (n.k==='ptank' && (isDefLab(n) || String(n.lab).trim().toUpperCase()==='PV')) || (n.k==='fix' && (!n.lab || n.lab.trim().toUpperCase()===String((E.FIX[n.ft]||{}).ab||'').toUpperCase()));   // a fitting's default name adds nothing to its symbol: shown only when selected
    if(!(dense && minor && !s) && !(fitting && !s)) below.push({t:lab.length>22?lab.slice(0,21)+'…':lab, cls:'nlab'});
    const ex = R && R.exits && R.exits.get(n.id);
    if(show.mk && n.k!=='jn' && !(dense && ['tee','el90','el45','red'].includes(n.k))) below.push({t:markOf(n.id), cls:'psv'});
    if(ex && ex.size && minor && (!dense || s)) below.push({t:ex.size, cls:'psv'});
    if(below.length) LB.push({pri: outlet?3:(minor?7:5), sel:s, lines:below, cands:[[x,y+17,'middle','top'],[x+17,y+4,'start','top'],[x-17,y+4,'end','top'],[x+17,y+16,'start','top'],[x-17,y+16,'end','top'],[x,y+31,'middle','top'],[x,y+45,'middle','top'],[x+30,y+30,'start','top'],[x-30,y+30,'end','top']]});
    if(show.p && r && Number.isFinite(r.p) && !(dense && minor && !s)){
      const c = r.margin!=null ? (r.margin<0?'bad':'ok') : (r.p<0?'bad':'');
      const above = [];
      if(show.s) above.push({t:dense?fu(r.ps,'kPa',0):fu(r.ps,'kPa',1)+' '+uu('kPa'), cls:'psv'});
      if(r.hotTap){ const hc = r.hotTap.margin!=null ? (r.hotTap.margin<0?'bad':'ok') : '';
        if(dense) above.push({t:pS(r,0)+'/'+pS(r.hotTap,0), cls:'pv '+(c==='bad'||hc==='bad'?'bad':c)});   // cold/hot on one line when zoomed out
        else { above.push({t:pS(r,1,1)+' CW', cls:'pv '+c}); above.push({t:pS(r.hotTap,1,1)+' HW', cls:'pv '+hc}); } }
      else above.push({t:dense?pS(r,0):pS(r,1,1), cls:'pv '+c});
      LB.push({pri: outlet?1:(minor?6:2), sel:s, lines:above, cands:[[x,y-15,'middle','bottom'],[x+17,y-4,'start','bottom'],[x-17,y-4,'end','bottom'],[x+17,y-16,'start','bottom'],[x-17,y-16,'end','bottom'],[x,y-29,'middle','bottom'],[x,y-43,'middle','bottom'],[x+30,y-30,'start','bottom'],[x-30,y-30,'end','bottom']]});
    }
    o.push(`<title>${esc(name(n.id))}</title></g>`);
  }
  if(dropHint && N(dropHint.p.a) && N(dropHint.p.b)){ const pts=route(dropHint.p);
    o.push(`<polyline class="snapp" points="${ptsStr(pts)}"/><circle class="snapc" cx="${sx(dropHint.x).toFixed(1)}" cy="${sy(dropHint.z).toFixed(1)}" r="9"/>`); }
  if(!(quick && !printFreeze)) placeLabels(o, LB, W, H);
  if(rubber) o.push(`<line class="rub" x1="${rubber.x1}" y1="${rubber.y1}" x2="${rubber.x2}" y2="${rubber.y2}"/>`);
  if(box){ const x=Math.min(box.x1,box.x2), y=Math.min(box.y1,box.y2); o.push(`<rect class="box${box.zone?' zbox':''}" x="${x}" y="${y}" width="${Math.abs(box.x2-box.x1)}" height="${Math.abs(box.y2-box.y1)}"/>`); }
  // elevation ruler (left) and scale bar (bottom)
  o.push(`<rect x="0" y="0" width="52" height="${H}" fill="var(--card)" opacity=".88"/><line class="ruler" x1="52" y1="0" x2="52" y2="${H}"/>`);
  const ul = US() ? 0.3048 : 1, stp = [0.5,1,2,5,10,20,50,100,200].find(q=>q*ul*view.k>=34) || 500;   // the ruler steps in whole metres or whole feet
  for(let i=Math.ceil(wz(H)/ul/stp); i*stp*ul<=wz(0); i++){ const y=sy(i*stp*ul); if(y<24) continue; o.push(`<line class="ruler" x1="44" x2="52" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="rt mono" x="42" y="${(y+4).toFixed(1)}" text-anchor="end">${f(i*stp,stp<1?1:0)}</text>`); }
  o.push(`<text class="rt" x="6" y="14">${esc(tr('vscale').replace('(m)','('+uu('m')+')'))}</text>`);
  const bar = stp*ul*view.k, bx = W-bar-22, by = H-30;
  o.push(`<line class="sbar" x1="${bx}" x2="${bx+bar}" y1="${by}" y2="${by}"/><line class="sbar" x1="${bx}" x2="${bx}" y1="${by-5}" y2="${by+5}"/><line class="sbar" x1="${bx+bar}" x2="${bx+bar}" y1="${by-5}" y2="${by+5}"/><text class="rt mono" x="${bx+bar/2}" y="${by-8}" text-anchor="middle">${f(stp,stp<1?1:0)} ${uu('m')}</text>`);
  svg.innerHTML = o.join('');
}
function drawTank(o,n,r,s){
  const b = tankBox(n), t=b.t, k=b.h/t.th, xL=b.x0, xR=b.x1, yb=b.y1;
  const yH = yb - t.hw*k, yLw = yb - t.lw*k;
  o.push(`<g class="nd" data-n="${n.id}">`);
  o.push(`<rect x="${xL.toFixed(1)}" y="${yH.toFixed(1)}" width="${b.w.toFixed(1)}" height="${(yb-yH).toFixed(1)}" fill="color-mix(in srgb,var(--blue) 26%,transparent)"/>`);
  o.push(`<path d="M${xL.toFixed(1)} ${b.y0.toFixed(1)} V${yb.toFixed(1)} H${xR.toFixed(1)} V${b.y0.toFixed(1)}" fill="none" stroke="var(--draw)" stroke-width="2.2" stroke-linejoin="round"/>`);
  o.push(`<line x1="${(xL+1).toFixed(1)}" x2="${(xR-1).toFixed(1)}" y1="${yH.toFixed(1)}" y2="${yH.toFixed(1)}" stroke="var(--blue)" stroke-width="2"/>`);
  o.push(`<line x1="${(xL+1).toFixed(1)}" x2="${(xR-1).toFixed(1)}" y1="${yLw.toFixed(1)}" y2="${yLw.toFixed(1)}" stroke="var(--blue)" stroke-width="1.4" stroke-dasharray="5 4"/>`);
  if(b.h>=60 && b.w>=60){ o.push(`<text class="psv" x="${(xR-4).toFixed(1)}" y="${(yH-3).toFixed(1)}" text-anchor="end">HWL</text><text class="psv" x="${(xR-4).toFixed(1)}" y="${(yLw-3).toFixed(1)}" text-anchor="end">LWL</text>`); }
  { const ps=portsOf(n)||[], out=ps.find(q=>q.id==='out'), inn=ps.find(q=>q.id==='in'), L = inn && inn.dir!=='u' ? inn.dir==='r' : !!(out && out.dir==='l'), xo = L ? xL : xR, yo = b.y0+Math.max(9,b.h*0.2), d = L ? -1 : 1;
    o.push(`<path d="M${xo.toFixed(1)} ${yo.toFixed(1)} h${(d*9).toFixed(1)} v6" fill="none" stroke="var(--draw)" stroke-width="2"/><text class="psv" x="${(xo+d*11).toFixed(1)}" y="${(yo+3).toFixed(1)}" text-anchor="${L?'end':'start'}">OF</text>`); }
  if(s) o.push(`<rect class="ring" x="${(xL-5).toFixed(1)}" y="${(b.y0-5).toFixed(1)}" width="${(b.w+10).toFixed(1)}" height="${(b.h+10).toFixed(1)}" rx="6"/>`);
  const lab = (show.mk ? markOf(n.id)+' · ' : '')+drawName(n);
  o.push(`<text class="nlab" x="${sx(n.x).toFixed(1)}" y="${(yb+(mode==='pipe'||s?29:17)).toFixed(1)}" text-anchor="middle">${esc(lab.length>22?lab.slice(0,21)+'…':lab)}</text>`);
  if(show.p && r && Number.isFinite(r.p)) o.push(`<text class="pv" x="${sx(n.x).toFixed(1)}" y="${(b.y0-7).toFixed(1)}" text-anchor="middle">${view.k<30?pS(r,0):pS(r,1,1)}</text>`);
  o.push(`<title>${esc(name(n.id))}</title></g>`);
}
/* Greedy label placement: highest priority first, each label tries its candidate spots and takes the first that
   overlaps no symbol and no label already placed. Low-priority labels that fit nowhere are left out. */
const FITK = new Set(['gate','ball','bfly','globe','check','balv','sol','flt','flex','el90','el45','tee','red','jn','strn']);
function placeLabels(o, LB, W, H){
  const CW = {nlab:6.9, psv:6.2, plab:6.2, pv:7.1}, LH = 13;
  const boxes = [];   // obstacles: symbols, tanks, labels already placed
  for(const n of ST.nodes){ if(n.k==='tank'){ const b=tankBox(n); boxes.push([b.x0-2,b.y0-16,b.x1+2,b.y1+24]); continue; } const x=sx(n.x), y=sy(n.z); boxes.push([x-15,y-12,x+15,y+12]); }
  boxes.push([0,0,54,H]);
  for(const z of (ST.zones||[])){ const r=zRect(z); boxes.push([r.x0, r.y0-10, r.x0+zLabW(z)+10, r.y0+9]); }
  for(const l of ST.levels){ const y=sy(l.z); boxes.push([56, y-17, 134 + 6.4*Math.min(40,(l.lab||tr('lvl')).length), y-1]); }
  const soft = [];   // pipes: avoided when possible, crossed when there is no other room
  for(const p of ST.pipes){ if(!N(p.a)||!N(p.b)) continue; const pts=route(p);
    for(let i=1;i<pts.length;i++){ const a=pts[i-1], b=pts[i]; soft.push([Math.min(a[0],b[0])-2, Math.min(a[1],b[1])-2, Math.max(a[0],b[0])+2, Math.max(a[1],b[1])+2]); } }
  const ov = (r,b)=> r[0]<b[2] && r[2]>b[0] && r[1]<b[3] && r[3]>b[1];
  const grid = list=>{ const G=new Map(), C=64, cells=(r,f)=>{ for(let i=Math.floor(r[0]/C); i<=Math.floor(r[2]/C); i++) for(let j=Math.floor(r[1]/C); j<=Math.floor(r[3]/C); j++) f((i+2048)*4096+(j+2048)); };
    const add=r=>cells(r,k=>{ let a=G.get(k); if(!a) G.set(k,a=[]); a.push(r); }); list.forEach(add);
    return {add, any:r=>{ let f=false; cells(r,k=>{ if(f) return; const a=G.get(k); if(a) for(const b of a) if(ov(r,b)){ f=true; break; } }); return f; }}; };
  const GB = grid(boxes), GS = grid(soft); boxes.push = function(r){ GB.add(r); return Array.prototype.push.call(this, r); };
  const hit = (r,pass) => GB.any(r) || (pass===0 && GS.any(r));
  const CWc = new Map(), wOf = (t,cls) => { let c=CWc.get(cls); if(c===undefined){ c=CW[(cls||'').split(' ')[0]] || 6.6; CWc.set(cls,c); } return t.length*c + 2; };
  LB.sort((a,b)=> (b.sel?1:0)-(a.sel?1:0) || a.pri-b.pri);
  for(const L of LB){
    const variants = L.alts ? L.alts.map(t=>[{t, cls:L.cls}]) : [L.lines];
    let done=false;
    for(let pass=0; pass<2 && !done; pass++)
    for(const lines of variants){
      const w = Math.max(...lines.map(l=>wOf(l.t,l.cls))), h = lines.length*LH;
      for(const [cx,cy,anchor,va] of L.cands){
        const x0 = anchor==='middle' ? cx-w/2 : anchor==='start' ? cx : cx-w;
        const y0 = va==='top' ? cy : va==='bottom' ? cy-h : cy-h/2;
        const r = [x0-4, y0-1, x0+w+4, y0+h+1];
        if(r[0]<54 || r[2]>W || r[1]<0 || r[3]>H) continue;
        if(hit(r,pass) && !(L.sel && cx===L.cands[0][0] && cy===L.cands[0][1])) continue;
        boxes.push(r);
        lines.forEach((l,i)=> o.push(`<text class="${l.cls}" x="${cx.toFixed(1)}" y="${(y0+LH*(i+1)-3).toFixed(1)}" text-anchor="${anchor}">${esc(l.t)}</text>`));
        done=true; break;
      }
      if(done) break;
    }
    if(!done && L.pri<=3){ // outlets always show: take the spot that overlaps least
      const lines = variants[0], w = Math.max(...lines.map(l=>wOf(l.t,l.cls))), h = lines.length*LH;
      const area = (r,b)=> Math.max(0,Math.min(r[2],b[2])-Math.max(r[0],b[0])) * Math.max(0,Math.min(r[3],b[3])-Math.max(r[1],b[1]));
      let best=null, bs=Infinity;
      for(const [cx,cy,anchor,va] of L.cands){ const x0 = anchor==='middle' ? cx-w/2 : anchor==='start' ? cx : cx-w, y0 = va==='top' ? cy : va==='bottom' ? cy-h : cy-h/2;
        const r=[x0-2,y0-1,x0+w+2,y0+h+1]; if(r[0]<54 || r[2]>W || r[1]<0 || r[3]>H) continue;
        const sc = boxes.reduce((t,b)=>t+area(r,b),0) + 0.25*soft.reduce((t,b)=>t+area(r,b),0) + (cx===L.cands[0][0]&&cy===L.cands[0][1]?0:1);
        if(sc<bs){ bs=sc; best=[cx,cy,anchor,va,y0,r]; } }
      if(!best){ const [cx,cy,anchor,va]=L.cands[0]; best=[cx,cy,anchor,va, va==='top'?cy:cy-h, null]; }
      const [cx,,anchor,,y0,r]=best; if(r) boxes.push(r);
      lines.forEach((l,i)=> o.push(`<text class="${l.cls}" x="${cx.toFixed(1)}" y="${(y0+LH*(i+1)-3).toFixed(1)}" text-anchor="${anchor}">${esc(l.t)}</text>`));
    }
  }
}
/* ---------- zones: named dashed boxes around a room or a group of fixtures ---------- */
const zRect = z=>{ const x0=sx(z.x0), x1=sx(z.x1), y0=sy(z.z1), y1=sy(z.z0); return {x0,x1,y0,y1}; };
const zLabW = z=> Math.max(30, 6.7*(z.lab||'ZONE').length + 20);
function zoneAt(X,Y,tol){ const zs=ST.zones||[];
  for(let i=zs.length-1;i>=0;i--){ const z=zs[i], r=zRect(z);
    if(sel.has(z.id) && Math.hypot(X-r.x1,Y-r.y1)<tol+3) return {z, part:'size'};
    if(X>=r.x0 && X<=r.x0+zLabW(z) && Y>=r.y0-9 && Y<=r.y0+8) return {z, part:'body'};
    const inX = X>=r.x0-tol && X<=r.x1+tol, inY = Y>=r.y0-tol && Y<=r.y1+tol;
    if(inX && inY && (Math.abs(X-r.x0)<tol || Math.abs(X-r.x1)<tol || Math.abs(Y-r.y0)<tol || Math.abs(Y-r.y1)<tol)) return {z, part:'body'}; }
  return null; }
const inZone = (z,n)=> n.x>=z.x0-1e-6 && n.x<=z.x1+1e-6 && n.z>=z.z0-1e-6 && n.z<=z.z1+1e-6;
function zoneName(nodes){   // a sensible first name from what is inside: BATH-1, KITCHEN-1, ZONE-1
  const ft = new Set(nodes.filter(n=>n.k==='fix').map(n=>n.ft));
  const base = (ft.has('shr')||ft.has('bt')||ft.has('wc')) ? 'BATH' : (ft.has('ks')||ft.has('dw')) ? 'KITCHEN' : (ft.has('cw')||ft.has('lt')) ? 'LAUNDRY' : 'ZONE';
  let i=1; while((ST.zones||[]).some(z=>z.lab===base+'-'+i)) i++; return base+'-'+i; }
function addZone(x0,z0,x1,z1){ pushUndo(); ST.zones = ST.zones||[];
  const z={id:nid('z'), x0:Math.min(x0,x1), x1:Math.max(x0,x1), z0:Math.min(z0,z1), z1:Math.max(z0,z1)}; z.lab = zoneName(ST.nodes.filter(n=>inZone(z,n)));
  ST.zones.push(z); sel=new Set([z.id]); if(mode==='zone') setMode('sel'); changed(); setTimeout(()=>{ const i=$('wq_zlab'); if(i){ i.focus(); i.select(); } },30); }
function groupZone(ids){ const ns=ids.map(N).filter(Boolean); if(!ns.length) return; const pad=0.7;
  addZone(Math.min(...ns.map(n=>n.x))-pad, Math.min(...ns.map(n=>n.z))-pad, Math.max(...ns.map(n=>n.x))+pad, Math.max(...ns.map(n=>n.z))+pad+0.5); }
let quickT=0, quick=false;   // big drawings: labels wait until a zoom or pan stops (as CAD programs do)
function moving(){ if(ST.nodes.length<=150) return; quick=true; clearTimeout(quickT); quickT=setTimeout(()=>{ quick=false; redraw(); }, 160); }
let needSolve=false;   // a drag solves once per frame, not once per pointer event
function resolve(){ needSolve=true; moving(); redraw(); }
function redraw(){ if(raf) return; raf = requestAnimationFrame(()=>{ raf=0; if(needSolve){ needSolve=false; R=E.solve(ST); } draw(); }); }

/* ---------- recompute + panels ---------- */
let hashT = 0;
function save(){ clearTimeout(hashT); hashT = setTimeout(saveHash, 300); }   // settings that do not change the hydraulics
function changed(opts={}){
  HH = null; R = E.solve(ST);
  draw(); renderResults(); if(!opts.keepProps) renderProps();
  clearTimeout(hashT); hashT = setTimeout(saveHash, 300);
  if(window.WPRES && WPRES.onRun) try{ WPRES.onRun(); }catch(e){}
}

const isVac = r => r && R && R.pvac!=null && r.p < R.pvac - 0.05;
const pS = (r, d, unit) => isVac(r) ? tr('vac') : fu(r.p, 'kPa', d) + (unit ? ' '+uu('kPa') : '');
function issueText(i){
  const n = i.id ? esc(name(i.id)) : '';
  const rn = i.id ? (R.nodes.get(i.id)||{}) : {}, rp = i.id ? (R.pipes.get(i.id)||{}) : {};
  const a = {name:`<b>${n}</b>`, v:f(rp.v,2), max: i.code==='high'? f(R.set.pmax,0) : f(rp.vmax,1), re:f(rp.re,0), t:f(rp.t,0), p:f(i.code==='suction'?rn.suction:(i.code==='high'?rn.ps:(/^npsh/.test(i.code)?rn.npsha:rn.p)),/^npsh/.test(i.code)?2:1), req:f(rn.req,1)};
  // every value going into a message is escaped: our own keys are translated, '@id' becomes a name, any other text (zone names...) is shown as text
  Object.assign(a, Object.fromEntries(Object.entries(i.a||{}).map(([k,v])=>[k, typeof v==='string' && /^\{\w+\}$/.test(v) ? tr(v.slice(1,-1)) : typeof v==='string' && v[0]==='@' ? `<b>${esc(name(v.slice(1)))}</b>` : typeof v==='string' ? esc(v) : v])));
  const upc = ST.set.code==='upc', key = 'i_'+i.code;
  let txt = tr(upc && (T[key+'_u']!=null || WPT.en[key+'_u']!=null) ? key+'_u' : key, a);
  if(upc) txt = txt.replace(/\s*\((?:IPC|Table 604|Table E103)[^)]*\)/g,'').replace(/\s*IPC [0-9.]+(?:,\s*[0-9.]+)*:?/g,'');
  return uTxt(txt);
}
/* ---------- results: summary, status, and the dock with its tabs ---------- */
const prosty = document.createElement('style'); prosty.textContent = `
main#tools>.wrap{max-width:min(1720px,96vw);width:auto}
#wp .ptitle{all:unset;cursor:pointer;font:600 14px "IBM Plex Sans",sans-serif;color:var(--muted);padding:6px 8px;border-radius:8px;max-width:min(46ch,100%);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#wp .ptitle:hover{color:inherit}#wp .ptitle:focus-visible{outline:2px solid var(--blue)}
#wp .res{grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}
#wp .dock{padding:0;overflow:hidden}
#wp .dtabs{display:flex;gap:2px;padding:8px 10px 0;overflow-x:auto;border-bottom:1px solid var(--line);scrollbar-width:thin}
#wp .dtabs button{all:unset;cursor:pointer;white-space:nowrap;font:600 14px "IBM Plex Sans",sans-serif;color:var(--muted);padding:9px 13px 10px;border-bottom:3px solid transparent;border-radius:8px 8px 0 0}
#wp .dtabs button:hover{color:inherit;background:color-mix(in srgb,var(--blue) 7%,transparent)}
#wp .dtabs button[aria-selected=true]{color:var(--blue);border-bottom-color:var(--blue)}
#wp .dtabs button:focus-visible{outline:2px solid var(--blue);outline-offset:-3px}
#wp .dtabs i{font-style:normal;font:600 12px "IBM Plex Mono",monospace;margin-inline-start:6px;padding:1px 7px;border-radius:99px;background:var(--line);color:var(--ink,inherit)}
#wp .dtabs i:empty{display:none}#wp .dtabs i.bad{background:var(--bad);color:light-dark(#fff,#1a0008)}#wp .dtabs i.warn{background:var(--warn);color:light-dark(#fff,#1a1000)}
#wp .dtools{display:flex;gap:8px;align-items:center;justify-content:flex-end;padding:8px 14px 0}
#wp .dtools[hidden]{display:none}
#wp .dtools input{min-width:0;flex:0 1 260px;padding:7px 10px;border-radius:9px;border:1px solid var(--line);background:var(--bg,transparent);color:inherit;font:500 14px "IBM Plex Sans",sans-serif}
#wp .dtools input:focus{outline:2px solid var(--blue);outline-offset:1px}
#wp .dpan{padding:12px 14px 14px;max-height:min(62vh,640px);overflow:auto;scrollbar-width:thin}
#wp .dpan[hidden]{display:none}
#wp .dpan:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
#wp.wpwarn,#wp .dpan.wpwarn{margin:0;gap:6px;align-content:start}
#wp .dpan table.ref{font-size:14px;min-width:0}
#wp .dpan table.ref th,#wp .dpan table.ref td{padding:6px 9px;white-space:nowrap}
#wp .dpan table.ref td.wr{white-space:normal;min-width:150px}
#wp .dpan table.ref th{position:sticky;top:-12px;background:var(--card);z-index:1;text-transform:none;letter-spacing:0;font-size:13px}
#wp .dpan table.ref th button{all:unset;cursor:pointer;color:inherit;font-weight:600}
#wp .dpan table.ref th button:hover{color:var(--blue)}#wp .dpan table.ref th button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
#wp .dpan table.ref th[aria-sort=ascending] button::after{content:" ▲";font-size:10px}#wp .dpan table.ref th[aria-sort=descending] button::after{content:" ▼";font-size:10px}
#wp .dpan table.ref td.s,#wp .dpan table.ref th.s{text-align:start}
[dir=rtl] #wp .dpan table.ref td.nw{direction:ltr;text-align:right}
#wp .dpan table.ref tr.on td{background:color-mix(in srgb,var(--sel) 16%,transparent)}
#wp .dpan table.ref tr.tot td{font-weight:600;border-top:2px solid var(--line)}
#wp .dpan h4{margin:14px 0 6px;font:600 15px "IBM Plex Sans",sans-serif}#wp .dpan h4:first-child{margin-top:0}
#wp .dpan p.nt{margin:0 0 10px;color:var(--muted);font-size:13.5px;max-width:90ch}
#wp .ck{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 12px;align-items:start;border:1px solid var(--line);border-inline-start:4px solid var(--ckc);border-radius:10px;padding:8px 12px;font-size:14px}
#wp .ck.bad{--ckc:var(--bad)}#wp .ck.warn{--ckc:var(--warn)}#wp .ck.info{--ckc:var(--blue)}#wp .ck.acc{--ckc:var(--muted)}
#wp .ck .sv{font:600 12.5px "IBM Plex Sans",sans-serif;color:var(--ckc);min-width:5.4em;padding-top:2px}
#wp .ck .sv small{display:block;font:500 12px "IBM Plex Mono",monospace;color:var(--muted);direction:ltr;text-align:start}
#wp .ck .ackb{display:flex;gap:6px}
#wp .ck .ackb button,#wp .ackf button{all:unset;cursor:pointer;font:600 13px "IBM Plex Sans",sans-serif;color:var(--blue);padding:5px 8px;border-radius:7px;min-height:18px}
#wp .ck .ackb button:hover,#wp .ackf button:hover{background:color-mix(in srgb,var(--blue) 10%,transparent)}#wp .ck button:focus-visible{outline:2px solid var(--blue)}
#wp .ck em{display:block;font-style:normal;color:var(--muted);font-size:13px;margin-top:2px}
#wp .ackf{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
#wp .ackf input{flex:1 1 240px;min-width:0;padding:7px 10px;border-radius:8px;border:1px solid var(--inpl);background:var(--inp);color:inherit;font:500 14px "IBM Plex Sans",sans-serif}
.pch{display:block;width:100%;height:auto;direction:ltr;max-width:1180px}.pch.p{max-width:480px}
.pch text{font:500 11px "IBM Plex Sans",sans-serif;fill:var(--muted)}
.pch .v{font-family:"IBM Plex Mono",monospace}.pch .g{stroke:var(--line);stroke-width:1}.pch .ax{stroke:var(--muted);stroke-width:1}
.pch .a{fill:none;stroke:var(--blue);stroke-width:2.2;stroke-linejoin:round}.pch .b{fill:none;stroke:light-dark(#b35900,#ffb45e);stroke-width:2;stroke-dasharray:7 4;stroke-linejoin:round}.pch .c{fill:none;stroke:var(--muted);stroke-width:2.4}
.pch text.ta{fill:var(--blue);font-weight:600}.pch text.tb{fill:light-dark(#8f4700,#ffb45e);font-weight:600}.pch text.tc{font-weight:600}
#wp .psel1{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:10px;font-weight:600;font-size:14px}
#wp .psel1 select{max-width:100%;padding:7px 9px;border-radius:9px;border:1px solid var(--inpl);background:var(--inp);color:inherit;font:600 14px "IBM Plex Sans",sans-serif}
#wp .eqch{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:14px;margin-top:14px}#wp .eqch figure{margin:0;border:1px solid var(--line);border-radius:12px;padding:10px 12px}
#wp .eqch figcaption,.rp figcaption{font:600 13.5px "IBM Plex Sans",sans-serif;margin-bottom:4px}
#wp .box.wide{width:min(760px,100%);max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box}
#wp .pjf{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 14px}
#wp .pjf label{display:grid;gap:4px;font-size:13.5px;color:var(--muted)}#wp .pjf label.w{grid-column:1/-1}
#wp .pjf input,#wp .pjf textarea{box-sizing:border-box;width:100%;padding:8px 10px;border-radius:9px;border:1px solid var(--inpl);background:var(--inp);color:var(--ink);font:500 15px "IBM Plex Sans",sans-serif}
#wp .pjf textarea{min-height:96px;resize:vertical}#wp .pjf :is(input,textarea):focus{outline:2px solid var(--blue);outline-offset:1px}
`; document.head.appendChild(prosty);

/* marks (P-01, WC-03...) follow the flow from the source and are worked out when first needed after a change */
let MK=null, MKR=null; function markOf(id){ if(!R) return ''; if(MKR!==R){ MK=WPP.marks(ST,R); MKR=R; } const t=String(id), h=t.endsWith('#h'); return (MK.get(h?t.slice(0,-2):t)||'')+(h?' HW':''); }
const levelOf = z => { let b=null; ST.levels.forEach(l=>{ if(l.z<=z+0.05 && (!b||l.z>b.z)) b=l; }); return b ? (b.lab||tr('lvl')) : ''; };
const placeOf = n => { const z=(ST.zones||[]).find(q=>inZone(q,n)); return [levelOf(n.z), z&&z.lab].filter(Boolean).join(' · '); };
const itemName = n => { const d=defName(n); return n.k==='fix' ? tr('f_'+n.ft)+(n.lab&&n.lab!==d?' · '+n.lab:'') : palName(n.k,n)+(isDefLab(n)?'':' · '+n.lab); };
/* mark plus name, unless the name only repeats the mark's letters */
const tag = id => { const m=markOf(id), n=name(id).replace(/ \(HW\)$/,''); return m.replace(/-\d+( HW)?$/,'')===n ? m : m+' '+n; };
const accOf = i => (ST.acc||{})[WPP.accKey(i)];
const kindName = k => { const [a,b]=k.split(':'); return a==='fix'?tr('f_'+b):a==='heat'?tr('h_'+b):a==='pump'?tr(b==='lift'?'k_tpump':'k_pump'):tr('k_'+a); };
const goTo = id => { const g=String(id).replace(/#h$/,''); if(!N(g)&&!P(g)) return; sel=new Set([g]); focusOn(g); renderProps(); draw(); if(['out','pipes','equip','path'].includes(tab)) renderTab(tab); };

/* tables: cols {k, t title, u unit, d decimals, s (text column)}; a cell is a number, text, or {v, c class} */
const TS = {};
const thead = c => esc(c.t)+(c.u?` <span dir="ltr">(${esc(uu(c.u))})</span>`:'');
const cellTxt = (c,x) => { const v=x&&typeof x==='object'?x.v:x; return typeof v==='number' ? (c.u?fu(v,c.u,c.d):f(v,c.d||0)) : v==null?'':String(v); };
function table(id, cols, rows, {sort=true, foot=null}={}){
  const st=TS[id]; let rs=rows; if(sort && st){ const val=r=>{ const x=r.c[st.k]; return x&&typeof x==='object'?x.v:x; }; rs=[...rows].sort((a,b)=>{ const x=val(a),y=val(b); return st.d*((typeof x==='number'&&typeof y==='number')?x-y:String(x??'').localeCompare(String(y??''),undefined,{numeric:true})); }); }
  const q = sort && $('wd_q') ? normS($('wd_q').value).trim() : ''; if(q) rs=rs.filter(r=>q.split(' ').every(w=>normS(cols.map(c=>cellTxt(c,r.c[c.k])).join(' ')).includes(w)));
  const row=(r,cl='')=>`<tr${r.id?` data-id="${esc(String(r.id).replace(/#h$/,''))}"`:''} class="${[cl,r.id&&sel.has(String(r.id).replace(/#h$/,''))?'on':''].filter(Boolean).join(' ')}">${cols.map(c=>{ const x=r.c[c.k]; return `<td class="${[c.s?'s':'mono',c.w?'wr':'',c.nw?'nw':c.nb?'nb':'',(x&&x.c)||''].filter(Boolean).join(' ')}"${c.s?'':' dir="ltr"'}>${esc(cellTxt(c,x))}</td>`; }).join('')}</tr>`;
  return `<table class="ref" id="${id}"><thead><tr>${cols.map(c=>`<th scope="col" class="${c.s?'s':''}"${sort&&st&&st.k===c.k?` aria-sort="${st.d>0?'ascending':'descending'}"`:''}>${sort?`<button type="button" data-so="${c.k}">${thead(c)}</button>`:thead(c)}</th>`).join('')}</tr></thead><tbody>${rs.map(r=>row(r)).join('')||`<tr><td class="s" colspan="${cols.length}">${esc(tr('dk_none'))}</td></tr>`}${foot&&!q?row(foot,'tot'):''}</tbody></table>`;
}
const col=(k,t,u,d,o={})=>Object.assign({k,t:tr(t),u,d},o), S1={s:1}, NW={s:1,nw:1};

/* ---- the data behind each table, shared by the dock, the report and the Excel file ---- */
const DATA = {
  out(){ const ids=[]; ST.nodes.forEach(n=>{ const r=R.nodes.get(n.id); if(r&&r.req!=null){ ids.push(n.id); if(R.dual&&R.dual.get(n.id)&&R.nodes.get(R.dual.get(n.id))) ids.push(R.dual.get(n.id)); } });
    const rows=ids.map(id=>{ const n=N(id.replace(/#h$/,'')), r=R.nodes.get(id), bad=r.margin<-0.01, hi=r.ps>R.set.pmax+0.01, h=id.endsWith('#h');
      return {id, m:r.margin, c:{mk:markOf(id), nm:n.k==='fix'?name(id):itemName(n), pl:placeOf(n), z:n.z, n:n.k==='fix'?Math.max(1,+n.n||1):1, q:r.q!=null?r.q:(n.k==='hose'?+(n.q??E.DEF.hose.q):r.qh), fu:r.fuc?r.fuc.fu:null, p:isVac(r)?{v:tr('vac'),c:'bad'}:{v:r.p}, req:r.req, mg:{v:isVac(r)?null:r.margin,c:bad?'bad':'ok'}, ps:{v:r.ps,c:hi?'warn':''}, st:{v:bad?tr('short'):hi?tr('high'):tr('ok'),c:bad?'bad':hi?'warn':'ok'}}}; }).sort((a,b)=>a.m-b.m);
    return {cols:[col('mk','c_mk','',0,NW),col('nm','c_name','',0,S1),col('pl','c_place','',0,S1),col('z','c_lvl','m',2),col('n','c_qty','',0),col('fu','c_fu','',2),col('q','c_q','l/s',2),col('p','c_p','kPa',1),col('req','c_need','kPa',1),col('mg','o_marg','kPa',1),col('ps','c_ps','kPa',1),col('st','c_ok','',0,S1)], rows}; },
  pipes(){ const W=p=>R.rev&&R.rev.has(p.id); const rows=ST.pipes.filter(p=>R.pipes.get(p.id)&&N(p.a)&&N(p.b)).map(p=>{ const r=R.pipes.get(p.id), fast=r.q>0&&r.v>r.vmax+1e-9, g=r.le>0?r.dp/r.le*1000:0;
      return {id:p.id, c:{mk:markOf(p.id), ft:markOf(W(p)?p.b:p.a)+' → '+markOf(W(p)?p.a:p.b), sy:String(r.sys||'cw').toUpperCase(), mt:tr('m_'+p.mat).replace(/ *\(.*\)$/,''), sz:E.sizeName(p), d:r.d, l:r.l, fu:r.fu||0, q:r.q, v:{v:r.v,c:fast?'warn':''}, vm:r.vmax, g:{v:g,c:R.set.rmax>0&&r.q>0&&g>R.set.rmax*1.001?'warn':''}, dp:r.dp}}; }).sort((a,b)=>String(a.c.mk).localeCompare(String(b.c.mk),undefined,{numeric:true}));
    return {cols:[col('mk','c_mk','',0,NW),col('ft','c_from','',0,NW),col('sy','sys','',0,S1),col('mt','mat','',0,{s:1,nb:1}),col('sz','c_sz','',0),col('d','o_bore','mm',2),col('l','c_l','m',2),col('fu','c_fu','',2),col('q','c_q','l/s',2),col('v','c_v','m/s',2),col('vm','c_vlim','m/s',1),col('g','c_grad','Pa/m',0),col('dp','c_dp','kPa',2)], rows}; },
  path(id){ const w=WPP.pathTo(R,id); if(!w) return null; const cols=[col('mk','c_mk','',0,NW),col('ft','c_from','',0,NW),col('sz','c_sz','',0),col('l','c_l','m',2),col('q','c_q','l/s',2),col('v','c_v','m/s',2),col('st','c_start','kPa',2),col('li','c_lift','kPa',2),col('dp','c_fric','kPa',2),col('ex','c_fitl','kPa',2),col('dv','c_dev','kPa',2),col('en','c_end','kPa',2)];
    const PN=new Map(R.st.pipes.map(p=>[p.id,p]));
    const rows=w.rows.map(x=>({id:x.pipe, c:{mk:markOf(x.pipe), ft:markOf(x.a)+' → '+markOf(x.b), sz:E.sizeName(PN.get(x.pipe)), l:x.l, q:x.r.q, v:x.r.v, st:x.start, li:x.lift, dp:-x.dp, ex:-x.exit, dv:x.dev, en:x.end}}));
    return {w, cols, rows, foot:{c:{mk:'', ft:tr('total'), l:w.len, li:w.lift, dp:-w.dp, ex:-w.exit, dv:w.dev, en:w.end}}}; },
  equip(){ const K=['main','tank','pump','ptank','prv','meter','bfp','strn','soft','heat','xtank','tmv','circ','relief','balv','sol','flt'], rows=ST.nodes.filter(n=>K.includes(n.k)).map(n=>({id:n.id, c:{mk:markOf(n.id), nm:itemName(n), pl:placeOf(n), z:n.z, du:uTxt(eqDuty(n))}})).sort((a,b)=>String(a.c.mk).localeCompare(String(b.c.mk),undefined,{numeric:true}));
    return {cols:[col('mk','c_mk','',0,NW),col('nm','c_name','',0,S1),col('pl','c_place','',0,S1),col('z','c_lvl','m',2),col('du','c_duty','',0,{s:1,w:1})], rows}; },
  mto(){ const t=WPP.takeoff(ST,R); return {pipes:{cols:[col('sy','sys','',0,S1),col('mt','mat','',0,S1),col('sz','c_sz','',0),col('d','o_bore','mm',2),col('l','c_l','m',1),col('n','c_runs','',0)], rows:t.pipes.map(p=>({c:{sy:p.sys.toUpperCase(),mt:tr('m_'+p.mat),sz:p.sz,d:p.d,l:p.l,n:p.n}})), foot:{c:{sy:tr('total'),l:t.pipes.reduce((a,p)=>a+p.l,0),n:t.pipes.reduce((a,p)=>a+p.n,0)}}},
      items:{cols:[col('nm','c_name','',0,S1),col('mt','mat','',0,S1),col('sz','c_sz','',0),col('n','c_qty','',0)], rows:t.items.map(p=>({c:{nm:kindName(p.kind),mt:p.mat?tr('m_'+p.mat):'',sz:p.sz||'—',n:p.n}}))}}; },
  cases(){ const list=WPP.cases(ST); return {list, cols:[col('nm','c_case','',0,{s:1,w:1}),col('cr','c_crit','',0,S1),col('p','c_p','kPa',1),col('mg','o_marg','kPa',1),col('sh','c_nshort','',0),col('v','r_vel','m/s',2),col('fa','c_nfast','',0),col('st','c_ok','',0,S1)],
      rows:list.map(x=>({c:{nm:tr('cs_'+x.key)+(x.shut?' ('+markOf(x.shut)+')':''), cr:x.crit?tag(x.crit):'—', p:x.vac?tr('vac'):x.p, mg:{v:x.vac?null:x.margin,c:x.margin<0?'bad':'ok'}, sh:{v:x.short,c:x.short?'bad':''}, v:x.vmax, fa:{v:x.fast,c:x.fast?'warn':''}, st:x.crit==null?'—':x.short||x.cut?{v:tr('cs_fail'),c:'bad'}:{v:tr('cs_ok'),c:'ok'}}}))}; }
};
const L2R = t => LANG==='ar' ? '\u2066'+t+'\u2069' : t;
function eqDuty(n){ const r=R.nodes.get(n.id)||{}, D=E.DEF[n.k]||{}, v=(k)=>E.num(n[k],D[k]), fp=R.feed.get(n.id), q=fp&&R.pipes.get(fp.id)?R.pipes.get(fp.id).q:0, j=a=>a.filter(Boolean).join(' · ');
  switch(n.k){
    case 'main': return j([f(r.p,0)+' kPa '+tr('d_res'), f(r.ps,0)+' kPa '+tr('d_stat'), f(r.qout||0,2)+' l/s']);
    case 'tank': { const t=E.tankGeo(n); return j([f(t.gross,1)+' m³', tr('o_store')+' '+f(t.store,1)+' m³', f(t.tl,2)+' × '+f(t.tw,2)+' × '+f(t.th,2)+' m', r.lasts!=null?tr('o_last')+' '+L2R(r.lasts>=120?f(r.lasts/60,1)+' h':f(r.lasts,0)+' min'):'']); }
    case 'pump': return j([tr('o_psetv',{d:r.np||1,s:r.ns||0,c:''}).trim(), f(r.qEach||0,2)+' l/s '+tr('d_each'), f(r.hEach||0,0)+' kPa ('+f((r.hEach||0)/E.gamma(15),1)+' m)', f(r.kwEach||0,2)+' kW '+tr('d_shaft'), L2R('NPSHa '+f(r.npsha,1)+' m / NPSHr '+f(v('npshr'),1)+' m'), tr('d_mode_'+(n.mode||D.mode))]);
    case 'ptank': return j([f(v('vol'),0)+' L', r.pc!=null?tr('pc')+' '+f(r.pc,0)+' kPa':'', r.dd!=null&&!r.vfd?tr('o_dd')+' '+f(r.dd,1)+' L':'']);
    case 'prv': return j([tr('prvset')+' '+f(v('set'),0)+' kPa', f(r.pin,0)+' → '+f(r.p,0)+' kPa', f(q,2)+' l/s', r.reg===false?tr('o_reg')+': '+tr('no'):'']);
    case 'meter': return j([n.msz!=null&&n.msz!==''&&E.METERS[n.msz|0]?E.METERS[n.msz|0][0]:'', L2R('Q3 '+f(E.meterQ3(n)*3.6,1)+' m³/h'), f(q,2)+' l/s', '−'+f(r.fit,1)+' kPa']);
    case 'heat': return j([n.hsub==='hwu'?'':f(v('vol'),0)+' L', f(E.num(n.ht,ST.set.th),0)+' °C', f(q,2)+' l/s', tr('rate')+' '+f(v('rate'),0)+' kPa', '−'+f(r.fit,1)+' kPa']);
    case 'xtank': return j([f(v('cap'),0)+' L', Number.isFinite(r.vreq)?tr('o_vreq')+' '+f(r.vreq,1)+' L':'', r.pc!=null?tr('pc')+' '+f(r.pc,0)+' kPa':'']);
    case 'tmv': return j([f(r.tm??v('tm'),0)+' °C', f(r.qmix||0,2)+' l/s', '−'+f(r.fit,1)+' kPa']);
    case 'circ': return r.Q==null ? '—' : j([f(r.Q,3)+' l/s', tr('o_hreq')+' '+f(r.hreq,2)+' m', tr('o_loss')+' '+f(r.W,0)+' W']);
    case 'relief': return tr('rset')+' '+f(v('set'),0)+' kPa';
    case 'balv': return 'Kv '+f(v('kv'),1)+' · '+(r.fit!=null?'−'+f(r.fit,1)+' kPa':'');
    default: return j([f(q,2)+' l/s', r.fit!=null?'−'+f(r.fit,1)+' kPa':'']); } }

/* ---- charts: plain SVG, axis ticks on round numbers, lines named where they end ---- */
const nice = (a,b,n)=>{ const s=(b-a)/n||1, m=Math.pow(10,Math.floor(Math.log10(s))), st=[1,2,2.5,5,10].map(x=>x*m).find(x=>x>=s-1e-12)||10*m, o=[]; for(let v=Math.ceil(a/st-1e-9)*st; v<=b+st*1e-6; v+=st) o.push(Math.round(v*1e6)/1e6+0); return {t:o, d:Math.max(0,Math.min(3,-Math.floor(Math.log10(st)+1e-9)+(m*2.5===st?1:0)))}; };
function frame(W,H,m,x0,x1,y0,y1,xl,yl){ const X=v=>m.l+(v-x0)/(x1-x0)*(W-m.l-m.r), Y=v=>H-m.b-(v-y0)/(y1-y0)*(H-m.t-m.b), tx=nice(x0,x1,W>500?8:5), ty=nice(y0,y1,5);
  return {X,Y,s:ty.t.map(v=>`<line class="g" x1="${m.l}" x2="${W-m.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="v" x="${m.l-6}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end">${f(v,ty.d)}</text>`).join('')+tx.t.map(v=>`<text class="v" x="${X(v).toFixed(1)}" y="${H-m.b+15}" text-anchor="middle">${f(v,tx.d)}</text>`).join('')+`<line class="ax" x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}"/><text x="${W-m.r}" y="${H-4}" text-anchor="end">${esc(xl)}</text><text x="4" y="12">${esc(yl)}</text>`}; }
const line = pts=>pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('');
function pathChart(w, W=980, H=250){ if(!w||!w.rows.length) return ''; const g=E.gamma(R.set.tc), h=[], z=[]; let x=0; z.push([0,w.rows[0].za]); h.push([0,w.rows[0].za+w.rows[0].start/g]);
  w.rows.forEach(r=>{ const x1=r.cum; h.push([x, r.za+(r.start-r.exit)/g]); h.push([x1, r.zb+r.at/g]); if(Math.abs(r.dev)>1e-6) h.push([x1, r.zb+r.end/g]); z.push([x1,r.zb]); x=x1; });
  const C=a=>a.map(p=>[uv(p[0],'m'),uv(p[1],'m')]), hh=C(h), zz=C(z), need=uv(w.rows[w.rows.length-1].zb+(w.req||0)/g,'m'), all=[...hh,...zz].map(p=>p[1]).concat(need), lo=Math.min(...all), hi=Math.max(...all), pad=(hi-lo)*0.08||1, xe=uv(w.len,'m')||1;
  const F=frame(W,H,{l:48,r:138,t:22,b:36},0,xe,lo-pad,hi+pad,tr('ch_len')+' ('+uu('m')+')',tr('ch_head')+' ('+uu('m')+')'), P=a=>line(a.map(p=>[F.X(p[0]),F.Y(p[1])])); const ye=F.Y(hh[hh.length-1][1]), yn=F.Y(need), yz=F.Y(zz[zz.length-1][1]); let t=[ye,yn,yz]; if(Math.abs(t[0]-t[1])<14){ const m=(t[0]+t[1])/2, up=t[0]<=t[1]; t[0]=m+(up?-7:7); t[1]=m+(up?7:-7); } if(Math.abs(t[2]-Math.max(t[0],t[1]))<14) t[2]=Math.max(t[0],t[1])+14;
  return `<svg class="pch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr('ch_path'))}">${F.s}<path class="c" d="${P(zz)}"/><path class="a" d="${P(hh)}"/><line class="b" x1="${F.X(xe*0.94).toFixed(1)}" x2="${F.X(xe).toFixed(1)}" y1="${yn.toFixed(1)}" y2="${yn.toFixed(1)}"/><text class="ta" x="${W-132}" y="${t[0]+4}">${esc(tr('ch_hgl'))}</text><text class="tb" x="${W-132}" y="${t[1]+4}">${esc(tr('ch_need'))}</text><text class="tc" x="${W-132}" y="${t[2]+4}">${esc(tr('ch_pipe'))}</text></svg>`; }
function pumpChart(id, W=360, H=230){ const c=WPP.pumpCurve(R,id); if(!c) return ''; const qm=Math.max(c.Q0*1.6, c.op?c.op[0]*1.15:0), s=[], k=[]; for(let i=0;i<=40;i++){ const q=qm*i/40; s.push([q,c.sys(q)]); if(c.curve){ const h=c.curve(q); if(h>=0) k.push([q,h]); } }
  const hi=Math.max(c.boost,...s.map(p=>p[1]),...k.map(p=>p[1]))*1.12, lo=Math.min(0,...s.map(p=>p[1])), F=frame(W,H,{l:46,r:12,t:24,b:36},0,uv(qm,'l/s'),uv(lo,'kPa'),uv(hi,'kPa'),tr('c_q')+' ('+uu('l/s')+')',tr('ch_ph')+' ('+uu('kPa')+')'), P=a=>line(a.map(p=>[F.X(uv(p[0],'l/s')),F.Y(uv(p[1],'kPa'))]));
  const dx=F.X(uv(c.Q0,'l/s')), dy=F.Y(uv(c.boost,'kPa')), ny=F.Y(uv(c.need,'kPa'));
  return `<svg class="pch p" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr('ch_pump'))}">${F.s}<path class="b" d="${P(s)}"/>${k.length?`<path class="a" d="${P(k)}"/><text class="ta" x="${F.X(uv(k[4][0],'l/s')).toFixed(1)}" y="${(F.Y(uv(k[4][1],'kPa'))-7).toFixed(1)}">${esc(tr('ch_pc'))}</text>`:''}<text class="tb" x="${(F.X(uv(s[40][0],'l/s'))).toFixed(1)}" y="${(F.Y(uv(s[40][1],'kPa'))+ (s[40][1]-s[30][1] > (hi-lo)*0.06 ? -7 : 18)).toFixed(1)}" text-anchor="end">${esc(tr('ch_sys'))}</text>`
    +`<line x1="${dx.toFixed(1)}" x2="${dx.toFixed(1)}" y1="${dy.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--ok)" stroke-width="2"/><circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="4.5" fill="var(--card)" stroke="var(--blue)" stroke-width="2.4"/><circle cx="${dx.toFixed(1)}" cy="${ny.toFixed(1)}" r="4" fill="light-dark(#b35900,#ffb45e)"/></svg><p class="hint2">${esc(uTxt(tr('ch_pumpn',{q:f(c.Q0,2)+' l/s', h:f(c.boost,0)+' kPa', n:f(c.need,0)+' kPa', m:(c.boost-c.need>=0?'+':'')+f(c.boost-c.need,0)+' kPa', t:markOf(c.target), s:f(c.stat,0)+' kPa'}))+(c.op?' '+uTxt(tr('ch_pumpo',{q:f(c.op[0],2)+' l/s', h:f(c.op[1],0)+' kPa'})):''))}</p>`; }

/* ---- the dock ---- */
let tab='checks', pathId=null, stale=new Set(DTABS), ackK=null, dockT=0;
const LV={bad:0,warn:1,info:2};
function openIssues(){ return R.issues.filter(i=>!accOf(i)); }
function renderTab(k){ const el=$('wd_p_'+k); if(!el||!R) return; stale.delete(k); const top=el.scrollTop; let h='';
  if(k==='checks'){ const list=[...R.issues].sort((a,b)=>(!!accOf(a)-!!accOf(b))||LV[a.lv]-LV[b.lv]), upc=ST.set.code==='upc', seen=new Set();
    h=list.map(i=>{ const key=WPP.accKey(i), a=accOf(i), ref=WPP.refOf(i.code,upc); if(seen.has(key)) return ''; seen.add(key);
      return `<div class="ck ${a?'acc':i.lv}"><span class="sv">${esc(tr(a?'ck_acc':'ck_'+i.lv))}${ref?`<small>${esc(ref)}</small>`:''}</span><div>${i.id?`<b dir="ltr">${esc(markOf(i.id))}</b> `:''}${issueText(i)}${a?`<em>${esc(tr('ck_why'))}: ${esc(a)}</em>`:''}</div><div class="ackb">${i.id?`<button type="button" data-go="${esc(i.id)}">${esc(tr('ck_show'))}</button>`:''}<button type="button" data-ack="${esc(key)}">${esc(tr(a?'ck_re':'ck_accb'))}</button></div>${ackK===key&&!a?`<form class="ackf"><input id="wd_ack" maxlength="200" required aria-label="${esc(tr('ck_ph'))}" placeholder="${esc(tr('ck_ph'))}"><button type="submit">${esc(tr('ck_save'))}</button><button type="button" data-ackx>${esc(tr('pr_cancel'))}</button></form>`:''}</div>`; }).join('')
      || `<p class="nt">${esc(tr(ST.nodes.length?'ck_none':'st_none'))}</p>`; }
  else if(k==='path'){ const o=DATA.out().rows; if(!pathId || !R.nodes.get(pathId) || R.nodes.get(pathId).req==null) pathId=null; const id=pathId||R.crit, d=id&&DATA.path(id);
    h = d ? `<div class="psel1"><label for="wd_po">${esc(tr('pa_to'))}</label><select id="wd_po"><option value="">${esc(tr('pa_crit'))}</option>${o.map(r=>`<option value="${esc(r.id)}"${r.id===pathId?' selected':''}>${esc([r.c.mk,r.c.nm,r.c.pl].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>${pathChart(d.w)}<p class="nt">${esc(uTxt(tr('pa_sum',{a:f(d.w.start,1)+' kPa', b:f(d.w.end,1)+' kPa', r:f(d.w.req,1)+' kPa', m:(d.w.margin>=0?'+':'')+f(d.w.margin,1)+' kPa', dw:f(d.w.dw,1)+' kPa', hw:f(d.w.hw,1)+' kPa'})))}</p>${table('wp_tpath',d.cols,d.rows,{sort:false,foot:d.foot})}` : `<p class="nt">${esc(tr('st_none'))}</p>`; }
  else if(k==='out'){ const d=DATA.out(); h=table('wp_tout',d.cols,d.rows); }
  else if(k==='pipes'){ const d=DATA.pipes(); h=table('wp_tpipe',d.cols,d.rows); }
  else if(k==='equip'){ const d=DATA.equip(); h=table('wp_teq',d.cols,d.rows); const ch=ST.nodes.filter(n=>n.k==='pump').map(n=>[n,pumpChart(n.id)]).filter(x=>x[1]); if(ch.length) h+=`<div class="eqch">${ch.map(([n,s])=>`<figure><figcaption>${esc(markOf(n.id)+' · '+itemName(n))}</figcaption>${s}</figure>`).join('')}</div>`; }
  else if(k==='mto'){ const d=DATA.mto(); h=`<h4>${esc(tr('mt_p'))}</h4>${table('wp_tmp',d.pipes.cols,d.pipes.rows,{foot:d.pipes.foot})}<h4>${esc(tr('mt_i'))}</h4>${table('wp_tmi',d.items.cols,d.items.rows)}<p class="nt" style="margin-top:10px">${esc(tr('mt_n'))}</p>`; }
  else if(k==='cases'){ const d=DATA.cases(); h=`<p class="nt">${esc(tr('cs_n'))}</p>${table('wp_tcs',d.cols,d.rows,{sort:false})}`; }
  el.innerHTML=h; el.scrollTop=top; }
function showTab(k, focus){ if(!DTABS.includes(k)) return; tab=k; DTABS.forEach(x=>{ const t=$('wd_t_'+x), on=x===k; t.setAttribute('aria-selected',String(on)); t.tabIndex=on?0:-1; $('wd_p_'+x).hidden=!on; if(on&&focus) t.focus(); });
  $('wd_tools').hidden = !['out','pipes','equip','mto','path','cases'].includes(k); $('wd_q').hidden = !['out','pipes','equip','mto'].includes(k); renderTab(k); }
{ const D=$('wp_dock');
  D.querySelector('.dtabs').addEventListener('click',e=>{ const b=e.target.closest('[data-dt]'); if(b) showTab(b.dataset.dt); });
  D.querySelector('.dtabs').addEventListener('keydown',e=>{ const i=DTABS.indexOf(tab), rt=document.documentElement.dir==='rtl', m={ArrowRight:rt?-1:1,ArrowLeft:rt?1:-1}[e.key]; if(m){ e.preventDefault(); e.stopPropagation(); showTab(DTABS[(i+m+DTABS.length)%DTABS.length],true); } });
  $('wd_q').addEventListener('input',()=>renderTab(tab)); $('wd_tools').hidden=true;
  $('wd_copy').onclick=async()=>{ const t=[...$('wd_p_'+tab).querySelectorAll('table')].map(x=>[...x.rows].map(r=>[...r.cells].map(c=>c.textContent.trim().replace(/^[=+@]/,"'$&").replace(/\s+/g,' ')).join('\t')).join('\n')).join('\n\n'); try{ await navigator.clipboard.writeText(t); toast(tr('dk_copied')); }catch(e){ toast(tr('dk_nocopy')); } };
  D.addEventListener('change',e=>{ if(e.target.id==='wd_po'){ pathId=e.target.value||null; renderTab('path'); $('wd_po').focus(); } });
  D.addEventListener('submit',e=>{ e.preventDefault(); const v=safeTxt($('wd_ack').value.trim(),200); if(!v||!ackK) return; pushUndo(); ST.acc=ST.acc||{}; ST.acc[ackK]=v; ackK=null; changed({keepProps:true}); });
  D.addEventListener('click',e=>{ const so=e.target.closest('[data-so]'), go=e.target.closest('[data-go]'), ak=e.target.closest('[data-ack]'), row=e.target.closest('tr[data-id]');
    if(so){ const id=so.closest('table').id, k=so.dataset.so; TS[id] = TS[id]&&TS[id].k===k ? {k,d:-TS[id].d} : {k,d:1}; renderTab(tab); const b=$(id).querySelector(`[data-so="${k}"]`); if(b) b.focus(); return; }
    if(go){ goTo(go.dataset.go); return; }
    if(ak){ const k=ak.dataset.ack; if((ST.acc||{})[k]){ pushUndo(); delete ST.acc[k]; changed({keepProps:true}); } else { ackK=k; renderTab('checks'); const i=$('wd_ack'); if(i) i.focus(); } return; }
    if(e.target.closest('[data-ackx]')){ ackK=null; renderTab('checks'); return; }
    if(row) goTo(row.dataset.id); }); }

function renderResults(){
  const outs = ST.nodes.filter(n=>{ const r=R.nodes.get(n.id); return r && r.req!=null; });
  const c = R.crit ? R.nodes.get(R.crit) : null;
  const setV = (id,v,u,cls)=>{ const el=$(id); el.innerHTML = v + (u?`<small>${u}</small>`:''); el.style.color = cls?`var(--${cls})`:''; };
  if(c){ setV('wp_o_p', isVac(c)?esc(tr('vac')):fu(c.p,'kPa',1), isVac(c)?'':uu('kPa'), c.margin<0?'bad':null); setV('wp_o_r', fu(c.req,'kPa',1), uu('kPa')+' · '+esc(tag(R.crit))); }
  else { setV('wp_o_p','—'); setV('wp_o_r','—'); }
  let ms=null; outs.forEach(n=>{ const r=R.nodes.get(n.id); if(ms==null||r.ps>ms) ms=r.ps; });
  setV('wp_o_s', ms==null?'—':fu(ms,'kPa',1), ms==null?'':uu('kPa'), ms!=null&&ms>R.set.pmax?'warn':null);
  let mv=0, over=false; R.pipes.forEach(r=>{ if(r.v>mv) mv=r.v; if(r.q>0&&r.v>r.vmax+1e-9) over=true; });
  setV('wp_o_v', fu(mv,'m/s',2), uu('m/s'), over?'warn':null);
  let q=0, any=false; ST.nodes.forEach(n=>{ const r=R.nodes.get(n.id); if(E.isSrc(n) && r && R.parent.get(n.id)==null && r.qout!=null){ q+=r.qout; any=true; } });
  setV('wp_o_q', any?fu(q,'l/s',2):'—', any?uu('l/s'):'');
  const stt = $('wp_status'), open=openIssues(), low = R.issues.filter(i=>i.code==='low'), nb=open.filter(i=>i.lv==='bad').length, nw=open.filter(i=>i.lv==='warn').length, ni=open.length-nb-nw;
  if(!outs.length || !ST.nodes.some(E.isSrc)){ stt.className='status warn'; stt.textContent = tr('st_none'); }
  else if(low.length){
    let fx = '';
    if(R.fix){ const nm=esc(name(R.fix.blocker||R.fix.rootId)), need=f(R.fix.need,1), head=f(R.fix.head,2); const b = R.fix.blocker ? N(R.fix.blocker) : null;
      fx = b ? (b.k==='prv'?tr('fx_prv',{name:nm,need}) : b.k==='tank'?tr('fx_tank',{name:nm,head}) : tr('fx_pump',{name:nm,need}))
             : (R.fix.root==='main'?tr('fx_main',{need}) : tr('fx_tank',{name:nm,head}));
      fx += ' ' + tr('fx_size');
      let vr=0, vv=0; for(let x=R.crit, g=0; x && g<300; g++){ const fp=R.feed.get(x); if(!fp) break; const rr=R.pipes.get(fp.id); if(rr && rr.vmax>0 && rr.v/rr.vmax>vr){ vr=rr.v/rr.vmax; vv=rr.v; } x=fp.a; }
      if(vr>1.5) fx = tr('fx_sizefirst',{v:f(vv,2)}) + ' ' + fx.replace(' '+tr('fx_size'),''); }
    stt.className='status bad'; stt.innerHTML = `<div>${uTxt(tr('st_low',{n:low.length,name:esc(name(R.crit)),need:f(R.fix?R.fix.need:0,1)}))}<small>${uTxt(fx)}</small></div>`;
  } else if(nb){ stt.className='status bad'; stt.textContent=tr('st_err',{n:nb}); }
  else { stt.className = nw?'status warn':'status ok'; stt.textContent = tr('st_ok') + (nw?' '+tr('st_warn',{n:nw}):''); }
  const b=$('wd_t_checks').querySelector('i'); b.textContent = open.length||''; b.className = nb?'bad':nw?'warn':'';
  $('wp_ptitle').textContent = [ (ST.prj||{}).no, (ST.prj||{}).name ].filter(Boolean).join(' · ') || tr('pj_un');
  DTABS.forEach(k=>stale.add(k));
  if(tab==='cases' && ST.nodes.length>120){ clearTimeout(dockT); dockT=setTimeout(()=>{ if(stale.has(tab)) renderTab(tab); },400); } else renderTab(tab);
}

/* ---------- project: details, files, exports ---------- */
function dialog(id, title, body, foot, wide){ let m=$(id); if(m) m.remove(); m=document.createElement('div'); m.id=id; m.className='wpprint'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby',id+'_h');
  m.innerHTML=`<div class="box${wide?' wide':''}"><h3 id="${id}_h">${esc(title)}</h3>${body}<div class="row">${foot}</div></div>`; $('wp').appendChild(m); const back=document.activeElement;
  const close=()=>{ m.remove(); if(back&&back.focus) back.focus(); }; m.addEventListener('mousedown',e=>{ if(e.target===m) close(); });
  m.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Escape'){ e.preventDefault(); close(); } if(e.key==='Tab'){ const F=[...m.querySelectorAll('button,input,select,textarea')].filter(x=>!x.disabled), a=F[0], z=F[F.length-1]; if(e.shiftKey&&document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey&&document.activeElement===z){ e.preventDefault(); a.focus(); } } });
  return {m, close}; }
const today = ()=>{ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
function projectDlg(then){ let me={}; try{ me=JSON.parse(localStorage.getItem('ps_me')||'{}')||{}; }catch(e){} const p=Object.assign({co:me.co||'',by:me.by||'',date:today(),rev:'0'}, ST.prj||{});
  const F=(k,w,t='text')=>`<label class="${w?'w':''}">${esc(tr('pj_'+k))}${k==='notes'?`<textarea id="pj_${k}" maxlength="2000">${esc(p[k]||'')}</textarea>`:`<input id="pj_${k}" type="${t}" maxlength="90" value="${esc(p[k]||'')}">`}</label>`;
  const {m,close}=dialog('wp_pj', tr('pj_h'), `<div class="pjf">${F('name',1)}${F('no')}${F('client')}${F('loc')}${F('co')}${F('by')}${F('chk')}${F('app')}${F('rev')}${F('date',0,'date')}${F('stat')}${F('notes',1)}</div><p class="hint2">${esc(tr('pj_note'))}</p>`,
    `<button type="button" class="btn pri" id="pj_go">${esc(tr('pj_ok'))}</button><button type="button" class="btn" id="pj_x">${esc(tr('pr_cancel'))}</button>`, true);
  $('pj_name').focus(); $('pj_x').onclick=close;
  $('pj_go').onclick=()=>{ pushUndo(); const o={}; PRJ.forEach(k=>{ const v=$('pj_'+k).value.trim(); if(v) o[k]=v; }); ST.prj=o; ST=clean(ST); try{ localStorage.setItem('ps_me',JSON.stringify({co:o.co||'',by:o.by||''})); }catch(e){} close(); changed({keepProps:true}); if(typeof then==='function') then(); }; }
const fileBase = ()=> ([(ST.prj||{}).no,(ST.prj||{}).name].filter(Boolean).join(' ')||'water supply').replace(/[^\p{L}\p{N} ._-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,80)||'water supply';
function download(name, data, type){ const u=URL.createObjectURL(new Blob([data],{type})), a=document.createElement('a'); a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),20000); }
function saveFile(){ download(fileBase()+'.psim.json', JSON.stringify({app:'PressureSimulator', format:1, saved:new Date().toISOString(), drawing:JSON.parse(snapshot())},null,1), 'application/json'); toast(tr('pj_saved')); }
async function readFile(file){ let d=null; try{ if(file.size<=5e6){ d=JSON.parse(await file.text()); d = d && d.drawing ? d.drawing : d; } }catch(e){ d=null; }
  if(!d || !Array.isArray(d.nodes) || !Array.isArray(d.pipes)){ toast(tr('pj_badfile')); return false; } if(undoS.length && ST.nodes.length && !confirm(tr('pj_conf'))) return false; pushUndo(); load(d,true); toast(tr('pj_opened')); return true; }
const filePick=document.createElement('input'); filePick.type='file'; filePick.accept='.json,application/json'; filePick.hidden=true; host.appendChild(filePick); filePick.onchange=()=>{ const x=filePick.files[0]; filePick.value=''; if(x) readFile(x); };
stage.addEventListener('dragover',e=>{ if([...(e.dataTransfer||{types:[]}).types].includes('Files')) e.preventDefault(); }); stage.addEventListener('drop',e=>{ const x=e.dataTransfer&&e.dataTransfer.files[0]; if(x){ e.preventDefault(); readFile(x); } });
let LAST=null; try{ LAST=JSON.parse(localStorage.getItem('ps_last')||'null'); if(!LAST||typeof LAST.d!=='string') LAST=null; }catch(e){ LAST=null; }
{ const pm=$('wa_pmenu'), pb=$('wa_prj'); const open=on=>{ pm.hidden=!on; pb.setAttribute('aria-expanded',String(on)); if(on){ const it=(a,ic,k,sub)=>`<button type="button" role="menuitem" data-p="${a}"><svg viewBox="0 0 24 24" aria-hidden="true">${I[ic]}</svg><b>${esc(tr(k))}</b>${sub?`<small>${esc(sub)}</small>`:''}</button>`;
      pm.innerHTML=it('det','file','pj_det',tr('pj_dets'))+'<hr>'+it('open','start','pj_open',tr('pj_opens'))+it('save','dup','pj_save','Ctrl+S')+(LAST?it('last','undo','pj_last',new Date(LAST.t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})):'')+'<hr>'+it('rep','rep','rep',tr('rep_s'))+it('xls','box','ex_xls',tr('ex_xlss'))+it('dxf','level','ex_dxf',tr('ex_dxfs')); pm.querySelector('button').focus(); } };
  pb.addEventListener('click',e=>{ e.stopPropagation(); openMenu(false); open(pm.hidden); }); document.addEventListener('click',e=>{ if(!pm.hidden && !pm.contains(e.target)) open(false); });
  pm.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Escape'){ open(false); pb.focus(); } if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); const b=[...pm.querySelectorAll('button')], i=b.indexOf(document.activeElement); b[(i+(e.key==='ArrowDown'?1:-1)+b.length)%b.length].focus(); } });
  pm.addEventListener('click',e=>{ const b=e.target.closest('[data-p]'); if(!b) return; open(false); const a=b.dataset.p;
    if(a==='det') projectDlg(); else if(a==='open') filePick.click(); else if(a==='save') saveFile(); else if(a==='rep') openReport(); else if(a==='xls') saveXlsx(); else if(a==='dxf') saveDxf();
    else if(a==='last'){ let d=null; try{ d=JSON.parse(LAST.d); }catch(x){} if(d){ pushUndo(); load(d,true); } } }); }
$('wp_ptitle').onclick=()=>projectDlg(); $('wp_ptitle').title=tr('pj_det'); $('wa_rep').onclick=()=>openReport();

/* ---- Excel: the calculation path keeps live formulas, so a checker can follow and change it ---- */
const needDraw = ()=>{ if(ST.nodes.length && R) return true; toast(tr('st_none')); return false; };
function basisRows(){ const s=ST.set, aut=R.curve==='valve'?tr('s_valve'):tr('s_tank'); return [[tr('s_code'), s.code==='upc'?'UPC 2021':'IPC 2021'],[tr('s_occ'),tr(s.occ==='pub'?'s_pub':'s_priv')],[tr('s_curve'),aut],[tr('s_div'),'× '+f(s.div,2)],[tr('s_method'),tr(s.method==='hw'?'s_hw':'s_dw')],[tr('s_age'),tr(s.age==='aged'?'age_aged':'age_new')],[tr('s_bend'),tr(s.bend==='off'?'bend_off':'bend_on')],
   [tr('s_vc'),uTxt(f(s.vc,1)+' m/s')],[tr('s_vh'),uTxt(f(s.vh,1)+' m/s')],[uTxt(tr('s_vhh')),uTxt(f(s.vhh,1)+' m/s')],[tr('s_rmax'),s.rmax>0?uTxt(f(s.rmax,0)+' Pa/m'):tr('off')],[tr('s_pmax'),uTxt(f(s.pmax,0)+' kPa')],[tr('s_tc'),uTxt(f(s.tc,0)+' °C')],[tr('s_th'),uTxt(f(s.th,0)+' °C')]]; }
function compRows(){ const c=WPP.compliance(ST,R,ST.acc); return c.map(w=>({w, nm:tr(w.key), ref:w.ref, st:tr('co_'+w.st)+(w.open.length?' ('+w.open.length+')':'')+(w.acc?' · '+tr('ck_acc')+' '+w.acc:'')})); }
const plain = h => { const d=document.createElement('div'); d.innerHTML=h; return d.textContent; };
function xlsxBytes(){ const X=WPP.XS, S=[], sty=(c,d)=>c==='bad'?X.bad:c==='warn'?X.warn:c==='ok'?X.ok:[X.n0,X.n1,X.n2,X.n3][Math.min(3,d||0)], P0=ST.prj||{};
  const sh=(name,cols,rows,w,foot,note)=>{ const R0=[[{v:name,s:X.title}],[note?{v:note,s:0}:null],[],cols.map(c=>({v:c.t+(c.u?' ('+uu(c.u)+')':''),s:X.head}))]; const line=(r,b)=>cols.map(c=>{ const x=r.c[c.k], v=x&&typeof x==='object'?x.v:x, cl=x&&typeof x==='object'?x.c:''; if(v==null||v==='') return b?{v:'',s:X.bold}:null; const d=c.u?ud(c.u,c.d):c.d; return typeof v==='number' ? {v:c.u?uv(v,c.u):v, s:(cl&&typeof v!=='number')?sty(cl):b?(d>1?X.b2:X.b1):sty('',d)} : {v, s:cl?sty(cl):b?X.bold:0}; });
    rows.forEach(r=>R0.push(line(r))); const last=R0.length; if(foot) R0.push(line(foot,true)); S.push({name,rows:R0,w,head:4,last}); return R0; };
  const c=R.crit&&R.nodes.get(R.crit); S.push({name:tr('xl_sum'), w:[34,46,16], rows:[[{v:P0.name||tr('rep'),s:X.title}],[],...PRJ.filter(k=>k!=='name'&&P0[k]).map(k=>[{v:tr('pj_'+k),s:X.bold},{v:P0[k],s:X.wrap}]),[],[{v:tr('rp_res'),s:X.head},{v:'',s:X.head}],
      ...(c?[[tr('r_crit'),{v:uv(c.p,'kPa'),s:X.n1},uu('kPa')],[tr('r_req'),{v:uv(c.req,'kPa'),s:X.n1},uu('kPa')+' · '+tag(R.crit)],[tr('o_marg'),{v:uv(c.margin,'kPa'),s:c.margin<0?X.bad:X.n1},uu('kPa')]]:[]),[],
      [{v:tr('basis'),s:X.head},{v:'',s:X.head}],...basisRows(),[],[{v:tr('rp_comp'),s:X.head},{v:tr('co_ref'),s:X.head},{v:tr('c_ok'),s:X.head}],...compRows().map(r=>[{v:r.nm,s:X.wrap},r.ref,{v:r.st,s:r.w.st==='bad'?X.bad:r.w.st==='warn'?X.warn:r.w.st==='ok'?X.ok:0}]),[],[{v:tr('rp_by'),s:0}]]});
  if(R.crit){ const d=DATA.path(R.crit), rows=sh(tr('dt_path'),d.cols,d.rows,[9,18,10,10,10,10,12,12,12,14,14,12],d.foot,uTxt(tr('pa_xl',{m:tag(R.crit), r:f(d.w.req,1)+' kPa'}))); const n=d.rows.length;   // G start, H lift, I friction, J fittings, K item, L end
    for(let i=0;i<n;i++){ const r=5+i, o=rows[4+i]; if(i) o[6]={v:uv(d.w.rows[i].start,'kPa'),f:'L'+(r-1),s:X.n2}; o[11]={v:uv(d.w.rows[i].end,'kPa'),f:`G${r}+SUM(H${r}:K${r})`,s:X.n2}; }
    if(n){ const t=rows[4+n], sum=(k,v)=>({v,f:`SUM(${k}5:${k}${4+n})`,s:X.b2}); t[3]=sum('D',uv(d.w.len,'m')); t[7]=sum('H',uv(d.w.lift,'kPa')); t[8]=sum('I',uv(-d.w.dp,'kPa')); t[9]=sum('J',uv(-d.w.exit,'kPa')); t[10]=sum('K',uv(d.w.dev,'kPa')); t[11]={v:uv(d.w.end,'kPa'),f:`G5+SUM(H${5+n}:K${5+n})`,s:X.b2}; } }
  let d=DATA.out(); sh(tr('dt_out'),d.cols,d.rows,[10,20,20,10,8,10,10,12,12,12,12,12]); d=DATA.pipes(); sh(tr('dt_pipes'),d.cols,d.rows,[9,18,9,18,10,10,10,10,10,11,9,14,11]);
  d=DATA.equip(); sh(tr('dt_equip'),d.cols,d.rows,[9,30,20,10,90]);
  d=DATA.mto(); { const r=sh(tr('dt_mto')+' 1 '+tr('mt_p'),d.pipes.cols,d.pipes.rows,[10,20,12,12,14,10],d.pipes.foot), n=d.pipes.rows.length; if(n){ r[4+n][4]={v:uv(d.pipes.foot.c.l,'m'),f:`SUM(E5:E${4+n})`,s:X.b1}; r[4+n][5]={v:d.pipes.foot.c.n,f:`SUM(F5:F${4+n})`,s:X.b1}; } } sh((tr('dt_mto')+' 2 '+tr('mt_i')).slice(0,31),d.items.cols,d.items.rows,[32,18,26,10],null,tr('mt_n'));
  d=DATA.cases(); sh(tr('dt_cases'),d.cols,d.rows,[52,18,12,12,14,14,14,18]);
  const upc=ST.set.code==='upc'; S.push({name:tr('dt_checks'), w:[14,16,12,90,50], head:4, rows:[[{v:tr('dt_checks'),s:X.title}],[],[],[tr('ck_lv'),tr('co_ref'),tr('c_mk'),tr('ck_t'),tr('ck_why')].map(v=>({v,s:X.head})),...[...R.issues].sort((a,b)=>LV[a.lv]-LV[b.lv]).map(i=>{ const a=accOf(i); return [{v:tr(a?'ck_acc':'ck_'+i.lv),s:a?0:i.lv==='bad'?X.bad:i.lv==='warn'?X.warn:0},WPP.refOf(i.code,upc),markOf(i.id),{v:plain(issueText(i)),s:X.wrap},{v:a||'',s:X.wrap}]; })]});
  return WPP.xlsx(S, LANG==='ar'); }
function saveXlsx(){ if(!needDraw()) return; download(fileBase()+'.xlsx', xlsxBytes(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast(tr('ex_done')); }

/* ---- the drawing by itself: at any size, without selection marks ---- */
function withView(W,H,fn){ const v={...view}, s=sel, m=mode, sh={...show}, pf=printFreeze, ru=rubber; sel=new Set(); mode='sel'; rubber=null; printFreeze={W,H}; try{ return fn(); } finally { view=v; sel=s; mode=m; show=sh; printFreeze=pf; rubber=ru; draw(); } }
const drawingSvg = (W,H)=> withView(W,H,()=>{ show={p:true,s:false,lab:true,col:false,mk:true}; fitView(true); return svg.outerHTML.replace(/ id="w_svg"/,'').replace(/ tabindex="0"/,'').replace(/<title>[^<]*<\/title>/g,''); });

/* ---- CAD: DXF in millimetres, one layer per pipe system; symbols are traced from the drawing, so they look the same ---- */
function dxfText(){ const xs=ST.nodes.map(n=>n.x), zs=[...ST.nodes.map(n=>n.z),...ST.levels.map(l=>l.z)], x0=Math.min(...xs)-4, x1=Math.max(...xs)+6, z0=Math.min(...zs)-4, z1=Math.max(...zs)+6, k=60, out=[];
  return withView(Math.round((x1-x0)*k),Math.round((z1-z0)*k),()=>{ view={k,px:-x0*k,py:z1*k}; show={p:false,s:false,lab:false,col:false,mk:false}; draw();
    const mm=p=>[wx(p[0])*1000, wz(p[1])*1000], H=170, root=svg.getScreenCTM().inverse();
    ST.levels.forEach(l=>{ out.push({t:'pl',l:'LEVELS',p:[[x0*1000,l.z*1000],[x1*1000,l.z*1000]]}); out.push({t:'tx',l:'LEVELS',x:x0*1000,y:l.z*1000+60,h:H,s:`${l.z>=0?'+':''}${fu(l.z,'m',2)} ${uu('m')}  ${l.lab||''}`}); });
    (ST.zones||[]).forEach(z=>{ out.push({t:'pl',l:'ZONES',c:1,p:[[z.x0,z.z0],[z.x1,z.z0],[z.x1,z.z1],[z.x0,z.z1]].map(q=>[q[0]*1000,q[1]*1000])}); out.push({t:'tx',l:'ZONES',x:z.x0*1000+80,y:z.z1*1000+60,h:H,s:z.lab||'ZONE'}); });
    ST.pipes.forEach(p=>{ if(!N(p.a)||!N(p.b)) return; const r=R.pipes.get(p.id)||{}, L='PIPE-'+String(r.sys||'cw').toUpperCase(), pts=route(p), m=midOf(pts), c=mm([m.x,m.y]); out.push({t:'pl',l:L,p:pts.map(mm)}); if(r.l>0.8 || !r.l) out.push({t:'tx',l:'PIPE-TEXT',x:c[0]+(Math.abs(m.dy)>Math.abs(m.dx)?90:0),y:c[1]+(Math.abs(m.dy)>Math.abs(m.dx)?0:70),h:110,a:Math.abs(m.dy)>Math.abs(m.dx)?'l':'c',s:`${markOf(p.id)} ${String(r.sys||'cw').toUpperCase()} ${E.sizeName(p)}`}); });
    svg.querySelectorAll('g.nd').forEach(g=>{ const n=N(g.dataset.n); g.querySelectorAll('path,line,polyline,circle,rect,text').forEach(el=>{ if(el.closest('.port')||/ring|crit/.test(el.getAttribute('class')||'')||el.getAttribute('fill')==='transparent') return; const M=root.multiply(el.getScreenCTM()), T=(x,y)=>mm([M.a*x+M.c*y+M.e, M.b*x+M.d*y+M.f]), L=n.k==='fix'||n.k==='hose'?'FIXTURES':'EQUIPMENT', a=q=>+(el.getAttribute(q)||0);
        if(el.tagName==='text'){ if(g.contains(el) && !(el.getAttribute('class')||'').match(/nlab|pv\b|psv/)){ const c=T(a('x'),a('y')); out.push({t:'tx',l:L,x:c[0],y:c[1],h:(parseFloat(el.getAttribute('font-size'))||11)*0.7/k*1000,a:'c',s:el.textContent}); } return; }
        if(el.tagName==='circle'){ const c=T(a('cx'),a('cy')); out.push({t:'ci',l:L,x:c[0],y:c[1],r:a('r')/k*1000}); return; }
        if(el.tagName==='line'){ out.push({t:'pl',l:L,p:[T(a('x1'),a('y1')),T(a('x2'),a('y2'))]}); return; }
        if(el.tagName==='rect'){ const x=a('x'),y=a('y'),w=a('width'),h=a('height'); out.push({t:'pl',l:L,c:1,p:[T(x,y),T(x+w,y),T(x+w,y+h),T(x,y+h)]}); return; }
        const parts = el.tagName==='path' ? (el.getAttribute('d')||'').split(/(?=M)/) : ['M'+(el.getAttribute('points')||'')];
        for(const d of parts){ if(!d.trim()) continue; const t=document.createElementNS('http://www.w3.org/2000/svg','path'); t.setAttribute('d',d); const len=t.getTotalLength(); if(!(len>0)) continue; const ns=Math.max(1,Math.ceil(len/0.75)), P=[]; for(let i=0;i<=ns;i++){ const q=t.getPointAtLength(len*i/ns); P.push([q.x,q.y]); }
          const S=[P[0]]; for(let i=1;i<P.length-1;i++){ const u=S[S.length-1], v=P[i], w=P[i+1], cr=Math.abs((v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0])); if(cr>0.02*Math.hypot(w[0]-u[0],w[1]-u[1])) S.push(v); } S.push(P[P.length-1]); out.push({t:'pl',l:L,p:S.map(q=>T(q[0],q[1]))}); } });
      if(n.k!=='jn'){ const tank=n.k==='tank', small=['tee','el90','el45','red'].includes(n.k); if(!small) out.push({t:'tx',l:'TEXT',x:n.x*1000,y:n.z*1000-(tank?330:460),h:120,a:'c',s:markOf(n.id)+(isDefLab(n)||n.lab===defName(n)?'':' '+n.lab)}); } });
    return WPP.dxf(out, [['0',7],['LEVELS',8],['ZONES',9],['PIPE-CW',5],['PIPE-HW',1],['PIPE-WW',6],['PIPE-HWR',30],['PIPE-PW',4],['PIPE-NPCW',3],['PIPE-TEXT',8],['EQUIPMENT',7],['FIXTURES',7],['TEXT',7]]); }); }
function saveDxf(){ if(!needDraw()) return; download(fileBase()+'.dxf', dxfText(), 'application/dxf'); toast(tr('ex_done')); }

/* ---------- calculation report: a document to check, sign and file ---------- */
const repcss = `
#wp_report{position:fixed;inset:0;z-index:70;background:#5b6675;overflow:auto;color-scheme:light;--hotc:#c62828;--warmc:#8e24aa;--npc:#2e7d32;--cold:#0a62c9;--sel:#e07800;--ink:#14202e}
#wp_report .bar{position:sticky;top:0;z-index:2;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:10px 16px;background:#08101e;color:#e8f0fb;font:500 14px "IBM Plex Sans",sans-serif}
#wp_report .bar button{all:unset;cursor:pointer;font:600 14px "IBM Plex Sans",sans-serif;padding:8px 14px;border-radius:9px;border:1px solid #ffffff44}
#wp_report .bar button.pri{background:#0a62c9;border-color:#0a62c9}#wp_report .bar button:hover{border-color:#fff}#wp_report .bar button:focus-visible,#wp_report .bar :is(input,select):focus-visible{outline:2px solid #7fe6dc;outline-offset:2px}
#wp_report .bar label{display:inline-flex;gap:6px;align-items:center;min-height:28px}#wp_report .bar input{width:18px;height:18px;margin:0}#wp_report .bar select{font:600 14px "IBM Plex Sans",sans-serif;padding:6px 8px;border-radius:8px;background:#14233d;color:#fff;border:1px solid #ffffff44}
#wp_report .bar .sp{flex:1}
.rp{box-sizing:border-box;width:min(1040px,calc(100% - 24px));margin:18px auto 40px;background:#fff;color:#14202e;padding:clamp(18px,4vw,46px);font:400 13.5px/1.5 "IBM Plex Sans",system-ui,sans-serif;box-shadow:0 20px 60px #0007}
.rp h1{font-size:26px;margin:0 0 2px;line-height:1.2}.rp h2{font-size:17px;margin:26px 0 8px;padding-bottom:4px;border-bottom:2px solid #0a62c9;break-after:avoid}.rp h3{font-size:14px;margin:14px 0 6px;break-after:avoid}
.rp p{margin:0 0 8px;max-width:95ch}.rp .mu{color:#4d5c6e}
.rp .tw{overflow-x:auto}
.rp table{border-collapse:collapse;width:100%;font-size:12px}
.rp th{background:#e9eff7;text-align:end;font-weight:600;padding:5px 7px;border:1px solid #c7d1de;vertical-align:bottom}.rp td{padding:4px 7px;border:1px solid #d6dde7;text-align:end;font-variant-numeric:tabular-nums}
.rp :is(th,td).s{text-align:start}.rp td.mono{white-space:nowrap;font-family:inherit}.rp td.nb{white-space:nowrap}.rp td.nw{white-space:nowrap;direction:ltr;unicode-bidi:isolate}[dir=rtl] .rp td.nw{text-align:right}.rp tr{break-inside:avoid}.rp thead{display:table-header-group}
.rp td.ok{color:#08673a;font-weight:600}.rp td.warn{color:#8a5200;font-weight:600}.rp td.bad{color:#b51027;font-weight:600}.rp tr.tot td{font-weight:700;background:#f4f7fb}
.rp .tb{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #9fb0c4;margin:14px 0 4px}.rp .tb div{padding:6px 10px;border:1px solid #d6dde7;margin:-0.5px;min-width:0;overflow-wrap:anywhere}.rp .tb small{display:block;color:#4d5c6e;font-size:11px}
.rp .kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}.rp .kv div{display:flex;justify-content:space-between;gap:14px;border-bottom:1px solid #e1e7ef;padding:3px 0}.rp .kv b{font-weight:600;text-align:end}
.rp .big{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:8px 0}.rp .big div{border:1px solid #c7d1de;border-radius:8px;padding:8px 10px}.rp .big small{display:block;color:#4d5c6e;font-size:11.5px}.rp .big b{font-size:18px}
.rp .vd{border:1px solid;border-radius:8px;padding:8px 12px;font-weight:600;margin:10px 0}.rp .vd.ok{color:#08673a;background:#eefaf3}.rp .vd.warn{color:#8a5200;background:#fff7e8}.rp .vd.bad{color:#b51027;background:#fdeff1}
.rp .dw{border:1px solid #9fb0c4;direction:ltr}.rp .dw svg{display:block;width:100%;height:auto}.rp .dw .pflow{display:none}
.rp .sg{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:12px;break-inside:avoid}.rp .sg div{border-top:1px solid #14202e;padding-top:4px;margin-top:44px}
.rp figure{margin:0;break-inside:avoid}.rp .pcs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.rp .pch text{fill:#4d5c6e}.rp .pch text.ta{fill:#0a62c9}.rp .pch text.tb{fill:#8f4700}
@media(max-width:700px){.rp .tb,.rp .big,.rp .kv,.rp .pcs,.rp .sg{grid-template-columns:1fr}}
@media print{html.pr-rep body>*:not(#wp_report){display:none!important}html.pr-rep,html.pr-rep body{background:#fff!important;overflow:visible!important;max-width:none!important}html.pr-rep #wp_report{position:static;overflow:visible;background:#fff}html.pr-rep #wp_report .bar{display:none}html.pr-rep .rp{width:auto;margin:0;padding:0;box-shadow:none;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:9.5pt}html.pr-rep .rp table{font-size:7.6pt}html.pr-rep .rp :is(th,td){padding:2.5px 4px}html.pr-rep .rp .tw{overflow:visible}html.pr-rep .rp .pg{break-before:page;break-after:page}html.pr-rep .rp .pg.wide{page:wide;width:calc(var(--pw) * 1mm)}html.pr-rep .rp .pg h2{margin-top:0}}
`;
const REPS=['draw','path','sched','mto','cases']; let repOpt={paper:'a4', off:[]}; try{ Object.assign(repOpt, JSON.parse(localStorage.getItem('ps_rep')||'{}')); if(!Array.isArray(repOpt.off)) repOpt.off=[]; if(!['a4','letter','a3'].includes(repOpt.paper)) repOpt.paper='a4'; }catch(e){}
const rtab=(d)=>`<div class="tw" tabindex="0" role="group" aria-label="${esc(tr('rp_tbl'))}">${table('',d.cols,d.rows,{sort:false,foot:d.foot}).replace(' id=""','').replace(' class="ref"','').replace(/ data-id="[^"]*"/g,'')}</div>`;
function reportHtml(){ const p=ST.prj||{}, on=k=>!repOpt.off.includes(k), c=R.crit&&R.nodes.get(R.crit), open=openIssues(), nb=open.filter(i=>i.lv==='bad').length, nw=open.filter(i=>i.lv==='warn').length, upc=ST.set.code==='upc'; let n=0; const H=t=>`<h2>${++n}. ${esc(t)}</h2>`, comp=compRows();
  const tb=k=>`<div><small>${esc(tr('pj_'+k))}</small>${esc(p[k]||'—')}</div>`; let mv=0, ms=0, q=0; R.pipes.forEach(r=>mv=Math.max(mv,r.v)); ST.nodes.forEach(x=>{ const r=R.nodes.get(x.id); if(r&&r.req!=null) ms=Math.max(ms,r.ps); if(E.isSrc(x)&&r&&R.parent.get(x.id)==null) q+=r.qout||0; });
  const low=R.issues.filter(i=>i.code==='low').length, V=(a,b)=>`<div><small>${esc(a)}</small><b dir="ltr">${b}</b></div>`;
  let h=`<h1>${esc(tr('rp_h'))}</h1><p class="mu">${esc(p.name||tr('pj_un'))}</p><div class="tb">${['no','client','loc','co','rev','date','by','chk','app'].map(tb).join('')}</div>${p.stat?`<p class="mu">${esc(tr('pj_stat').replace(/ \(.*\)$/,''))}: ${esc(p.stat)}</p>`:''}`;
  h+=H(tr('rp_res'))+(c?`<div class="vd ${low||nb?'bad':nw?'warn':'ok'}">${esc(low?tr('rp_vbad',{n:low}):nb?tr('st_err',{n:nb}):nw?tr('st_ok')+' '+tr('st_warn',{n:nw}):tr('rp_vok'))}</div><div class="big">${V(tr('r_crit')+' '+markOf(R.crit), isVac(c)?esc(tr('vac')):fu(c.p,'kPa',1)+' '+uu('kPa'))}${V(tr('o_marg'),(c.margin>=0?'+':'')+fu(c.margin,'kPa',1)+' '+uu('kPa'))}${V(tr('r_stat'),fu(ms,'kPa',1)+' '+uu('kPa'))}${V(tr('r_vel'),fu(mv,'m/s',2)+' '+uu('m/s'))}</div><p>${esc(uTxt(tr('rp_sum',{o:DATA.out().rows.length, p:ST.pipes.length, q:f(q,2)+' l/s'})))}</p>`:`<p>${esc(tr('st_none'))}</p>`);
  h+=H(tr('basis'))+`<div class="kv">${basisRows().map(([a,b])=>`<div><span>${esc(a)}</span><b><bdi>${esc(b)}</bdi></b></div>`).join('')}</div>${p.notes?`<h3>${esc(tr('pj_notes'))}</h3><p style="white-space:pre-line">${esc(p.notes)}</p>`:''}`;
  h+=H(tr('rp_comp'))+`<p class="mu">${esc(tr('rp_compn'))}</p><div class="tw" tabindex="0" role="group" aria-label="${esc(tr('rp_tbl'))}"><table><thead><tr><th class="s">${esc(tr('co_req'))}</th><th class="s">${esc(tr('co_ref'))}</th><th class="s">${esc(tr('c_ok'))}</th></tr></thead><tbody>${comp.map(r=>`<tr><td class="s">${esc(r.nm)}</td><td class="s" dir="ltr">${esc(r.ref||'—')}</td><td class="s ${r.w.st==='bad'?'bad':r.w.st==='warn'?'warn':r.w.st==='ok'?'ok':''}">${esc(r.st)}</td></tr>`).join('')}</tbody></table></div>`;
  if(R.issues.length) h+=`<h3>${esc(tr('rp_find'))}</h3><div class="tw" tabindex="0" role="group" aria-label="${esc(tr('rp_tbl'))}"><table><thead><tr><th class="s">${esc(tr('ck_lv'))}</th><th class="s">${esc(tr('co_ref'))}</th><th class="s">${esc(tr('c_mk'))}</th><th class="s">${esc(tr('ck_t'))}</th></tr></thead><tbody>${[...R.issues].sort((a,b)=>(!!accOf(a)-!!accOf(b))||LV[a.lv]-LV[b.lv]).map(i=>{ const a=accOf(i); return `<tr><td class="s ${a?'':i.lv==='info'?'':i.lv}">${esc(tr(a?'ck_acc':'ck_'+i.lv))}</td><td class="s" dir="ltr">${esc(WPP.refOf(i.code,upc))}</td><td class="s" dir="ltr">${esc(markOf(i.id))}</td><td class="s">${issueText(i)}${a?`<br><span class="mu">${esc(tr('ck_why'))}: ${esc(a)}</span>`:''}</td></tr>`; }).join('')}</tbody></table></div>`;
  if(on('draw')){ const xs=ST.nodes.map(n=>n.x), zs=[...ST.nodes.map(n=>n.z),...ST.levels.map(l=>l.z)], wide=(Math.max(...xs)-Math.min(...xs)+3) > (Math.max(...zs)-Math.min(...zs)+3)*1.05, [pa,pb]=PAPER[repOpt.paper], pw=(wide?pb:pa)-24, ph=(wide?pa:pb)-58, k=repOpt.paper==='a3'?4.1:4.4, W=Math.round(pw*k), Hh=Math.round(ph*k); h+=`<div class="pg${wide?' wide':''}">${H(tr('rp_draw'))}<div class="dw">${drawingSvg(W,Hh)}</div><p class="mu">${esc(tr('rp_drawn'))}</p></div>`; }
  if(on('path')&&R.crit){ const d=DATA.path(R.crit), w=d.w; h+=H(tr('rp_path',{m:tag(R.crit)}))+`<p>${esc(uTxt(tr('pa_sum',{a:f(w.start,1)+' kPa', b:f(w.end,1)+' kPa', r:f(w.req,1)+' kPa', m:(w.margin>=0?'+':'')+f(w.margin,1)+' kPa', dw:f(w.dw,1)+' kPa', hw:f(w.hw,1)+' kPa'})))}</p>${pathChart(w)}${rtab(d)}<p class="mu">${esc(tr('pa_eq'))}</p>`; }
  if(on('sched')){ h+=H(tr('rp_out'))+rtab(DATA.out())+H(tr('rp_pipes'))+rtab(DATA.pipes())+H(tr('rp_equip'))+rtab(DATA.equip()); const ch=ST.nodes.filter(x=>x.k==='pump').map(x=>[x,pumpChart(x.id)]).filter(x=>x[1]); if(ch.length) h+=`<h3>${esc(tr('ch_pump'))}</h3><div class="pcs">${ch.map(([x,s])=>`<figure><figcaption>${esc(markOf(x.id)+' · '+itemName(x))}</figcaption>${s}</figure>`).join('')}</div>`; }
  if(on('mto')){ const d=DATA.mto(); h+=H(tr('dt_mto'))+`<h3>${esc(tr('mt_p'))}</h3>${rtab(d.pipes)}<h3>${esc(tr('mt_i'))}</h3>${rtab(d.items)}<p class="mu">${esc(tr('mt_n'))}</p>`; }
  if(on('cases')) h+=H(tr('dt_cases'))+`<p>${esc(tr('cs_n'))}</p>`+rtab(DATA.cases());
  h+=H(tr('rp_meth'))+`<p>${esc(tr('rp_metht'))}</p><p>${esc(tr('rp_lim')+(R.rings&&R.rings.some(g=>g.loops)?' '+uTxt(tr('rp_ring',{n:R.rings.reduce((a,g)=>a+g.loops,0), e:f(Math.max(...R.rings.map(g=>g.err)),3)+' kPa'})):''))}</p><div class="sg">${['by','chk','app'].map(k=>`<div>${esc(tr('pj_'+k))}<br><b>${esc(p[k]||' ')}</b><br><span class="mu">${esc(tr('rp_sig'))}</span></div>`).join('')}</div><p class="mu" style="margin-top:18px">${esc(tr('rp_by'))}</p>`;
  return h; }
function openReport(){ if(!needDraw()) return; if(!$('wp_repcss')){ const s=document.createElement('style'); s.id='wp_repcss'; s.textContent=repcss; document.head.appendChild(s); }
  let m=$('wp_report'); if(m) m.remove(); m=document.createElement('div'); m.id='wp_report'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label',tr('rep'));
  m.innerHTML=`<div class="bar"><button type="button" class="pri" id="rp_print">${esc(tr('rp_print'))}</button><button type="button" id="rp_xls">${esc(tr('ex_xls'))}</button><button type="button" id="rp_det">${esc(tr('pj_det'))}</button><label>${esc(tr('pr_paper'))} <select id="rp_paper"><option value="a4">A4</option><option value="a3">A3</option><option value="letter">Letter</option></select></label>${REPS.map(k=>`<label><input type="checkbox" data-r="${k}"${repOpt.off.includes(k)?'':' checked'}> ${esc(tr('rs_'+k))}</label>`).join('')}<span class="sp"></span><button type="button" id="rp_x">${esc(tr('rp_close'))}</button></div><article class="rp" id="rp_doc"></article>`;
  document.body.appendChild(m); document.documentElement.classList.add('wpfull-on'); const back=document.activeElement, paint=()=>{ $('rp_doc').innerHTML=reportHtml(); }, keep=()=>{ try{ localStorage.setItem('ps_rep',JSON.stringify(repOpt)); }catch(e){} };
  $('rp_paper').value=repOpt.paper; paint(); $('rp_print').focus();
  const close=()=>{ m.remove(); if(!$('wp').classList.contains('wpfull')) document.documentElement.classList.remove('wpfull-on'); redraw(); if(back&&back.focus) back.focus(); };
  $('rp_x').onclick=close; $('rp_xls').onclick=saveXlsx; $('rp_paper').onchange=e=>{ repOpt.paper=e.target.value; keep(); paint(); };
  $('rp_det').onclick=()=>{ close(); projectDlg(openReport); };
  m.addEventListener('change',e=>{ const k=e.target.dataset&&e.target.dataset.r; if(!k) return; repOpt.off = e.target.checked ? repOpt.off.filter(x=>x!==k) : [...repOpt.off,k]; keep(); paint(); });
  m.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Escape'){ e.preventDefault(); close(); } if(e.key==='Tab'){ const F=[...m.querySelectorAll('.bar button,.bar input,.bar select')], a=F[0], z=F[F.length-1]; if(e.shiftKey&&document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey&&document.activeElement===z){ e.preventDefault(); a.focus(); } } });
  $('rp_print').onclick=()=>{ const [a,b]=PAPER[repOpt.paper]; let st=$('wp_page'); if(!st){ st=document.createElement('style'); st.id='wp_page'; document.head.appendChild(st); }
    const ft=[(ST.prj||{}).no,(ST.prj||{}).name,(ST.prj||{}).rev!=null?tr('pj_rev')+' '+(ST.prj||{}).rev:''].filter(Boolean).join(' · ').replace(/[\\"<>\n]/g,' '), mb=`@bottom-left{content:"${ft}";font:8pt sans-serif;color:#4d5c6e}@bottom-right{content:counter(page) " / " counter(pages);font:8pt sans-serif;color:#4d5c6e}`;
    st.textContent=`@page{size:${a}mm ${b}mm;margin:13mm 12mm 14mm;${mb}}@page wide{size:${b}mm ${a}mm;margin:12mm 12mm 13mm;${mb}}:root{--pw:${b-24}}`; document.documentElement.classList.add('pr-rep'); setTimeout(()=>window.print(),60); }; }

function focusOn(id){ const n=N(id), p=P(id); let x,z; if(n){ x=n.x; z=n.z; } else if(p){ const a=N(p.a), b=N(p.b); x=(a.x+b.x)/2; z=(a.z+b.z)/2; } else return;
  const W=stage.clientWidth, H=stage.clientHeight; const X=sx(x), Y=sy(z); if(X<70||X>W-20||Y<20||Y>H-20){ view.px += W/2 - X; view.py += H/2 - Y; }
  stage.scrollIntoView({block:'nearest', behavior: reduce?'auto':'smooth'}); }

/* ---------- properties panel ---------- */
const UIN = {};   // unit of each number field on screen
const NOCONV = new Set(['wq_kv','ws_div','wq_n','wf_n']);
const toU = (id,v)=> (v==null||v===''||!UIN[id]||!US()||!Number.isFinite(+v)) ? v : Math.round((+v*UIN[id][1]+UIN[id][2])*1000)/1000;
const fromU = (id,v)=> (v===''||v==null||!UIN[id]||!US()||!Number.isFinite(+v)) ? v : (+v-UIN[id][2])/UIN[id][1];
const fld = (id,label,val,unit,o={})=>{ UIN[id] = UN[unit] && !NOCONV.has(id) ? UN[unit] : null; const us = US() && UIN[id];
  return fld0(id, uTxt(label), toU(id,val), us ? UIN[id][0] : unit, us ? Object.assign({}, o, {step:'any', note:uTxt(o.note||''), ph: o.ph!==''&&o.ph!=null&&Number.isFinite(+String(o.ph).replace(/,/g,'')) ? String(toU(id,+String(o.ph).replace(/,/g,''))) : uTxt(o.ph||'')}) : o); };
const fld0 = (id,label,val,unit,{note='',step='any',min='',ph=''}={})=>`<div class="f"><label for="${id}">${esc(label)}${note?`<small>${esc(note)}</small>`:''}</label><input id="${id}" type="number" inputmode="decimal" step="${step}" ${min!==''?`min="${min}"`:''} value="${val==null?'':esc(val)}" placeholder="${esc(ph)}"><span class="u" dir="ltr">${unit||''}</span></div>`;
const sel_ = (id,label,opts,val,note='')=>`<div class="f w2"><label for="${id}">${esc(label)}${note?`<small>${esc(note)}</small>`:''}</label><select id="${id}">${opts.map(([v,t])=>`<option value="${esc(v)}"${String(v)===String(val)?' selected':''}>${esc(t)}</option>`).join('')}</select></div>`;
const txt = (id,label,val,ph)=>`<div class="f w2"><label for="${id}">${esc(label)}</label><input id="${id}" type="text" value="${esc(val||'')}" placeholder="${esc(ph||'')}" maxlength="60"></div>`;
const ro = rows => `<div class="ro">${rows.filter(Boolean).map(([a,b,c])=>[uTxt(a),uTxt(b),c]).map(([a,b,c])=>`<span>${esc(a)}</span><b class="${c||''}">${b}</b>`).join('')}</div>`;
const btn = (id,ic,label,cls='')=>`<button type="button" class="ib ${cls}" id="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${I[ic]}</svg><span>${esc(label)}</span></button>`;

function bind(id, fn, ev='input'){ const el=$(id); if(!el) return; let pushed=false; el.addEventListener(ev, ()=>{ if(!pushed){ pushUndo(); pushed=true; } fn(fromU(id,el.value), el); changed({keepProps:true}); refreshRO(); }); el.addEventListener('change', ()=>{ pushed=false; }); }
let refreshRO = ()=>{};
function renderProps(){
  const box = $('wp_props'); const ids=[...sel];
  if(ids.length>1){
    box.innerHTML = `<h3>${esc(tr('props'))}</h3><p>${ids.length} ${esc(tr('sel_n'))}</p><div class="btns">${ids.some(N)?btn('wq_zg','zone',tr('zgroup')):''}${btn('wq_ah','level',tr('align_h'))}${btn('wq_av','pipe',tr('align_v'))}${btn('wq_dup','dup',tr('dup'))}${btn('wq_del','del',tr('del'),'danger')}</div>`;
    $('wq_ah').onclick=()=>{ const ns=ids.map(N).filter(Boolean); if(!ns.length) return; pushUndo(); const z=ns[0].z; ns.forEach(n=>n.z=z); changed(); };
    $('wq_av').onclick=()=>{ const ns=ids.map(N).filter(Boolean); if(!ns.length) return; pushUndo(); const x=ns[0].x; ns.forEach(n=>n.x=x); changed(); };
    const ps=ids.map(P).filter(Boolean);
    if(ps.length){ box.insertAdjacentHTML('beforeend', `<p class="hint2">${ps.length} ${esc(tr('pipes_n'))}</p><div class="fg">`
        + sel_('wq_bmat',tr('mat'),[['',tr('keep')],...Object.keys(E.MAT).map(k=>[k,tr('m_'+k)])],'')
        + sel_('wq_bsys',tr('sys'),[['-',tr('keep')],['',tr('sys_auto')],...SYSL.map(k=>[k,k.toUpperCase()+' · '+tr('sy_'+k)])],'-') + `</div>`);
      $('wq_bmat').onchange=e=>{ const v=e.target.value; if(!v) return; pushUndo(); ps.forEach(p=>{ const old=E.bore(p); p.mat=v; p.sz=nearSize(v,old); }); changed(); };
      $('wq_bsys').onchange=e=>{ const v=e.target.value; if(v==='-') return; pushUndo(); ps.forEach(p=>setSys(p,v)); changed(); }; }
    $('wq_dup').onclick=duplicate; $('wq_del').onclick=delSel; refreshRO=()=>{}; if($('wq_zg')) $('wq_zg').onclick=()=>groupZone(ids); return; }
  const id = ids[0], n = id && N(id), p = id && P(id), l = id && L(id), zz = id && Zn(id);
  if(zz){ const zro=()=>{ const ins=ST.nodes.filter(x=>inZone(zz,x)), fx=ins.filter(x=>x.k==='fix'||x.k==='hose');
      const cnt={}; fx.forEach(x=>{ const k=x.k==='fix'?((E.FIX[x.ft]||{}).ab||x.ft):'HB'; cnt[k]=(cnt[k]||0)+Math.max(1,+(x.n||1)); });
      const rs=fx.map(x=>[x,R.nodes.get(x.id)]).filter(([,r])=>r&&Number.isFinite(r.p));
      const lo=rs.reduce((a,b)=>(!a||b[1].p<a[1].p)?b:a,null), hi=rs.reduce((a,b)=>(!a||b[1].ps>a[1].ps)?b:a,null);
      const rows=[[tr('o_zfix'), Object.keys(cnt).length ? Object.entries(cnt).map(([k,v])=>v+' '+k).join(' · ') : '—']];
      if(lo) rows.push([tr('o_zmin'), f(lo[1].p,1)+' kPa · '+name(lo[0].id), lo[1].margin!=null&&lo[1].margin<0?'bad':'ok']);
      if(hi) rows.push([tr('o_zstat'), f(hi[1].ps,1)+' kPa', hi[1].ps>ST.set.pmax?'bad':'']);
      rows.push([tr('o_zsize'), f(zz.x1-zz.x0,2)+' × '+f(zz.z1-zz.z0,2)+' m']); return ro(rows); };
    box.innerHTML = `<h3>${esc(tr('zone'))}</h3><div class="grp">${txt('wq_zlab',tr('zname'),zz.lab,'BATH-1')}</div><p class="note" style="margin:6px 0 10px;color:var(--muted);font-size:13px">${esc(tr('zhint'))}</p><div id="wq_zro">${zro()}</div><div class="btns">${btn('wq_del','del',tr('del'),'danger')}</div>`;
    bind('wq_zlab',v=>{ zz.lab=v.toUpperCase().slice(0,24); }); $('wq_del').onclick=delSel; refreshRO=()=>{ const e=$('wq_zro'); if(e) e.innerHTML=zro(); }; return; }
  if(n) return nodeProps(box,n);
  if(p) return pipeProps(box,p);
  if(l){
    box.innerHTML = `<h3>${esc(tr('lvl'))}</h3><div class="grp">${txt('wq_lab',tr('label'),l.lab)}${fld('wq_z',tr('z'),l.z,'m',{step:'0.05'})}</div><div class="btns">${btn('wq_del','del',tr('del'),'danger')}</div>`;
    bind('wq_lab',v=>{ l.lab=v; }); bind('wq_z',v=>{ if(v!==''&&Number.isFinite(+v)) l.z=+v; }); $('wq_del').onclick=delSel; refreshRO=()=>{}; return; }
  // nothing selected: design basis and floor generator
  const s = ST.set;
  box.innerHTML = `<h3>${esc(tr('basis'))}</h3><p class="hint2">${esc(tr('nothing'))}</p>
   <details open><summary>${esc(tr('b_code'))}</summary><div class="grp">
    ${sel_('ws_code',tr('s_code'),[['ipc','IPC 2021'],['upc','UPC 2021']],s.code||'ipc',tr('s_coden'))}
    ${sel_('ws_un',tr('s_un'),[['si',tr('s_si')],['us',tr('s_us')]],s.un||'si')}
    ${sel_('ws_occ',tr('s_occ'),[['priv',tr('s_priv')],['pub',tr('s_pub')]],s.occ)}
    ${sel_('ws_curve',tr('s_curve'),[['auto',tr('s_auto')],['tank',tr('s_tank')],['valve',tr('s_valve')]],s.curve)}
    ${fld('ws_div',tr('s_div'),s.div,'×',{note:tr('s_divn'),step:'0.05',min:'0.1'})}
   </div></details>
   <details open><summary>${esc(tr('b_lim'))}</summary><div class="grp">
    ${fld('ws_vc',tr('s_vc'),s.vc,'m/s',{step:'0.1'})}${fld('ws_vh',tr('s_vh'),s.vh,'m/s',{step:'0.1'})}${fld('ws_vhh',tr('s_vhh'),s.vhh,'m/s',{step:'0.1'})}
    ${fld('ws_rmax',tr('s_rmax'),s.rmax||'','Pa/m',{note:tr('s_rmaxn'),step:'10',min:'0',ph:tr('off')})}
    ${fld('ws_pmax',tr('s_pmax'),s.pmax,'kPa',{step:'1'})}
    ${fld('ws_tc',tr('s_tc'),s.tc,'°C',{step:'1'})}${fld('ws_th',tr('s_th'),s.th,'°C',{step:'1'})}
   </div></details>
   <details><summary>${esc(tr('b_loss'))}</summary><div class="grp">
    ${sel_('ws_method',tr('s_method'),[['dw',tr('s_dw')],['hw',tr('s_hw')]],s.method)}
    ${sel_('ws_age',tr('s_age'),[['new',tr('age_new')],['aged',tr('age_aged')]],s.age||'new',tr('s_agen'))}
    ${sel_('ws_bend',tr('s_bend'),[['on',tr('bend_on')],['off',tr('bend_off')]],s.bend||'on')}
   </div></details>
   <details><summary>${esc(tr('b_mat'))}</summary><div class="grp">
    ${sel_('ws_matc',tr('s_matc'),Object.keys(E.MAT).map(k=>[k,tr('m_'+k)]),s.matc,tr('s_matn_'))}
    ${sel_('ws_math',tr('s_math'),Object.keys(E.MAT).filter(k=>E.MAT[k].hot).map(k=>[k,tr('m_'+k)]),s.math)}
    ${sel_('ws_matn',tr('s_matnp'),[['',tr('same_cold')],...Object.keys(E.MAT).map(k=>[k,tr('m_'+k)])],s.matn||'')}
    <div class="fbtn"><button type="button" class="wbtn" id="ws_apply">${esc(tr('s_apply'))}</button></div>
   </div></details>
   <details><summary>${esc(tr('floors'))}</summary><div class="grp" style="margin-top:10px">
    ${fld('wf_n',tr('fl_n'),4,'',{step:'1',min:'1'})}${fld('wf_h',tr('fl_h'),3.2,'m',{step:'0.1'})}${fld('wf_b',tr('fl_b'),0,'m',{step:'0.1'})}
    <button type="button" class="ib" id="wf_go">${esc(tr('fl_go'))}</button></div></details>`;
  const setNum=(k,v,a,b)=>{ v=+v; if(v!==''&&Number.isFinite(v)) s[k]=Math.max(a,Math.min(b,v)); };
  bind('ws_method',v=>{ s.method=v; },'change'); bind('ws_age',v=>{ s.age=v; },'change'); bind('ws_bend',v=>{ s.bend=v; },'change'); bind('ws_un',v=>{ s.un=v; setTimeout(renderProps); },'change'); bind('ws_rmax',v=>{ s.rmax = Number.isFinite(+v) ? Math.max(0,Math.min(5000,+v)) : 0; }); bind('ws_occ',v=>{ s.occ=v; },'change'); bind('ws_code',v=>{ s.code=v; renderProps(); },'change');
  bind('ws_matc',v=>{ s.matc=v; syncPbar(); },'change'); bind('ws_math',v=>{ s.math=v; },'change'); bind('ws_matn',v=>{ s.matn=v; },'change');
  if($('ws_apply')) $('ws_apply').onclick=()=>{ if(!ST.pipes.length) return; pushUndo(); let k=0;
    for(const p of ST.pipes){ const r=R&&R.pipes&&R.pipes.get(p.id), sy=(R&&R.ret&&R.ret.has(p.id))?'hwr':(r&&r.sys)||p.sys||'cw', m=matFor(sy); if(p.mat!==m){ const old=E.bore(p); p.mat=m; p.sz=nearSize(m,old); k++; } }
    changed(); toast(tr('s_applied').replace('{n}',k)); }; bind('ws_curve',v=>{ s.curve=v; },'change');
  bind('ws_div',v=>setNum('div',v,0.1,3)); bind('ws_tc',v=>setNum('tc',v,1,40)); bind('ws_th',v=>setNum('th',v,30,95));
  bind('ws_vc',v=>setNum('vc',v,0.3,6)); bind('ws_vh',v=>setNum('vh',v,0.3,6)); bind('ws_vhh',v=>setNum('vhh',v,0.2,6)); bind('ws_pmax',v=>setNum('pmax',v,100,2000));
  $('wf_go').onclick=()=>{ const n0=Math.max(1,Math.min(60,+$('wf_n').value|0)), h=+fromU('wf_h',$('wf_h').value)||3.2, b=+fromU('wf_b',$('wf_b').value)||0; pushUndo();
    for(let i=0;i<=n0;i++){ const z=Math.round((b+i*h)*100)/100; if(ST.levels.some(l=>Math.abs(l.z-z)<0.01)) continue; ST.levels.push({id:nid('l'), z, lab: i===0?tr('gfL'):(i===n0?tr('roofL'):tr('floorL')+' '+i)}); }
    changed(); fitView(); };
  refreshRO=()=>{};
}
function nodeRO(n){
  const r = R.nodes.get(n.id); if(!r) return ro([[tr('o_p'),'—']]);
  const rows = [];
  if((n.k==='fix'||n.k==='hose') && r.hotlen!=null) rows.push([tr('o_hotlen'), f(r.hotlen,1)+' m', r.hotlen>15.24?'warn':'ok']);
  if(n.k==='circ'){ if(r.Q==null) return ro([[tr('o_qc'),'—']]);
    rows.push([tr('o_lhot'), f(r.Ls,1)+' m + '+f(r.Lr,1)+' m']); rows.push([tr('o_loss'), f(r.W,0)+' W']);
    rows.push([tr('o_qc'), f(r.Q,3)+' l/s ('+f(r.Q*3600,0)+' l/h)']); rows.push([tr('o_hreq'), f(r.hreq,2)+' m', '']);
    rows.push([tr('o_hav'), f(r.hav,2)+' m', r.hav<r.hreq?'bad':'ok']); return ro(rows); }
  if(n.k==='xtank' && r.vreq!=null){ rows.push([tr('o_vs'), f(r.vs,0)+' L']); rows.push([tr('o_pc'), f(r.pc,0)+' kPa']);
    rows.push([tr('o_vreq'), Number.isFinite(r.vreq)?f(r.vreq,1)+' L':'—', r.cap<r.vreq?'warn':'ok']); rows.push([tr('cap'), f(r.cap,0)+' L']); }
  if(n.k==='xtank' && r.vreq==null && r.closed===null) rows.push([tr('o_closed'), '—']);
  if(n.k==='ptank' && r.vfd){ rows.push([tr('o_pump'), f(r.pump,1)+' kPa']); rows.push([tr('o_pc'), f(r.pc,0)+' kPa · '+tr('pcvfd')]); }
  if(n.k==='ptank' && r.dd!=null && !r.vfd){ rows.push([tr('o_pump'), f(r.pump,1)+' kPa', r.pump<r.cin?'warn':'ok']); rows.push([tr('o_dd'), f(r.dd,1)+' L']);
    rows.push([tr('o_prun'), r.run!=null?f(r.run,0)+' s':'—', r.run!=null && r.run<+(n.mrt??E.DEF.ptank.mrt)?'warn':'ok']); if(r.cyc!=null) rows.push([tr('o_cyc'), f(r.cyc,1)]); }
  if(n.k==='tmv' && r.qmix!=null){ rows.push([tr('o_mix'), f(r.qmix,3)+' l/s · '+f(r.tm,0)+' °C']); rows.push([tr('o_hotf'), f(r.fh*100,0)+' % · '+f(r.qhot,3)+' l/s · '+f(r.tin,0)+' °C']);
    if(r.pcold!=null) rows.push([tr('o_pbal'), f(r.pin,1)+' / '+f(r.pcold,1)+' kPa · '+f(r.imb,0)+' %', r.imb>+(n.tol??E.DEF.tmv.tol)?'warn':'ok']); rows.push([tr('o_fitloss'), f(r.fit,1)+' kPa']); }
  if(n.k==='strn' && r.clean!=null){ rows.push([tr('o_clean'), f(r.clean,2)+' kPa']); rows.push([tr('o_fitloss'), f(r.fit,2)+' kPa']); }
  if(['balv','sol','flt','soft'].includes(n.k) && r.fit!=null) rows.push([tr('o_fitloss'), f(r.fit,2)+' kPa']);
  if(n.k==='relief' && r.set!=null) rows.push([tr('o_rel'), f(r.ps,0)+' / '+f(r.set,0)+' kPa', r.ps>r.set*0.9?'warn':'ok']);
  if(n.k==='tank' && r.fill!=null) rows.push([tr('o_fill'), f(r.fill,1)+' kPa', r.fill<0?'bad':'']);
  if(n.k==='main' && r.qout!=null) rows.push([tr('o_qmain'), f(r.qout,2)+' l/s']);
  if(n.k==='pump'){ rows.push([tr('o_in'), f(r.suction,1)+' kPa', r.suction<0?'warn':'']); rows.push([tr('o_boost'), f(r.boost,1)+' kPa · '+f(r.boost/E.gamma(15),1)+' m']);
    rows.push([tr('o_pset'), tr('o_psetv',{d:r.np, s:r.ns, c:r.np>1?tr(r.ser?'c_ser1':'c_par1'):''})]);
    rows.push([tr('o_each'), f(r.qEach,2)+' l/s · '+f(r.hEach,1)+' kPa ('+f(r.hEach/E.gamma(15),1)+' m)']);
    if(Number.isFinite(r.kwEach)) rows.push([tr('o_kwe'), f(r.kwEach,2)+' kW × '+r.np+' = '+f(r.kw,2)+' kW']);
    if((n.mode||'boost')==='curve'){ rows.push([tr('o_bs'), f(r.bs,1)+' kPa']); if(Number.isFinite(r.qmaxp)) rows.push([tr('o_qmaxp'), f(r.qmaxp,2)+' l/s']); }
    const nr = +(n.npshr ?? E.DEF.pump.npshr);
    rows.push([tr('o_npsha'), f(r.npsha,2)+' m / '+f(nr,1)+' m', r.npsha<nr+0.5?'bad':'ok']);
    rows.push([tr('o_kw'), f(r.kw,2)+' kW']); }
  if(n.k==='prv' && r.target!=null){ rows.push([tr('o_target'), f(r.target,1)+' kPa']); rows.push([tr('o_reg'), r.reg?tr('yes'):tr('no'), r.reg?'ok':'warn']); }
  if(n.k==='meter' && r.q3!=null){ const fp=R.feed.get(n.id), q=fp&&R.pipes.get(fp.id)?R.pipes.get(fp.id).q:0;
    rows.push([tr('o_q3'), f(r.q3,2)+' l/s ('+f(r.q3*3.6,1)+' m³/h)']); rows.push([tr('o_pctq3'), f(q/r.q3*100,0)+' %', q>r.q3*1.25?'bad':q>r.q3?'warn':'ok']); rows.push([tr('o_fitloss'), f(r.fit,1)+' kPa']); }
  if(n.k==='check' && r.fit!=null) rows.push([tr('o_fitloss'), f(r.fit,2)+' kPa']);
  if(n.k==='heat'){ if(r.qh!=null) rows.push([tr('o_q'), f(r.qh,2)+' l/s']); if(r.rate!=null) rows.push([tr('o_rate'), f(r.ps,0)+' / '+f(r.rate,0)+' kPa', r.ps>r.rate?'bad':'ok']);
    if(r.closed) rows.push([tr('o_closed'), esc(name(r.closed)), 'warn']); if(r.qsmall!=null && Number.isFinite(r.qsmall)) rows.push([tr('o_qsmall'), f(r.qsmall,3)+' l/s']); }
  if(n.k==='prv'||n.k==='meter'||n.k==='bfp'||n.k==='heat'||n.k==='balv'||(E.TYPES[n.k]||{}).K||(E.TYPES[n.k]||{}).rated) if(r.pin!=null) rows.push([tr('o_in'), f(r.pin,1)+' kPa']);
  rows.push([tr('o_p'), isVac(r) ? tr('vac')+' · '+tr('vacw',{p:f(r.p,0)}) : f(r.p,1)+' kPa', r.margin!=null?(r.margin<0?'bad':'ok'):(r.p<0?'bad':'')]);
  rows.push([tr('o_ps'), f(r.ps,1)+' kPa', (r.req!=null && r.ps>R.set.pmax)?'warn':'']);
  if(r.req!=null){ rows.push([tr('o_req'), f(r.req,1)+' kPa']); rows.push([tr('o_marg'), (r.margin>=0?'+':'')+f(r.margin,1)+' kPa', r.margin<0?'bad':'ok']); }
  if(r.hotTap){ const h=r.hotTap; rows.push([tr('o_phot'), f(h.p,1)+' kPa · '+(h.margin>=0?'+':'')+f(h.margin,1)+' kPa', h.margin<0?'bad':'ok']); }
  if(n.k==='fix' && r.q!=null){ rows.push([tr('qo'), f(r.q,2)+' l/s']); if(r.qact!=null) rows.push([tr('o_qact'), f(r.qact,2)+' l/s', r.qact<r.q-1e-9?'bad':'ok']); rows.push([tr('o_fu'), f(r.fuc.fu,2)+' FU']); }
  if(n.k==='tank' && r.tank){ const t=r.tank;
    rows.push([tr('o_vol'), f(t.gross,2)+' m³']); rows.push([tr('o_store'), f(t.store,2)+' m³ ('+f(t.lw/t.th*100,0)+'–'+f(t.hw/t.th*100,0)+'%)']);
    if(r.qout!=null) rows.push([tr('o_qout'), f(r.qout,2)+' l/s']);
    if(r.lasts!=null) rows.push([tr('o_last'), r.lasts>=120 ? f(r.lasts/60,1)+' h' : f(r.lasts,0)+' min']); }
  const ex = R.exits && R.exits.get(n.id);
  if(ex && ex.size && n.k!=='tank' && n.k!=='main') rows.push([tr('o_size'), esc(ex.size)]);
  if(ex) for(const e of ex.exits){ const tot=e.dp; if(!(tot>0.0005) && !e.kind) continue;
    const lab = e.kind ? tr('o_'+e.kind) : tr('o_exit'); const ks = e.parts.map(p=>tr('k_'+p[0])+' K '+f(p[1],2)).join(' + ');
    rows.push([lab+' → '+name(P(e.pipe)?P(e.pipe).b:''), f(tot,2)+' kPa']); if(ks) rows.push(['  '+ks,'']); }
  return ro(rows) + (n.k==='pump' ? pumpChart(n.id) : '');
}
function nodeProps(box,n){
  const ty=n.k; let h = `<h3><span>${esc(palName(n.k,n))}</span></h3><div class="grp">${txt('wq_lab',tr('label'),n.lab,defName(n))}`;
  h += fld('wq_x',tr('x'),Math.round(n.x*1000)/1000,'m',{step:'0.25'}) + fld('wq_z', ty==='tank'?tr('zTank'):tr('z'), Math.round(n.z*1000)/1000,'m',{step:'0.05'});
  if(ty==='tank'){ const t=E.tankGeo(n); h += fld('wq_th',tr('th'),n.th??t.th,'m',{step:'0.1',min:'0.2'}) + fld('wq_lw',tr('lw'),n.lw??t.lw,'m',{note:tr('lwn'),step:'0.05',min:'0'}) + fld('wq_hw',tr('hw'),n.hw??t.hw,'m',{note:tr('hwn'),step:'0.05',min:'0'}) + fld('wq_tl',tr('tl'),n.tl??t.tl,'m',{step:'0.1',min:'0.1'}) + fld('wq_tw',tr('tw'),n.tw??t.tw,'m',{step:'0.1',min:'0.1'}); }
  if(ty==='tee') h += fld('wq_Kr',tr('Kr'),n.Kr??E.DEF.tee.Kr,'',{note:tr('Kn'),step:'0.05',min:'0'}) + fld('wq_Kb',tr('Kb'),n.Kb??E.DEF.tee.Kb,'',{step:'0.05',min:'0'});
  if(ty==='main'){ const mm=n.mm||'fixed'; h += sel_('wq_mm',tr('mm'),[['fixed',tr('mm_fixed')],['test',tr('mm_test')]],mm);
    h += mm==='test' ? fld('wq_pt',tr('pt'),n.pt??E.DEF.main.pt,'kPa',{note:tr('ptn'),step:'5'}) + fld('wq_pr',tr('pr'),n.pr??E.DEF.main.pr,'kPa',{step:'5'}) + fld('wq_qt',tr('qt'),n.qt??E.DEF.main.qt,'l/s',{step:'0.5'})
                     : fld('wq_p',tr('p_min'),n.p,'kPa',{note:tr('p_minn'),step:'5',ph:tr('eg',{v:E.DEF.main.p+' kPa'})});
    h += fld('wq_ps',tr('p_max'),n.ps??E.DEF.main.ps,'kPa',{note:tr('p_maxn'),step:'5'}); }
  if(ty==='pump'){ const m=n.mode||'boost', D=E.DEF.pump, nt=Math.max(1,Math.round(+(n.nt??n.np??1))), np=Math.min(nt,Math.max(1,Math.round(+(n.np??1))));
    h += sel_('wq_role',tr('prole'),[['boost',tr('role_b')],['lift',tr('role_l')]],n.role||'boost',tr(n.role==='lift'?'role_ln':'role_bn'));
    h += sel_('wq_nt',tr('pset'),[1,2,3,4].map(i=>[String(i),tr('arr'+i)]),String(Math.min(4,nt)));
    h += sel_('wq_np',tr('np'),Array.from({length:nt},(_,i)=>[String(i+1), (i+1)+(nt-i-1?' + '+(nt-i-1)+' '+tr('stby'):'')]),String(np),tr('npn'));
    if(np>1) h += sel_('wq_arr',tr('parr'),[['par',tr('c_par')],['ser',tr('c_ser')]],n.arr||'par',tr(n.arr==='ser'?'c_sern':'c_parn'));
    h += sel_('wq_mode',tr('pm'),[['curve',tr('pm_curve')],['out',tr('pm_out')],['boost',tr('pm_boost')],['head',tr('pm_head')]],m);
    h += m==='head'?fld('wq_head',tr('head'),n.head,'m',{step:'0.5'}) : m==='out'?fld('wq_out',tr('outp'),n.out,'kPa',{step:'5'})
       : m==='curve'? fld('wq_p0',tr('p0'),n.p0??D.p0,'kPa',{note:tr('p0n'),step:'5'}) + fld('wq_qd',tr('qd'),n.qd??D.qd,'l/s',{step:'0.1'}) + fld('wq_pd',tr('pd'),n.pd??D.pd,'kPa',{step:'5'}) + fld('wq_eta',tr('eta'),n.eta??D.eta,'%',{step:'1'})
       : fld('wq_boost',tr('boost'),n.boost,'kPa',{step:'5'});
    h += fld('wq_npshr',tr('npshr'),n.npshr??D.npshr,'m',{note:tr('npshrn'),step:'0.5'}); }
  if(ty==='prv'){ const D=E.DEF.prv; h += fld('wq_set',tr('prvset'),n.set,'kPa',{step:'5'}) + fld('wq_qr',tr('qr'),n.qr??D.qr,'l/s',{step:'0.1'}) + fld('wq_fo',tr('fo'),n.fo??D.fo,'kPa',{note:tr('fon'),step:'5'}) + fld('wq_dmin',tr('dmin'),n.dmin??D.dmin,'kPa',{note:tr('dminn'),step:'5'}); }
  if(ty==='check') h += fld('wq_cp',tr('cp'),n.cp??E.DEF.check.cp,'kPa',{note:tr('cpn'),step:'0.5',min:'0'});
  if((E.TYPES[ty]||{}).K) h += fld('wq_K',tr('K'),n.K!=null?n.K:E.TYPES[ty].K,'',{note:tr('Kn'),step:'0.05',min:'0'});
  if(ty==='meter'){ const ms = (n.msz==null||n.msz==='') ? '' : String(n.msz|0);
    h += sel_('wq_msz',tr('msz'),[...E.METERS.map((m,i)=>[String(i),`${m[0]} · Q3 ${m[1]} m³/h`]),['',tr('m_custom')]],ms);
    if(ms==='') h += fld('wq_qr',tr('qr'),n.qr,'l/s',{step:'0.05'});
    h += fld('wq_dp',tr('dpq3'),n.dp,'kPa',{step:'1',note:'ISO 4064: ≤ 63 kPa'}); }
  if(ty==='bfp') h += fld('wq_dp',tr('dpf'),n.dp,'kPa',{step:'1'});
  if(ty==='heat'){ const D=E.DEF.heat, hs=n.hsub||'boiler';
    h += sel_('wq_hsub',tr('hsub'),[['boiler',tr('h_boiler')],['hwu',tr('h_hwu')],['solar',tr('h_solar')]],hs);
    h += fld('wq_ht',tr('ht'),n.ht??ST.set.th,'°C',{step:'1'});
    if(hs==='hwu') h += fld('wq_qmin',tr('qmin'),n.qmin??D.qmin,'l/s',{step:'0.01'}) + fld('wq_qmax',tr('qmax'),n.qmax??D.qmax,'l/s',{step:'0.01'}) + fld('wq_dp',tr('dpmax'),n.dp??70,'kPa',{step:'1'});
    else h += fld('wq_vol',tr('vol'),n.vol??D.vol,'L',{step:'10'}) + fld('wq_qr',tr('qr'),n.qr??D.qr,'l/s',{step:'0.05'}) + fld('wq_dp',tr('dpr'),n.dp??D.dp,'kPa',{step:'1'});
    h += fld('wq_rate',tr('rate'),n.rate??D.rate,'kPa',{note:tr('raten'),step:'5'}) + fld('wq_req',tr('hreq'),n.req??D.req,'kPa',{note:tr('hreqn'),step:'5'}); }
  if(ty==='hose') h += fld('wq_q',tr('hq'),n.q,'l/s',{step:'0.01'}) + fld('wq_req',tr('req'),n.req,'kPa',{step:'5'});
  { const D=E.DEF[ty]||{}, rn=R&&R.nodes.get(n.id)||{};
  if(ty==='xtank') h += fld('wq_cap',tr('cap'),n.cap??D.cap,'L',{step:'1',min:'1'}) + fld('wq_pmx',tr('pmx'),n.pmx??D.pmx,'kPa',{note:tr('pmxn'),step:'10'}) + fld('wq_pc',tr('pc'),n.pc,'kPa',{note:tr('pcxn'),ph:Number.isFinite(rn.ps)?f(rn.ps,0):'',step:'5'});
  if(ty==='ptank' && rn.vfd) h += `<p class="hint2">${esc(tr('ptvfd'))}</p>` + fld('wq_vol',tr('cap'),n.vol??D.vol,'L',{step:'10'}) + fld('wq_pc',tr('pc'),n.pc,'kPa',{note:tr('pcvfd'),ph:f(rn.pc,0),step:'5'});
  else if(ty==='ptank') h += fld('wq_cin',tr('cin'),n.cin??D.cin,'kPa',{step:'5'}) + fld('wq_cout',tr('cout'),n.cout??D.cout,'kPa',{step:'5'}) + fld('wq_vol',tr('cap'),n.vol??D.vol,'L',{step:'10'})
      + fld('wq_pc',tr('pc'),n.pc,'kPa',{note:tr('pcpn'),ph:f((n.cin??D.cin)-14,0),step:'5'}) + fld('wq_qp',tr('qp'),n.qp,'l/s',{note:tr('qpn'),ph:rn.qp!=null?f(rn.qp,2):'',step:'0.1'}) + fld('wq_mrt',tr('mrt'),n.mrt??D.mrt,'s',{note:tr('mrtn'),step:'5'});
  if(ty==='tmv'){ const opts=[['','—'],...ST.nodes.filter(x=>x.id!==n.id && !['fix','hose','xtank','ptank','relief','hammer','gauge','aav','circ'].includes(x.k)).map(x=>[x.id,name(x.id)])];
    h += fld('wq_tm',tr('tm'),n.tm??D.tm,'°C',{step:'1'}) + ((R.tmvc && [...R.tmvc.values()].includes(n.id)) ? `<p class="hint2">${esc(tr('coldpiped'))}</p>` : sel_('wq_cold',tr('coldin'),opts,n.cold||'',tr('coldinn')))
      + fld('wq_qr',tr('qr'),n.qr??D.qr,'l/s',{step:'0.05'}) + fld('wq_dp',tr('dpr'),n.dp??D.dp,'kPa',{step:'5'}) + fld('wq_tol',tr('tol'),n.tol??D.tol,'%',{step:'1'}); }
  if(ty==='strn') h += fld('wq_qr',tr('qr'),n.qr??D.qr,'l/s',{step:'0.1'}) + fld('wq_dp',tr('sdp'),n.dp??D.dp,'kPa',{step:'1'}) + fld('wq_cf',tr('cf'),n.cf??D.cf,'',{note:tr('cfn'),step:'0.5',min:'1'});
  if(ty==='sol'||ty==='flt'||ty==='soft') h += fld('wq_qr',tr('qr'),n.qr??D.qr,'l/s',{step:'0.1'}) + fld('wq_dp',tr('dpr'),n.dp??D.dp,'kPa',{step:'1'});
  if(ty==='balv') h += fld('wq_kv',tr('kv'),n.kv??D.kv,'m³/h',{note:tr('kvn'),step:'0.1'});
  if(ty==='relief') h += fld('wq_set',tr('rset'),n.set??D.set,'kPa',{step:'10'});
  if(ty==='circ') h += fld('wq_h0',tr('h0'),n.h0??D.h0,'m',{step:'0.5'}) + fld('wq_qd',tr('qd'),n.qd??D.qd,'l/s',{step:'0.01'}) + fld('wq_hd',tr('hd'),n.hd??D.hd,'m',{step:'0.5'})
      + fld('wq_dt',tr('dt'),n.dt??D.dt,'°C',{note:tr('dtn'),step:'1'}) + fld('wq_wl',tr('wl'),n.wl??D.wl,'W/m',{note:tr('wln'),step:'1'});
  { const nt = ty==='prv' ? 'n_prvstr' : ty==='tank' ? 'n_tankag' : ty==='hose' ? 'n_hosevb' : (ty==='fix' && n.ft==='shr') ? 'n_shrv' : (ty==='fix' && n.ft==='bt') ? 'n_btv' : (ty==='pump' && R && (R.nodes.get(n.id)||{}).fromMain) ? 'n_lpcut' : null;
    if(nt) h += `<div class="f w2"><label><small>${esc(tr(nt))}</small></label></div>`; }
  if(['hammer','gauge','drain','aav'].includes(ty)) h += `<div class="f w2"><label><small>${esc(tr('n_'+ty))}</small></label></div>`;
  if(ty==='heat' && (n.hsub||'boiler')!=='hwu') h += `<div class="f w2"><label><small>${esc(tr('n_heatpan'))}</small></label></div>`;
  }
  if(ty==='fix'){ const F=E.FIX[n.ft]||E.FIX.lav;
    h += sel_('wq_ft',tr('type'),Object.keys(E.FIX).map(k=>[k,tr('f_'+k)]),n.ft) + fld('wq_n',tr('qty'),n.n,'',{step:'1',min:'1'}) +
         ((F.priv[0]>0 && F.priv[1]>0) || F.priv[1]>0 ? sel_('wq_conn',tr('taps'),[['mix',tr('t_mix')],['cold',tr('t_cold')],['hot',tr('t_hot')]], n.conn==='cold'||n.conn==='hot' ? n.conn : (F.priv[0]>0 ? 'mix' : 'hot'), tr('tapsn')) : '') +
         fld('wq_req',tr('req'),n.req,'kPa',{note:tr('reqn'),ph:f((ST.set.code==='upc'&&!F.valve?15:F.p)*E.PSI,1),step:'1'}) + fld('wq_qo',tr('qo'),n.qo,'l/s',{note:tr('qon'),ph:f(F.q*E.GPM,3),step:'0.01'}); }
  const lo=layOf(n); if(lo) h += `<div class="fg">${sel_('wq_cl',tr('conns'),lo.list.map((x,i)=>[String(i),tr(x[0])]),String(lo.i),tr('connsn'))}</div>`;
  h += `</div><div id="wq_ro">${nodeRO(n)}</div><div class="btns">${btn('wq_rot','rot',tr('rot'))}${lo?btn('wq_flip','flip',tr('flip')):''}${btn('wq_dup','dup',tr('dup'))}${btn('wq_del','del',tr('del'),'danger')}</div>`;
  box.innerHTML = h;
  const nb = (id,key,opt={})=>bind(id,v=>{ if(v===''){ if(opt.blank) delete n[key]; return; } if(Number.isFinite(+v)) n[key]=opt.int?Math.max(1,Math.round(+v)):+v; });
  bind('wq_lab',v=>{ n.lab=v.slice(0,60); if(!n.lab) delete n.lab; });
  nb('wq_x','x'); nb('wq_z','z'); nb('wq_p','p',{blank:1}); bind('wq_role',v=>{ n.role=v; },'change'); bind('wq_nt',v=>{ n.nt=+v; if((+n.np||1)>n.nt) n.np=n.nt; },'change'); bind('wq_np',v=>{ n.np=+v; },'change'); bind('wq_arr',v=>{ n.arr=v; },'change'); nb('wq_ps','ps'); nb('wq_head','head'); nb('wq_out','out'); nb('wq_boost','boost'); nb('wq_set','set');
  ['pt','pr','qt','p0','qd','pd','eta','np','npshr','fo','dmin','vol','ht','rate','qmin','qmax','cp','cap','pmx','cin','cout','mrt','tm','tol','cf','h0','hd','dt','wl','kv'].forEach(k=>nb('wq_'+k,k));
  nb('wq_pc','pc',{blank:1}); nb('wq_qp','qp',{blank:1}); bind('wq_cold',v=>{ if(v) n.cold=v; else delete n.cold; },'change');
  nb('wq_th','th'); nb('wq_lw','lw'); nb('wq_hw','hw'); nb('wq_tl','tl'); nb('wq_tw','tw'); nb('wq_Kr','Kr'); nb('wq_Kb','Kb');
  nb('wq_K','K',{blank:1}); nb('wq_qr','qr'); nb('wq_dp','dp'); nb('wq_q','q'); nb('wq_req','req',{blank:1}); nb('wq_qo','qo',{blank:1}); nb('wq_n','n',{int:1});
  bind('wq_mode',v=>{ n.mode=v; Object.assign(n, {head:n.head??E.DEF.pump.head, out:n.out??E.DEF.pump.out, boost:n.boost??E.DEF.pump.boost}); setTimeout(renderProps); },'change');
  bind('wq_ft',v=>{ n.ft=v; setTimeout(renderProps); },'change'); bind('wq_conn',v=>{ n.conn=v; setTimeout(renderProps); },'change'); bind('wq_hsub',v=>{ n.hsub=v; setTimeout(renderProps); },'change');
  bind('wq_mm',v=>{ n.mm=v; setTimeout(renderProps); },'change');
  bind('wq_msz',v=>{ if(v==='') delete n.msz; else n.msz=+v; setTimeout(renderProps); },'change');
  $('wq_rot').onclick=rotate; $('wq_dup').onclick=duplicate; $('wq_del').onclick=delSel; if($('wq_flip')) $('wq_flip').onclick=flipSel; if($('wq_cl')) $('wq_cl').onchange=e=>{ pushUndo(); n.cl=+e.target.value; changed({keepProps:true}); };
  refreshRO = ()=>{ const el=$('wq_ro'); if(el && N(n.id)) el.innerHTML = nodeRO(n); };
}
function pipeRO(p){
  const r = R.pipes.get(p.id); if(!r) return ro([[tr('o_q'),'—']]);
  const vw = r.q>0 && r.v>r.vmax;
  if(r.ret) return ro([[tr('ret'), tr('yes')],[tr('o_bore'), f(r.d,2)+' mm'],[tr('o_l'), f(r.l,2)+' m'],[tr('o_qc'), f(r.q,3)+' l/s'],[tr('o_v'), f(r.v,2)+' m/s', vw?'warn':''],[tr('o_t'), f(r.t,0)+' °C'],[tr('o_dw'), f(r.dpDW,3)+' kPa'],[tr('o_hw'), f(r.dpHW,3)+' kPa']]);
  return ro([[tr('o_bore'), f(r.d,2)+' mm'],[tr('o_l'), f(r.lauto,2)+' m'],[tr('o_fu'), f(r.fu,2)+(r.cont?` + ${f(r.cont,2)} l/s`:'')],[tr('o_q'), f(r.q,3)+' l/s'+(r.manual?' ('+tr('qman')+')':'')],
    [tr('o_v'), f(r.v,2)+' m/s · '+tr('limit')+' '+f(r.vmax,1)+' m/s', vw?'warn':''],[tr('o_t'), (r.warm?tr('warmw'):r.tmvc?tr('coldtmv'):r.hot?tr('hot'):tr('cold'))+' · '+f(r.t,0)+' °C'],r.ring ? [tr('o_ring'), p.shut ? tr('shut_y') : r.rerr!=null ? tr('ring_ok',{e:f(Math.max(r.rerr,0),3)+' kPa'}) : tr('yes')] : null,[tr('o_re'), f(r.re,0)],[tr('o_f'), f(r.f,4)],
    [tr('c_grad'), r.le>0 ? f(r.dp/r.le*1000,0)+' Pa/m' : '—', R.set.rmax>0 && r.dp/Math.max(r.le,1e-9)*1000>R.set.rmax*1.001 ? 'warn' : ''],[tr('o_bends'), f(r.bends||0,0)],[tr('o_dw'), f(r.dpDW,2)+' kPa', R.set.method==='dw'?'ok':''],[tr('o_hw'), f(r.dpHW,2)+' kPa', R.set.method==='hw'?'ok':'']]);
}
function pipeProps(box,p){
  const m = E.MAT[p.mat]||E.MAT.cu, r = R.pipes.get(p.id)||{};
  box.innerHTML = `<h3><span>${esc(name(p.id))}</span></h3><div class="grp">
    ${sel_('wq_mat',tr('mat'),Object.keys(E.MAT).map(k=>[k,tr('m_'+k)]),p.mat)}
    ${sel_('wq_sz',tr('sz'),m.sizes.map((s,i)=>[i,`${s[0]} · ${f(s[1],1)} mm`]),p.sz|0)}
    ${fld('wq_l',tr('len'),p.l,'m',{note:tr('lenn'),ph:f(r.lauto,2),step:'0.1',min:'0'})}
    ${fld('wq_xl',tr('xl'),p.xl,'m',{note:tr('xln'),ph:'0',step:'0.5',min:'0'})}
    ${fld('wq_q',tr('qman'),p.q,'l/s',{note:tr('qmann'),ph:tr('auto'),step:'0.01',min:'0'})}
    ${sel_('wq_r',tr('route'),[['',tr('c_auto')],['hv',tr('r_hv')],['vh',tr('r_vh')]],p.r||'')}
    ${R && R.dual && R.dual.has(p.a) || p.side ? sel_('wq_side',tr('side'),[['',tr('side_c')],['hot',tr('side_h')]],p.side||'',tr('siden')) : ''}
    ${sel_('wq_sys',tr('sys'),[['',tr('sys_auto')+(R&&R.pipes.get(p.id)&&R.pipes.get(p.id).sys&&!p.sys?' ('+String(R.ret&&R.ret.has(p.id)?'hwr':R.pipes.get(p.id).sys).toUpperCase()+')':'')],...SYSL.map(k=>[k,k.toUpperCase()+' · '+tr('sy_'+k)])], p.sys||(p.ret?'hwr':''), tr('sysn'))}
    ${r.ring||p.shut ? sel_('wq_shut',tr('shut'),[['',tr('shut_n')],['1',tr('shut_y')]],p.shut?'1':'',tr('shutn')) : ''}
    ${sel_('wq_ins',tr('ins'),[['','—'],...['gate','ball','bfly','check','balv','prv','strn','meter','bfp','tmv','sol','flex','el90','tee','jn','pump','circ'].map(k=>[k,tr('k_'+k)])],'')}
    </div><div id="wq_ro">${pipeRO(p)}</div><div class="btns">${btn('wq_rev','redo',tr('rev'))}${btn('wq_del','del',tr('del'),'danger')}</div>`;
  bind('wq_mat',v=>{ const old=E.bore(p); p.mat=v; const S=E.MAT[v].sizes; let bi=0,bd=1e9; S.forEach((s,i)=>{ const d=Math.abs(s[1]-old); if(d<bd){bd=d;bi=i;} }); p.sz=bi; ST.set.tbo=E.bore(p); syncPbar(); setTimeout(renderProps); },'change');
  bind('wq_sz',v=>{ p.sz=+v|0; ST.set.tbo=E.bore(p); syncPbar(); },'change');
  bind('wq_l',v=>{ if(v==='') delete p.l; else if(Number.isFinite(+v)) p.l=Math.max(0,+v); });
  bind('wq_xl',v=>{ if(v==='') delete p.xl; else if(Number.isFinite(+v)) p.xl=Math.max(0,+v); });
  bind('wq_q',v=>{ if(v==='') delete p.q; else if(Number.isFinite(+v)) p.q=Math.max(0,+v); });
  bind('wq_r',v=>{ if(v) p.r=v; else delete p.r; },'change');
  bind('wq_sys',v=>{ setSys(p,v); setTimeout(renderProps); },'change'); bind('wq_tc',v=>{ p.tc=v; },'change'); bind('wq_side',v=>{ if(v==='hot') p.side='hot'; else delete p.side; },'change');
  bind('wq_shut',v=>{ if(v) p.shut=1; else delete p.shut; },'change');
  $('wq_ins').onchange=e=>{ const k=e.target.value; if(!k) return; insertOnPipe(p,k,{}); };
  $('wq_rev').onclick=()=>{ pushUndo(); [p.a,p.b]=[p.b,p.a]; changed(); };
  $('wq_del').onclick=delSel;
  refreshRO = ()=>{ const el=$('wq_ro'); if(el && P(p.id)) el.innerHTML = pipeRO(p); };
}

/* ---------- edits ---------- */
function newNode(k,x,z,extra){
  const n = Object.assign({id:nid('n'), k, x:snapX(x), z:snapZ(z)}, JSON.parse(JSON.stringify(E.DEF[k]||{})), extra||{});
  if(k==='tank' && n.lab==null) n.lab = tr('nm_tank');
  if(k==='main' && !(extra&&extra.p!=null)) delete n.p;   // the user enters the main pressure: the box starts empty
  return n;
}
/* Snap to the piping: the nearest pipe within reach, and the point on it (exactly on its line, snapped along it) */
const LEAF = new Set(['aav','relief','gauge','hammer','xtank','drain']);
function snapTarget(X,Y,tol,skip){
  let best=null, bd=tol;
  for(const p of ST.pipes){ if(!N(p.a)||!N(p.b)) continue; if(skip && (p.a===skip||p.b===skip)) continue; const pts=route(p);
    for(let i=1;i<pts.length;i++){ const a=pts[i-1], b=pts[i], d=distSeg(X,Y,a,b); if(d>=bd) continue;
      const hor = Math.abs(b[1]-a[1]) < Math.abs(b[0]-a[0]);
      let x, z; if(hor){ z = wz(a[1]); x = snapX(wx(X)); const lo=Math.min(wx(a[0]),wx(b[0])), hi=Math.max(wx(a[0]),wx(b[0])); x=Math.max(lo,Math.min(hi,x)); }
      else { x = wx(a[0]); z = snapZ(wz(Y)); const lo=Math.min(wz(a[1]),wz(b[1])), hi=Math.max(wz(a[1]),wz(b[1])); z=Math.max(lo,Math.min(hi,z)); }
      const A=N(p.a), B=N(p.b); if(Math.hypot(x-A.x,z-A.z)<0.05 || Math.hypot(x-B.x,z-B.z)<0.05) continue;   // not on top of an end
      bd=d; best={p, x:Math.round(x*1000)/1000, z:Math.round(z*1000)/1000, hor}; } }
  return best;
}
let dropHint = null;   // {p, x, z} shown while dragging
function insertAt(n, t){
  // a branch-only part (air vent, relief valve, gauge…) goes on a short branch from a new tee
  if(LEAF.has(n.k)){ const tee = newNode('tee', t.x, t.z); tee.x=t.x; tee.z=t.z; ST.nodes.push(tee); splitPipe(t.p, tee);
    const dn = n.k==='drain';   // a drain valve hangs below the pipe, the others sit above it
    n.x = t.hor ? t.x : Math.round((t.x+0.8)*1000)/1000; n.z = t.hor ? Math.round((t.z+(dn?-0.6:0.6))*1000)/1000 : t.z;
    ST.pipes.push({id:nid('p'), a:tee.id, b:n.id, mat:t.p.mat, sz:0}); return; }
  n.x=t.x; n.z=t.z; splitPipe(t.p, n);
}
function addNode(k,x,z,extra,t){ pushUndo(); const n=newNode(k,x,z,extra); ST.nodes.push(n);
  if(t===undefined) t = E.isSrc(n) ? null : snapTarget(sx(n.x), sy(n.z), 12);
  if(t && !E.isSrc(n)) insertAt(n, t);
  sel = new Set([n.id]); dropHint=null; changed(); }
function splitPipe(p, n){
  const r0 = E.routeOf(p, N(p.a), N(p.b));   // keep the pipe's shape: both parts follow the same route
  const b = p.b; p.b = n.id; const q = {id:nid('p'), a:n.id, b, mat:p.mat, sz:p.sz};
  if(p.ret) q.ret = 1; if(r0!=='straight'){ p.r = r0; q.r = r0; }
  if(p.l!=null){ const a0=N(p.a), b0=N(b); const tot=Math.abs(b0.x-a0.x)+Math.abs(b0.z-a0.z)||1; const s1=(Math.abs(n.x-a0.x)+Math.abs(n.z-a0.z))/tot; const L0=p.l; p.l=Math.round(L0*s1*100)/100; q.l=Math.round(L0*(1-s1)*100)/100; }
  if(p.r && !q.r) q.r=p.r; ST.pipes.push(q);
}
function insertOnPipe(p,k,extra){
  const pts = route(p), m = midOf(pts);
  pushUndo(); const n = newNode(k, wx(m.x), wz(m.y), extra); ST.nodes.push(n); splitPipe(p,n); sel=new Set([n.id]); changed();
}
function setSys(p, v){ if(SYSL.includes(v)) p.sys=v; else delete p.sys; if(v==='hwr'){ p.ret=1; } else if(p.ret && v) delete p.ret; else if(v==='' && p.ret) delete p.ret; }
function nearSize(mat, old){ const S=E.MAT[mat].sizes; let bi=0,bd=1e9; S.forEach((x,i)=>{ const d=Math.abs(x[1]-old); if(d<bd){bd=d;bi=i;} }); return bi; }
function syncPbar(){ const b=$('wp_pbar'); if(!b) return; b.hidden = mode!=='pipe'; if(b.hidden) return;
  const s=ST.set, m=s.tmat||s.matc, si=nearSize(m,s.tbo); $('wb_sys').value=s.tsys||''; $('wb_mat').value=s.tmat||'';
  $('wb_sz').innerHTML=E.MAT[m].sizes.map((x,i)=>`<option value="${i}"${i===si?' selected':''}>${esc(x[0])}</option>`).join(''); }
// the material a new pipe gets: the pipe tool's own choice, or the design basis material for the water it will carry
function sysAt(from){ const s=ST.set; if(s.tsys) return s.tsys; const F=N(from); if(F.k==='heat'||F.k==='tmv') return F.k==='tmv'?'ww':'hw';
  const ip=ST.pipes.find(q=>q.b===from); if(!ip) return 'cw'; if(ip.ret||ip.sys==='hwr') return 'hwr'; const r=R&&R.pipes&&R.pipes.get(ip.id); return (r&&r.sys) || ip.sys || 'cw'; }
const matFor = sy=>{ const s=ST.set; return ['hw','ww','hwr'].includes(sy) ? s.math : sy==='npcw' ? (s.matn||s.matc) : s.matc; };
/* ---------- continuous pipe runs (click, click, click) ---------- */
// the next point of a run: square to the last point (horizontal or vertical, whichever the pointer is nearer), on the grid
function runPoint(X,Y){ const L=N(run.last); const x=snapX(wx(X)), z=snapZ(wz(Y)); const dx=x-L.x, dz=z-L.z;
  return Math.abs(dx)>=Math.abs(dz) ? {x:Math.round(x*1000)/1000, z:L.z, dir:'h', len:Math.abs(dx)} : {x:L.x, z:Math.round(z*1000)/1000, dir:'v', len:Math.abs(dz)}; }
function pipeIn(id){ return ST.pipes.filter(q=>q.b===id||q.a===id); }
// a free bend point of this run: an elbow where the run turns, nothing where it carries straight on
function settle(id, dirIn, dirOut){ const n=N(id); if(!n || !run || !run.fresh.has(id)) return;
  if(dirIn && dirOut && dirIn!==dirOut) n.k='el90'; else if(dirIn && dirOut && dirIn===dirOut){ n.k='jn'; } }
function runStart(id, port){ run={last:id, dir:null, fresh:new Set(), port: port||null}; pipeFrom=id; rubber=null; draw(); }
function runEnd(){ if(!run) return; run=null; pipeFrom=null; rubber=null; draw(); }
function runTo(id, noUndo, port){   // connect the run to a symbol (or a new tee) and finish
  const L=N(run.last), T=N(id); if(!L||!T||id===run.last){ runEnd(); return; }
  const r0 = (Math.abs(T.x-L.x)<1e-6) ? 'v' : (Math.abs(T.z-L.z)<1e-6) ? 'h' : null;
  const first = r0 || (E.routeOf({}, L, T)==='vh' ? 'v' : 'h');
  // carrying straight on from a free point of this run: the point is not needed, the pipe runs on to the target
  if(run.fresh.has(run.last) && run.dir && first===run.dir && r0){ const q=ST.pipes.find(p=>p.b===run.last); if(q && pipeIn(run.last).length===1){ if(!noUndo) pushUndo(); q.b=id; ST.nodes=ST.nodes.filter(n=>n.id!==run.last); runEnd(); changed(); return; } }
  if(!noUndo) pushUndo(); settle(run.last, run.dir, first); addPipe(run.last, id, true, run.fresh.has(run.last) ? undefined : run.port, port); runEnd(); }
function runClick(X,Y){   // a click on empty space: start a free run, or add the next straight run
  if(!run){ pushUndo(); const n=newNode('jn', wx(X), wz(Y)); ST.nodes.push(n); runStart(n.id); run.fresh.add(n.id); changed(); return; }
  const pt=runPoint(X,Y); if(pt.len<0.05) return; const L=N(run.last);
  // straight on from a free point of this run: just make the run longer
  if(run.fresh.has(run.last) && run.dir===pt.dir && pipeIn(run.last).length===1 && ST.pipes.some(q=>q.b===run.last)){
    const q=ST.pipes.find(p=>p.b===run.last), A=N(q.a), same = pt.dir==='h' ? Math.sign(pt.x-A.x)===Math.sign(L.x-A.x) : Math.sign(pt.z-A.z)===Math.sign(L.z-A.z);
    if(same){ pushUndo(); L.x=pt.x; L.z=pt.z; changed(); return; } }
  pushUndo(); const n=newNode('jn', pt.x, pt.z); n.x=pt.x; n.z=pt.z; ST.nodes.push(n); run.fresh.add(n.id);
  settle(run.last, run.dir, pt.dir); addPipe(run.last, n.id, true, run.fresh.has(run.last) ? undefined : run.port); run.port=null; run.last=n.id; run.dir=pt.dir; pipeFrom=n.id; draw(); }
function runPipe(X,Y){   // a click on a pipe: a tee there, to start from or to finish into
  const t=snapTarget(X,Y, 12); if(!t) return false; pushUndo(); const tee=newNode('tee',t.x,t.z); tee.x=t.x; tee.z=t.z; ST.nodes.push(tee); splitPipe(t.p, tee);
  if(run) runTo(tee.id, true); else { runStart(tee.id); changed(); } return true; }
function addPipe(a,b,noUndo,pa,pb){
  if(a===b) return; if(ST.pipes.some(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a))) return;
  const A=N(a), B=N(b); if(!A||!B) return;
  if(!noUndo) pushUndo();
  // flow runs from the end that is already fed (or is a source) to the other
  let from=a, to=b; const fedB = E.isSrc(B) || ST.pipes.some(p=>p.b===b);
  const fedA = E.isSrc(A) || ST.pipes.some(p=>p.b===a);
  if(!fedA && fedB){ from=b; to=a; }
  const p = {id:nid('p'), a:from, b:to}; if(ST.set.tsys) setSys(p, ST.set.tsys);
  const qa = from===a ? pa : pb, qb = from===a ? pb : pa; if(qa) p.pa=qa; if(qb) p.pb=qb;
  const F=N(from), T=N(to), inF=ST.pipes.filter(q=>q.b===from);
  if(F.k==='circ' || T.k==='circ' || (inF.length && inF.every(q=>q.ret || N(q.a).k==='circ'))){ p.ret=1; }
  p.mat = ST.set.tmat || matFor(p.ret ? 'hwr' : sysAt(from)); p.sz = p.ret && !ST.set.tmat ? 0 : nearSize(p.mat, ST.set.tbo);
  ST.pipes.push(p); sel = new Set([p.id]); changed();
}
function delSel(){
  if(!sel.size) return; pushUndo();
  const ids = new Set(sel);
  ST.nodes = ST.nodes.filter(n=>!ids.has(n.id));
  ST.pipes = ST.pipes.filter(p=>!ids.has(p.id) && N(p.a) && N(p.b));
  ST.levels = ST.levels.filter(l=>!ids.has(l.id));
  ST.zones = (ST.zones||[]).filter(z=>!ids.has(z.id));
  sel.clear(); changed();
}
let clip = null;
function copySel(){ const ns=ST.nodes.filter(n=>sel.has(n.id)); if(!ns.length) return null; const ids=new Set(ns.map(n=>n.id));
  return {nodes:JSON.parse(JSON.stringify(ns)), pipes:JSON.parse(JSON.stringify(ST.pipes.filter(p=>ids.has(p.a)&&ids.has(p.b))))}; }
function paste(c, dx=1, dz=0){
  if(!c) return; pushUndo(); const map={}; const nn=[];
  c.nodes.forEach(n=>{ const m=Object.assign({},n,{id:nid('n'), x:n.x+dx, z:n.z+dz}); map[n.id]=m.id; nn.push(m); ST.nodes.push(m); });
  c.pipes.forEach(p=>{ ST.pipes.push(Object.assign({},p,{id:nid('p'), a:map[p.a], b:map[p.b]})); });
  sel = new Set(nn.map(n=>n.id)); changed();
}
function duplicate(){ paste(copySel(), 1, 0); }
function rotate(){ const ns=ST.nodes.filter(n=>sel.has(n.id)); if(!ns.length) return; pushUndo(); ns.forEach(n=>n.rot=((n.rot||0)+90)%360); changed({keepProps:true}); }
function nudge(dx,dz){ const ns=ST.nodes.filter(n=>sel.has(n.id)), ls=ST.levels.filter(l=>sel.has(l.id)); if(!ns.length&&!ls.length) return; pushUndo();
  ns.forEach(n=>{ n.x=Math.round((n.x+dx)*1000)/1000; n.z=Math.round((n.z+dz)*1000)/1000; }); ls.forEach(l=>l.z=Math.round((l.z+dz)*1000)/1000); changed({keepProps:false}); }

/* ---------- view ---------- */
let needFit=false;
function fitView(all){   // all: the Fit button shows everything; opening a drawing keeps it readable and starts from the left
  if(!stage.clientWidth && !printFreeze) needFit=true;
  const W=printFreeze ? printFreeze.W : (stage.clientWidth||800), H=printFreeze ? printFreeze.H : (stage.clientHeight||500);
  const xs=ST.nodes.map(n=>n.x), zs=[...ST.nodes.map(n=>n.z), ...ST.levels.map(l=>l.z)];
  if(!xs.length){ view={k:34, px:90, py:H-80}; draw(); return; }
  const x0=Math.min(...xs), x1=Math.max(...xs), z0=Math.min(...zs), z1=Math.max(...zs);
  const mL = printFreeze ? 176 : 86, mR = W<600 ? 34 : 60, mT = 56, mB = 64;
  let k = Math.min((W-mL-mR)/Math.max(1,x1-x0), (H-mT-mB)/Math.max(1,z1-z0));
  k = Math.max(all===true ? 4 : (W<600 ? 17 : 8), Math.min(80, k));
  const cw = (x1-x0)*k, ch = (z1-z0)*k;
  view.k=k; view.px = mL + Math.max(0,(W-mL-mR-cw)/2) - x0*k; view.py = mT + Math.max(0,(H-mT-mB-ch)/2) + z1*k;
  if(ch > H-mT-mB) view.py = H - mB + z0*k;   // too tall at this zoom: show from the bottom (ground) up
  draw();
}
function zoomAt(X,Y,fac){ const k2=Math.max(4,Math.min(160,view.k*fac)); const x=wx(X), z=wz(Y); view.k=k2; view.px=X-x*k2; view.py=Y+z*k2; moving(); redraw(); }

/* ---------- pointer interaction ---------- */
const pts = new Map(); let drag = null, pinch = null;
function local(e){ const r=svg.getBoundingClientRect(); return {X:e.clientX-r.left, Y:e.clientY-r.top}; }
svg.addEventListener('pointerdown', e=>{
  if(e.button!==0 && e.pointerType==='mouse') return;
  const here = local(e);                       // read before focusing: focus must never move the page
  e.preventDefault(); const sy0 = scrollY, sx0 = scrollX;
  if(document.activeElement!==svg){ svg.focus({preventScroll:true}); if(scrollY!==sy0||scrollX!==sx0) scrollTo(sx0,sy0); }
  svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, here);
  if(pts.size===2){ const [a,b]=[...pts.values()]; pinch={d:Math.hypot(a.X-b.X,a.Y-b.Y), k:view.k, cx:(a.X+b.X)/2, cy:(a.Y+b.Y)/2, px:view.px, py:view.py}; drag=null; rubber=null; box=null; return; }
  const {X,Y} = here, touch = e.pointerType==='touch';
  // geometric hit test: nearest symbol, then pipe, then level line (generous on touch)
  // a zone's name tag or corner handle, hit exactly, wins over a nearby symbol
  const zt = (ST.zones||[]).slice().reverse().map(z=>({z,r:zRect(z)})).find(({z,r})=> (X>=r.x0 && X<=r.x0+zLabW(z) && Y>=r.y0-9 && Y<=r.y0+8) || (sel.has(z.id) && Math.abs(X-r.x1)<=8 && Math.abs(Y-r.y1)<=8));
  const hn = (zt && mode!=='pipe') ? null : nodeAt(X,Y, touch?26:19), hp = (hn||zt)?null:pipeAt(X,Y, touch?14:8);
  const hl = (hn||hp||zt)?null:ST.levels.find(l=>Math.abs(sy(l.z)-Y)<(touch?12:7) && X>52);
  // the zone whose tag or corner was hit wins, even when another zone's edge is within reach
  const hz = zt ? {z:zt.z, part:(sel.has(zt.z.id) && Math.abs(X-zt.r.x1)<=8 && Math.abs(Y-zt.r.y1)<=8) ? 'size' : 'body'} : (hn||hp||hl) ? null : zoneAt(X,Y, touch?12:7);
  const nId = hn&&hn.id, pId = hp&&hp.id, lId = hl&&hl.id;
  if(mode==='pipe'){
    if(e.shiftKey && nId && layOf(N(nId))){ cycleLayout(N(nId)); return; }
    const pq = portAt(X,Y, touch?14:9); const n = pq ? pq.n : (nId ? N(nId) : null);
    if(n){ drag={kind:'pipe', from:n.id, port: pq ? pq.q.id : null, X0:X, Y0:Y, moved:false}; rubber={x1:sx(n.x),y1:sy(n.z),x2:X,y2:Y}; return; }
    drag={kind:'pan', X0:X, Y0:Y, px:view.px, py:view.py, runClick:true, onPipe: !!pId}; return;
  }
  if(mode==='zone' && !nId){ box={x1:X,y1:Y,x2:X,y2:Y,zone:true}; drag={kind:'zdraw'}; return; }
  if(hz && !nId && !pId){ const z=hz.z; sel=new Set([z.id]); renderProps();
    const inside = ST.nodes.filter(n=>inZone(z,n));
    drag = hz.part==='size' ? {kind:'zsize', X0:X, Y0:Y, z, x1:z.x1, z0:z.z0, moved:false}
                            : {kind:'zmove', X0:X, Y0:Y, z, b:[z.x0,z.x1,z.z0,z.z1], start:new Map(inside.map(n=>[n.id,[n.x,n.z]])), moved:false};
    draw(); return; }
  if(mode==='level' && !nId){ pushUndo(); const l={id:nid('l'), z:snapZ(wz(Y)), lab:''}; ST.levels.push(l); sel=new Set([l.id]); changed(); return; }
  if(nId){
    if(e.shiftKey && !e.ctrlKey && !e.metaKey && layOf(N(nId))){ sel=new Set([nId]); cycleLayout(N(nId)); drag=null; return; }
    if(e.shiftKey||e.ctrlKey||e.metaKey){ sel.has(nId)?sel.delete(nId):sel.add(nId); renderProps(); draw(); drag=null; return; }
    if(!sel.has(nId)) { sel=new Set([nId]); renderProps(); }
    const n=N(nId); drag={kind:'move', X0:X, Y0:Y, anchor:n.id, ax:n.x, az:n.z, start:new Map(ST.nodes.filter(m=>sel.has(m.id)).map(m=>[m.id,[m.x,m.z]])), lv:new Map(ST.levels.filter(l=>sel.has(l.id)).map(l=>[l.id,l.z])), moved:false};
    draw(); return;
  }
  if(lId){ if(!(e.shiftKey||e.ctrlKey||e.metaKey)) sel=new Set([lId]); else sel.add(lId); renderProps(); const l=L(lId);
    drag={kind:'move', X0:X, Y0:Y, anchor:null, lz:l.z, start:new Map(ST.nodes.filter(m=>sel.has(m.id)).map(m=>[m.id,[m.x,m.z]])), lv:new Map(ST.levels.filter(q=>sel.has(q.id)).map(q=>[q.id,q.z])), moved:false}; draw(); return; }
  if(pId){ if(e.shiftKey||e.ctrlKey||e.metaKey){ sel.has(pId)?sel.delete(pId):sel.add(pId); } else sel=new Set([pId]); renderProps(); draw(); drag=null; return; }
  if(mode==='box' || e.shiftKey){ box={x1:X,y1:Y,x2:X,y2:Y,add:e.shiftKey}; drag={kind:'box'}; return; }
  drag={kind:'pan', X0:X, Y0:Y, px:view.px, py:view.py, moved:false, clear:true};
});
svg.addEventListener('pointermove', e=>{ if(mode!=='pipe' || !run || e.buttons) return; const {X,Y}=local(e), L=N(run.last); if(!L){ run=null; return; }
  const h=nodeAt(X,Y,20); let x2,y2; if(h && h.id!==run.last){ x2=sx(h.x); y2=sy(h.z); } else { const t=snapTarget(X,Y,10); if(t){ x2=sx(t.x); y2=sy(t.z); } else { const pt=runPoint(X,Y); x2=sx(pt.x); y2=sy(pt.z); } }
  rubber={x1:sx(L.x), y1:sy(L.z), x2, y2}; redraw(); });
svg.addEventListener('pointermove', e=>{
  if(!pts.has(e.pointerId)) return; pts.set(e.pointerId, local(e));
  if(pinch && pts.size>=2){ const [a,b]=[...pts.values()]; const d=Math.hypot(a.X-b.X,a.Y-b.Y); const k2=Math.max(4,Math.min(160,pinch.k*d/pinch.d));
    const cx=(a.X+b.X)/2, cy=(a.Y+b.Y)/2; const x=(pinch.cx-pinch.px)/pinch.k, z=-(pinch.cy-pinch.py)/pinch.k; view.k=k2; view.px=cx-x*k2; view.py=cy+z*k2; moving(); redraw(); return; }
  if(!drag) return; const {X,Y}=local(e); const dX=X-drag.X0, dY=Y-drag.Y0;
  if(!drag.moved && Math.hypot(dX,dY)<4) return;
  if(drag.kind==='pan'){ drag.moved=true; view.px=drag.px+dX; view.py=drag.py+dY; moving(); redraw(); return; }
  if(drag.kind==='pipe'){ drag.moved=true; rubber.x2=X; rubber.y2=Y; redraw(); return; }
  if(drag.kind==='box'||drag.kind==='zdraw'){ box.x2=X; box.y2=Y; moving(); redraw(); return; }
  if(drag.kind==='zmove'){ if(!drag.moved){ pushUndo(); drag.moved=true; } const z=drag.z;
    const dx=snapX(drag.b[0]+dX/view.k)-drag.b[0], dz=snapZ(drag.b[2]-dY/view.k)-drag.b[2];
    z.x0=drag.b[0]+dx; z.x1=drag.b[1]+dx; z.z0=drag.b[2]+dz; z.z1=drag.b[3]+dz;
    drag.start.forEach(([x,zz],id)=>{ const n=N(id); if(n){ n.x=Math.round((x+dx)*1000)/1000; n.z=Math.round((zz+dz)*1000)/1000; } });
    resolve(); scheduleLive(); return; }
  if(drag.kind==='zsize'){ if(!drag.moved){ pushUndo(); drag.moved=true; } const z=drag.z;
    z.x1=Math.max(z.x0+0.5, snapX(drag.x1+dX/view.k)); z.z0=Math.min(z.z1-0.5, snapZ(drag.z0-dY/view.k)); redraw(); return; }
  if(drag.kind==='move'){
    if(!drag.moved){ pushUndo(); drag.moved=true; }
    let ddx=dX/view.k, ddz=-dY/view.k;
    if(drag.anchor){ const nx=snapX(drag.ax+ddx), nz=snapZ(drag.az+ddz); ddx=nx-drag.ax; ddz=nz-drag.az; }
    else if(drag.lz!=null){ ddz=snapZ(drag.lz+ddz)-drag.lz; ddx=0; }
    drag.start.forEach(([x,z],id)=>{ const n=N(id); n.x=Math.round((x+ddx)*1000)/1000; n.z=Math.round((z+ddz)*1000)/1000; });
    dropHint = null;
    if(drag.anchor && drag.start.size===1){ const n=N(drag.anchor); if(!E.isSrc(n) && !ST.pipes.some(p=>p.a===n.id||p.b===n.id)){ const t=snapTarget(X,Y,e.pointerType==='touch'?26:18,n.id); if(t){ dropHint=t; n.x=t.x; n.z=t.z; } } }
    drag.lv.forEach((z,id)=>{ const l=L(id); l.z=Math.round((z+ddz)*1000)/1000; });
    resolve(); scheduleLive(); return;
  }
});
let liveT=0, liveCost=0; function scheduleLive(){ if(liveT) return; liveT=setTimeout(()=>{ liveT=0; const t0=performance.now(); renderResults(); refreshRO(); liveCost=performance.now()-t0; const zi=$('wq_z'), xi=$('wq_x'); const n=sel.size===1&&N([...sel][0]); if(n&&zi&&document.activeElement!==zi){ zi.value=toU('wq_z',Math.round(n.z*1000)/1000); } if(n&&xi&&document.activeElement!==xi){ xi.value=toU('wq_x',Math.round(n.x*1000)/1000); } }, Math.max(60, Math.min(1500, 4*liveCost))); }   // big drawings: the panel refreshes less often so dragging stays smooth
function endPointer(e){
  pts.delete(e.pointerId); if(pts.size<2) pinch=null;
  if(!drag) return; const d=drag; drag=null; const {X,Y}=local(e);
  if(d.kind==='pipe'){ rubber=null; const tq=portAt(X,Y,e.pointerType==='touch'?14:9), tgt = tq ? tq.n : nodeAt(X,Y,20);
    if(d.moved){ if(tgt && tgt.id!==d.from) addPipe(d.from,tgt.id,false,d.port,tq?tq.q.id:undefined); else draw(); runEnd(); }   // drag from one symbol to another: one pipe
    else if(run && run.last!==d.from) runTo(d.from, false, d.port);       // a run reaching a symbol connects to it and ends
    else if(run && run.last===d.from) runEnd();
    else runStart(d.from, d.port);
    return; }
  if(d.kind==='box'){ const x0=Math.min(box.x1,box.x2), x1=Math.max(box.x1,box.x2), y0=Math.min(box.y1,box.y2), y1=Math.max(box.y1,box.y2);
    const hit = ST.nodes.filter(n=>{ const X=sx(n.x), Y=sy(n.z); return X>=x0&&X<=x1&&Y>=y0&&Y<=y1; }).map(n=>n.id);
    const hp = ST.pipes.filter(p=>hit.includes(p.a)&&hit.includes(p.b)).map(p=>p.id);
    if(!box.add) sel=new Set(); [...hit,...hp].forEach(i=>sel.add(i)); box=null; renderProps(); draw(); return; }
  if(d.kind==='zdraw'){ const b=box; box=null; if(Math.abs(b.x2-b.x1)>12 && Math.abs(b.y2-b.y1)>12) addZone(wx(b.x1),wz(b.y1),wx(b.x2),wz(b.y2)); else draw(); return; }
  if(d.kind==='zmove'||d.kind==='zsize'){ if(d.moved) changed(); return; }
  if(d.kind==='pan' && d.runClick && !d.moved && mode==='pipe'){ if(!(d.onPipe && runPipe(X,Y))) runClick(X,Y); return; }
  if(d.kind==='pan'){ if(!d.moved && d.clear){ if(sel.size){ sel.clear(); renderProps(); } pipeFrom=null; draw(); } return; }
  if(d.kind==='move' && d.moved){ if(dropHint && d.anchor){ const n=N(d.anchor), t=dropHint; dropHint=null; if(n && P(t.p.id)) insertAt(n, t); } dropHint=null; changed(); }
}
svg.addEventListener('pointerup', endPointer); svg.addEventListener('pointercancel', endPointer);
svg.addEventListener('wheel', e=>{ if(!(e.ctrlKey||e.metaKey)) return; e.preventDefault(); const {X,Y}=local(e); zoomAt(X,Y, Math.exp(-e.deltaY*0.0022)); }, {passive:false});
svg.addEventListener('dblclick', e=>{ if(mode==='pipe'){ runEnd(); return; } const t=e.target.closest('[data-n],[data-l]'); if(t){ editLabel(t.dataset.n||t.dataset.l); return; } const {X,Y}=local(e); const hz=zoneAt(X,Y,8); if(hz){ sel=new Set([hz.z.id]); renderProps(); draw(); const i=$('wq_zlab'); if(i){ i.focus(); i.select(); } } });
function editLabel(id){
  const n=N(id), l=L(id); if(!n&&!l) return; const inp=document.createElement('input'); inp.className='lbl'; inp.value=(n?n.lab:l.lab)||''; inp.placeholder=n?defName(n):tr('lvl'); inp.maxLength=60; inp.setAttribute('aria-label',tr('label'));
  const X = n ? sx(n.x) : 160, Y = n ? sy(n.z)+20 : sy(l.z)-26; inp.style.left=X+'px'; inp.style.top=Y+'px'; stage.appendChild(inp); inp.focus(); inp.select();
  let done=false; const fin=ok=>{ if(done) return; done=true; if(ok){ pushUndo(); const v=inp.value.trim().slice(0,60); if(n){ if(v) n.lab=v; else delete n.lab; } else l.lab=v; } inp.remove(); changed(); svg.focus({preventScroll:true}); };
  inp.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); fin(true); } if(e.key==='Escape'){ e.preventDefault(); fin(false); } e.stopPropagation(); };
  inp.onblur=()=>fin(true);
}
new ResizeObserver(()=>{ if(printFreeze) return; if(needFit && stage.clientWidth){ needFit=false; fitView(); } else redraw(); }).observe(stage);

/* keyboard: only while the drawing or the editor has focus */
host.addEventListener('keydown', e=>{
  const tag=(e.target.tagName||''); if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA') return;
  const k=e.key, mod=e.ctrlKey||e.metaKey;
  if(mod && k.toLowerCase()==='z' && !e.shiftKey){ e.preventDefault(); undo(); return; }
  if(mod && (k.toLowerCase()==='y' || (k.toLowerCase()==='z'&&e.shiftKey))){ e.preventDefault(); redo(); return; }
  if(mod && k.toLowerCase()==='s'){ e.preventDefault(); saveFile(); return; }
  if(mod && k.toLowerCase()==='d'){ e.preventDefault(); duplicate(); return; }
  if(mod && k.toLowerCase()==='c'){ clip=copySel(); return; }
  if(mod && k.toLowerCase()==='v'){ e.preventDefault(); paste(clip,1,0); return; }
  if(mod && k.toLowerCase()==='a'){ e.preventDefault(); sel=new Set([...ST.nodes.map(n=>n.id),...ST.pipes.map(p=>p.id)]); renderProps(); draw(); return; }
  if(mod) return;
  if(k==='Delete'||k==='Backspace'){ e.preventDefault(); delSel(); return; }
  if(k==='Escape' && run){ runEnd(); return; }
  if(k==='Escape' && $('wp').classList.contains('wpfull') && !$('wp_print') && !sel.size && mode==='sel'){ setFull(false); return; }
  if(k==='Escape'){ sel.clear(); pipeFrom=null; setMode('sel'); renderProps(); draw(); return; }
  const st = e.shiftKey?1:(snap?0.25:0.05), stz = e.shiftKey?1:(snap?0.05:0.01);
  if(k==='ArrowLeft'){ e.preventDefault(); nudge(-st,0); return; } if(k==='ArrowRight'){ e.preventDefault(); nudge(st,0); return; }
  if(k==='ArrowUp'){ e.preventDefault(); nudge(0,stz); return; } if(k==='ArrowDown'){ e.preventDefault(); nudge(0,-stz); return; }
  if(k==='r'||k==='R'){ rotate(); return; } if(k==='m'||k==='M'){ flipSel(); return; } if(k==='p'||k==='P'){ setMode('pipe'); return; } if(k==='v'||k==='V'){ setMode('sel'); return; }
  if(k==='f'||k==='F'){ fitView(true); return; } if(k==='+'||k==='='){ zoomAt(stage.clientWidth/2,stage.clientHeight/2,1.2); return; } if(k==='-'){ zoomAt(stage.clientWidth/2,stage.clientHeight/2,1/1.2); return; }
  if(k==='F2' && sel.size===1){ e.preventDefault(); editLabel([...sel][0]); }
});

/* ---------- palette: tap to add, or drag onto the drawing ---------- */
// symbol search: every word must match the name, abbreviation, other names or Arabic; Enter adds the first match, Esc clears
const psr = $('wp_psrch');
function palFilter(){ const q = normS(psr.value).split(' ').filter(Boolean); let first=null, any=false;
  host.querySelectorAll('.wppal .pl').forEach(pl=>{ let vis=0;
    pl.querySelectorAll('.pi').forEach(b=>{ const s=' '+b.dataset.s+' '; const ok = !q.length || q.every(w=> s.includes(' '+w) ); b.hidden=!ok; b.classList.remove('hit'); if(ok){ vis++; if(!first) first=b; } });
    pl.hidden = !vis; const h=pl.previousElementSibling; if(h && h.tagName==='H4') h.hidden = !vis; if(vis) any=true; });
  if(q.length && first) first.classList.add('hit'); $('wp_pnone').hidden = any; return first; }
psr.addEventListener('input', palFilter);
psr.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); const f=palFilter(); if(f && psr.value.trim()){ const W=stage.clientWidth, H=stage.clientHeight; addNode(f.dataset.k, wx(W/2)+((ST.seq%5)-2)*0.5, wz(H/2), JSON.parse(f.dataset.x||'{}')); } }
  else if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); psr.value=''; palFilter(); psr.blur(); } });
document.addEventListener('keydown', e=>{ if(e.key==='/' && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||'') && host.offsetParent){ e.preventDefault(); psr.focus(); psr.select(); } });
host.querySelectorAll('.pi').forEach(b=>{
  const k=b.dataset.k, x=JSON.parse(b.dataset.x||'{}');
  let st=null, ghost=null;
  b.addEventListener('pointerdown', e=>{ if(e.button!==0&&e.pointerType==='mouse') return; st={X:e.clientX,Y:e.clientY,moved:false}; b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove', e=>{ if(!st) return; if(!st.moved && Math.hypot(e.clientX-st.X,e.clientY-st.Y)<6) return;
    if(!st.moved){ st.moved=true; ghost=document.createElement('div'); ghost.className='ghost'; ghost.innerHTML=iconFor(k,x); host.appendChild(ghost); }
    ghost.style.left=e.clientX+'px'; ghost.style.top=e.clientY+'px';
    const r=svg.getBoundingClientRect(), inside = e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
    const t = inside && !(E.TYPES[k]||{}).src ? snapTarget(e.clientX-r.left, e.clientY-r.top, e.pointerType==='touch'?26:18) : null;
    if((t&&t.p.id)!==(dropHint&&dropHint.p.id) || (t&&dropHint&&(t.x!==dropHint.x||t.z!==dropHint.z)) || (!t)!==(!dropHint)){ dropHint=t; redraw(); } });
  const end = e=>{ if(!st) return; const s=st; st=null; if(ghost){ ghost.remove(); ghost=null; } const hint=dropHint; if(dropHint){ dropHint=null; redraw(); }
    if(!s.moved){ if(e.type==='pointerup'){ const W=stage.clientWidth, H=stage.clientHeight; addNode(k, wx(W/2)+((ST.seq%5)-2)*0.5, wz(H/2), x); } return; }
    if(e.type!=='pointerup') return;
    const r=svg.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) return;
    addNode(k, wx(e.clientX-r.left), wz(e.clientY-r.top), x, hint || null); };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  b.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); const W=stage.clientWidth, H=stage.clientHeight; addNode(k, wx(W/2), wz(H/2), x); } });
  b.addEventListener('click', e=>e.preventDefault());
});

/* ---------- toolbar ---------- */
function setMode(m){ mode=m; pipeFrom=null; run=null; rubber=null; if($('wp_cvh')) $('wp_cvh').textContent = tr(m==='pipe'?'runHint':'canvasHint'); ['sel','pipe','level','box','zone'].forEach(x=>$('wm_'+x).setAttribute('aria-pressed',String(x===m))); stage.className='stage m-'+m; syncPbar(); draw(); }
$('wb_sys').onchange=e=>{ ST.set.tsys=e.target.value; save(); };
$('wb_mat').onchange=e=>{ ST.set.tmat=e.target.value; syncPbar(); save(); };
$('wb_sz').onchange=e=>{ const s=ST.set; s.tbo=E.bore({mat:s.tmat||s.matc, sz:+e.target.value|0}); save(); };
['sel','pipe','level','box','zone'].forEach(m=>$('wm_'+m).onclick=()=>setMode(m));
$('wa_undo').onclick=undo; $('wa_redo').onclick=redo; $('wa_del').onclick=delSel; $('wa_dup').onclick=duplicate; $('wa_rot').onclick=rotate;
$('wa_fit').onclick=()=>fitView(true);
// full screen workspace: the editor fills the window (symbols, drawing, properties); the button or Esc returns to the page
function setFull(on){ const w=$('wp'); w.classList.toggle('wpfull', on); document.documentElement.classList.toggle('wpfull-on', on); $('wa_full').setAttribute('aria-pressed', String(on)); needFit=false; requestAnimationFrame(()=>{ fitView(true); }); }
$('wa_full').onclick=()=>setFull(!$('wp').classList.contains('wpfull')); $('wa_zin').onclick=()=>zoomAt(stage.clientWidth/2,stage.clientHeight/2,1.25); $('wa_zout').onclick=()=>zoomAt(stage.clientWidth/2,stage.clientHeight/2,0.8);
$('wa_snap').onclick=()=>{ snap=!snap; $('wa_snap').setAttribute('aria-pressed',String(snap)); };
$('wa_size').onclick=()=>{ pushUndo(); const S=E.autosize(ST); ST.pipes.forEach(p=>{ const q=S.pipes.find(x=>x.id===p.id); if(q) p.sz=q.sz; }); changed(); toast(tr('sized')); };
['p','s','lab','col','mk'].forEach(k=>$('wt_'+k).onchange=e=>{ show[k]=e.target.checked; draw(); });
function toast(m){ const t=$('toast'); if(!t) return; t.textContent=m; t.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove('on'),2600); }

/* ---------- examples (true scale, metres) ---------- */
function B(){ let s=1; const nodes=[], pipes=[], levels=[], zones=[];
  const n=(k,x,z,o)=>{ const m=Object.assign({id:'n'+(s++),k,x,z}, JSON.parse(JSON.stringify(E.DEF[k]||{})), o||{}); nodes.push(m); return m.id; };
  const p=(a,b,mat,sz,o)=>{ pipes.push(Object.assign({id:'p'+(s++),a,b,mat,sz},o||{})); };
  const lv=(z,lab)=>levels.push({id:'l'+(s++),z,lab});
  const zn=(x0,z0,x1,z1,lab)=>zones.push({id:'z'+(s++),x0,z0,x1,z1,lab});
  return {n,p,lv,zn,out:set=>({set:Object.assign(SET0(),set||{}),nodes,pipes,levels,zones,seq:s})}; }
const FL = i => i===0?tr('gfL'):tr('floorL')+' '+i;
// a fixture branch as it is installed: the pipe runs past the fixtures at z+0.3, a tee and a short pipe up to each one;
// the branch runs 0.3 m below the floor (in the slab or the ceiling space below) and turns up into the last fixture. list: [ft, label, x, height above the floor, connection]
function branch(b, from, z, list, mat, sz, szd){ let prev=from; const out={}, zb=z-0.3;   // the branch runs 0.3 m below the floor
  list.forEach(([ft,lab,x,h,conn],i)=>{ const o={ft,lab}; if(conn) o.conn=conn; const f=b.n('fix',x,z+(h??0.3),o); out[lab]=f;
    if(i===list.length-1) b.p(prev,f,mat,szd,{r:'hv'});      // the last fixture: the branch turns up into it
    else { const t=b.n('tee', conn==='mix' ? x+0.8 : x, zb); b.p(prev,t,mat,sz); b.p(t,f,mat,szd); prev=t; } });   // a mixer's cold tee sits just to its right
  return out; }
const EX = {
  1:()=>{ const b=B(); const H=3.2;
    const m=b.n('main',0,-1.2,{lab:tr('nm_main'),p:350,ps:500}), cv=b.n('gate',1.4,-0.3), mt=b.n('meter',3,-0.3,{lab:tr('nm_meter')}), g=b.n('ball',6,-0.3);
    b.p(m,cv,'pe',2); b.p(cv,mt,'cu',2); b.p(mt,g,'cu',2); const d0=b.n('tee',7.5,-0.3), dv=b.n('drain',7.5,-0.9); b.p(g,d0,'cu',2); b.p(d0,dv,'cu',0); let prev=d0;
    for(let i=0;i<3;i++){ const z=i*H; b.lv(z,FL(i)); const t=b.n('tee',9,z-0.3); b.p(prev,t,'cu',2); prev=t;
      const fv=b.n('ball',10.5,z-0.3); b.p(t,fv,'cu',1);   // a valve on each floor branch
      branch(b, fv, z, [['lav','LAV '+(i+1),12.5,0.9],['shr','SHR '+(i+1),15.5,1.2],['ks','KS '+(i+1),18.5,0.9],['wc','WC '+(i+1),21.5]], 'cu', 1, 0); }
    b.lv(3*H,tr('roofL')); return b.out(); },
  2:()=>{ const b=B(); const H=3.2;
    const m=b.n('main',0,-1.2,{lab:tr('nm_main'),p:200,ps:300}), cv=b.n('gate',1.4,-0.3), mt=b.n('meter',3,-0.3,{lab:tr('nm_meter')}), rp=b.n('bfp',6,-0.3,{lab:tr('nm_bfp')}), pu=b.n('pump',9,-0.3,{lab:tr('nm_pump'),role:'boost',nt:2,np:1,mode:'out',out:550});
    b.p(m,cv,'pe',4); b.p(cv,mt,'cu',5); b.p(mt,rp,'cu',5); b.p(rp,pu,'cu',5); const vt=b.n('tee',9.9,-0.3), vv=b.n('ball',9.9,0.6), ves=b.n('ptank',9.9,1.6,{lab:tr('nm_ptank'),vol:60});   // pressure vessel after the pumps
    const pv=b.n('ball',10.6,-0.3), d0=b.n('tee',11.3,-0.3), dv=b.n('drain',11.3,-0.9);
    b.p(pu,vt,'cu',5); b.p(vt,vv,'cu',1); b.p(vv,ves,'cu',1); b.p(vt,pv,'cu',5); b.p(pv,d0,'cu',5); b.p(d0,dv,'cu',0); let prev=d0;
    for(let i=0;i<7;i++){ const z=i*H; b.lv(z,FL(i)); const t=b.n('tee',12,z-0.3); b.p(prev,t,'cu',i<3?5:4); prev=t;
      let bs;   // floors 0 to 3: a valve and a PRV on the floor branch; above: a valve
      if(i<4){ const iv=b.n('ball',13.6,z-0.3), v=b.n('prv',15,z-0.3,{lab:tr('nm_prv')+' '+i,set:350}), ov=b.n('ball',16.4,z-0.3); b.p(t,iv,'cu',2); b.p(iv,v,'cu',2); b.p(v,ov,'cu',2); bs=ov; } else { const fv=b.n('ball',13.6,z-0.3); b.p(t,fv,'cu',2); bs=fv; }
      branch(b, bs, z, [['lav','LAV',18,0.9],['shr','SHR',21,1.2],['wc','WC',24]], 'cu', 1, 0); }
    const av=b.n('aav',12,6*H+0.9); b.p(prev,av,'cu',0);   // air vent at the top of the pumped riser
    b.lv(7*H,tr('roofL')); return b.out(); },
  3:()=>{ const b=B(); const H=3.2, top=8*H;
    const m=b.n('main',0,-1.2,{lab:tr('nm_main'),p:150,ps:250}), cv=b.n('gate',1.4,0.3), mt=b.n('meter',3,0.3,{lab:tr('nm_meter')}), mv=b.n('ball',4.2,0.3), btv=b.n('gate',8.45,0.3), bt=b.n('tank',6,0.4,{lab:tr('nm_break'),th:1.6,lw:0.6,hw:1.4,tl:3,tw:2}), pu=b.n('pump',9,0.3,{lab:tr('nm_pump'),role:'lift',nt:2,np:1,mode:'head',head:38});
    const rt=b.n('tank',9,top+0.6,{lab:tr('nm_roof'),th:2.2,lw:0.5,hw:1.9,tl:3,tw:2.5});
    // curb valve, meter, valve on the tank supply; valves on both sides of the transfer pumps
    b.p(m,cv,'pe',4); b.p(cv,mt,'cu',3); b.p(mt,mv,'cu',3); b.p(mv,bt,'cu',3,{q:1.0}); const bdt=b.n('tee',7.9,0.4), bdv=b.n('drain',7.9,-0.3); b.p(bt,bdt,'cu',5); b.p(bdt,bdv,'cu',1); b.p(bdt,btv,'cu',5); /* drain valve off the tank outlet */ b.p(btv,pu,'cu',5);
    const d0=b.n('tee',9,1.3), dv=b.n('drain',10,1.3), pv=b.n('gate',9,2.4); b.p(pu,d0,'cu',4); b.p(d0,dv,'cu',0); b.p(d0,pv,'cu',4); b.p(pv,rt,'cu',4,{q:2.0});
    const o=b.n('gate',12,top+0.6,{lab:tr('nm_riser')}), rdt=b.n('tee',10.9,top+0.6), rdv=b.n('drain',10.9,top+0.1); b.p(rt,rdt,'cu',5); b.p(rdt,rdv,'cu',1); b.p(rdt,o,'cu',5);
    const bp=b.n('pump',15,Math.round((top-1.2)*1000)/1000,{role:'boost',nt:2,np:1,mode:'out',out:250}), bpv=b.n('ball',16.5,Math.round((top-1.2)*1000)/1000); b.p(o,bp,'cu',3);
    // pressure vessel on the booster discharge
    const zb=Math.round((top-1.2)*1000)/1000, bvt=b.n('tee',15.8,zb), bvv=b.n('ball',15.8,zb+0.8), bves=b.n('ptank',15.8,zb+1.7,{lab:tr('nm_ptank'),vol:40});
    b.p(bp,bvt,'cu',3); b.p(bvt,bvv,'cu',1); b.p(bvv,bves,'cu',1); b.p(bvt,bpv,'cu',3);
    let prev=bpv;
    for(let i=7;i>=4;i--){ const z=i*H; const t=b.n('tee',18,z-0.3); b.p(prev,t,'cu',3); prev=t; if(i===4){ const dd=b.n('drain',18,z-0.9); b.p(t,dd,'cu',0); } const fv=b.n('ball',19.5,z-0.3); b.p(t,fv,'cu',1); branch(b, fv, z, [['shr','SHR',21.5,1.2],['wc','WC',24.5]], 'cu', 1, 0); }
    prev=o;
    for(let i=3;i>=1;i--){ const z=i*H; const t=b.n('tee',12,z-0.3); b.p(prev,t,'cu',4); prev=t; if(i===1){ const dd=b.n('drain',12,z-0.9); b.p(t,dd,'cu',0); } const fv=b.n('ball',13.5,z-0.3); b.p(t,fv,'cu',1); branch(b, fv, z, [['lav','LAV',15,0.9],['shr','SHR',18,1.2],['wc','WC',21]], 'cu', 1, 0); }
    for(let i=0;i<=8;i++) b.lv(i*H, i===8?tr('roofL'):FL(i));
    return E.autosize(b.out()); },
  4:()=>{ const b=B();
    const m=b.n('main',0,-0.8,{lab:tr('nm_main'),p:300,ps:420}), cv=b.n('gate',1.2,-0.3), mt=b.n('meter',2.5,-0.3,{lab:tr('nm_meter')}), g=b.n('ball',5,-0.3), t=b.n('tee',7.5,-0.3);
    b.p(m,cv,'pe',1); b.p(cv,mt,'pe',1); b.p(mt,g,'ppr',2); b.p(g,t,'ppr',2);
    const F4 = branch(b, t, 0, [['lav','LAV',13.5,0.9,'mix'],['ks','KS',16.5,0.9,'mix'],['shr','SHR',19.5,1.2,'mix'],['wc','WC',22]], 'ppr', 1, 0);
    const lc=F4.LAV, kc=F4.KS, sc=F4.SHR;
    // water heater beside the wet area (IPC 607.2: hot outlets within 15.2 m), valve on its cold supply, T&P valve (IPC 504.4)
    const h=b.n('heat',11.5,2.5,{lab:tr('nm_heat'),hsub:'boiler'}), rl=b.n('relief',11.5,3.6,{lab:tr('nm_relief')});
    const hv=b.n('ball',9.5,2.5); b.p(t,hv,'ppr',1,{r:'vh'}); b.p(hv,h,'ppr',1); b.p(h,rl,'ppr',0);
    // hot header: a tee above each mixer drops into the same fixture as its cold pipe
    const t1=b.n('tee',12.7,2.5), t2=b.n('tee',15.7,2.5), t3=b.n('tee',18.7,2.5), ah=b.n('aav',21,2.5,{lab:tr('nm_aav')});
    b.p(h,t1,'ppr',1); b.p(t1,t2,'ppr',0); b.p(t2,t3,'ppr',0); b.p(t3,ah,'ppr',0);
    b.p(t1,lc,'ppr',0); b.p(t2,kc,'ppr',0); b.p(t3,sc,'ppr',0);
    b.lv(0,tr('gfL')); b.lv(3.2,tr('roofL')); return E.autosize(b.out({}));
  },
  6:()=>{ const b=B(); const H=3.2, F=4;   // a ring main: two risers joined at the bottom and at the top, so either can be shut
    const m=b.n('main',0,-1.2,{lab:tr('nm_main'),p:380,ps:550}), g0=b.n('gate',1.4,-0.3), mt=b.n('meter',3,-0.3,{lab:tr('nm_meter'),msz:4}), g1=b.n('ball',4.6,-0.3), e=b.n('tee',6,-0.3);
    b.p(m,g0,'pe',2); b.p(g0,mt,'cu',2); b.p(mt,g1,'cu',2); b.p(g1,e,'cu',2);
    const riser=(x,from,list)=>{ let prev=from; for(let i=0;i<F;i++){ const z=i*H, t=b.n('tee',x,z-0.3), v=b.n('ball',x+1.4,z-0.3); b.p(prev,t,'cu',2); b.p(t,v,'cu',1); branch(b, v, z, list.map(([ft,lab,dx,h])=>[ft,lab+' '+(i+1),x+dx,h]), 'cu', 1, 0); prev=t; } return prev; };
    const v1=b.n('ball',7.1,-0.3), ta=b.n('tee',8.1,-0.3), dra=b.n('drain',8.1,-0.9); b.p(e,v1,'cu',2); b.p(v1,ta,'cu',2); b.p(ta,dra,'cu',0); const a=riser(9,ta,[['lav','LAV A',4,0.9],['wc','WC A',6.6]]);
    const v2=b.n('ball',13,-1.8), d2=b.n('tee',20,-1.8), dr=b.n('drain',20,-2.4), v3=b.n('ball',20,-1.0), de=b.n('tee',6,-1.8), dd=b.n('drain',6,-2.4); b.p(e,de,'cu',2); b.p(de,dd,'cu',0); b.p(de,v2,'cu',2); b.p(v2,d2,'cu',2); b.p(d2,dr,'cu',0); b.p(d2,v3,'cu',2);
    const c=riser(20,v3,[['shr','SHR B',4,1.2],['wc','WC B',6.6]]);
    const zt=F*H-0.4, t1=b.n('tee',9,zt), av=b.n('aav',9,zt+0.8), vt=b.n('ball',14.5,zt); b.p(a,t1,'cu',2); b.p(t1,av,'cu',0); b.p(t1,vt,'cu',2); b.p(vt,c,'cu',2,{r:'hv'});
    for(let i=0;i<F;i++) b.lv(i*H,FL(i)); b.lv(F*H,tr('roofL')); return E.autosize(b.out()); },
  5:()=>{ const b=B(); const H=3.2, HB=2.2;   // HB: height of the hot branches above each floor
    // service: curb valve, meter, RPZ, PRV station (strainer, PRV, valve)
    const m=b.n('main',0,-1.2,{lab:tr('nm_main'),p:600,ps:750}), cv=b.n('gate',1.3,0.3), mt=b.n('meter',3,0.3,{lab:tr('nm_meter'),msz:3}), bf=b.n('bfp',5,0.3,{lab:tr('nm_bfp')}),
          sr=b.n('strn',7,0.3,{lab:tr('nm_strn'),qr:2.5}), pv=b.n('prv',9,0.3,{lab:tr('nm_prv'),set:400,qr:2.5}), av0=b.n('ball',10.8,0.3);
    const T0=b.n('tee',12.5,0.3), xt=b.n('xtank',12.5,1.6,{lab:tr('nm_xtank'),cap:12}), tx=b.n('tee',15,0.3);
    b.p(m,cv,'pe',4); b.p(cv,mt,'cu',4); b.p(mt,bf,'cu',4); b.p(bf,sr,'cu',4); b.p(sr,pv,'cu',4); b.p(pv,av0,'cu',4); b.p(av0,T0,'cu',4); b.p(T0,xt,'cu',0); b.p(T0,tx,'cu',4);
    // water heater with a valve on its cold supply (IPC 606.1) and its T&P valve
    const hv=b.n('ball',15,1.25), ht=b.n('heat',15,HB,{lab:tr('nm_heat'),hsub:'boiler',ht:60,vol:300}), rl=b.n('relief',13.5,HB+1.1,{lab:tr('nm_relief')});
    b.p(tx,hv,'cu',2); b.p(hv,ht,'cu',2); b.p(ht,rl,'cu',0);
    const cs=[], hs=[];
    for(let i=0;i<3;i++){ const z=i*H; b.lv(z,FL(i)); cs.push(b.n('tee',22,z-0.3)); hs.push(b.n('tee',19,z+HB)); }
    // cold riser: valve and drain at its base, air vent at its top
    const cv1=b.n('ball',17.6,0.3), dc=b.n('tee',20.5,-0.3), dvc=b.n('drain',20.5,-0.9);
    b.p(tx,cv1,'cu',3); b.p(cv1,dc,'cu',3); b.p(dc,dvc,'cu',0); b.p(dc,cs[0],'cu',3); b.p(cs[0],cs[1],'cu',3); b.p(cs[1],cs[2],'cu',2);
    const avc=b.n('aav',22,2*H+0.9); b.p(cs[2],avc,'cu',0);
    // hot riser: valve and drain at its base
    const hv1=b.n('ball',16.3,HB), dh=b.n('tee',17.6,HB), dvh=b.n('drain',17.6,HB-0.6);
    b.p(ht,hv1,'cu',3); b.p(hv1,dh,'cu',3); b.p(dh,dvh,'cu',0); b.p(dh,hs[0],'cu',3); b.p(hs[0],hs[1],'cu',3); b.p(hs[1],hs[2],'cu',2);
    // each bathroom is a dwelling unit: a valve on the cold and on the hot supply where they enter it
    for(let i=0;i<3;i++){ const z=i*H;
      // LAV and SHR are mixers: a cold pipe rises from the cold branch and a tempered pipe drops from the TMV branch into each
      const ct=b.n('tee',23.8,z-0.3), cz=b.n('ball',26,z-0.3), c1=b.n('tee',30.0,z-0.3), c2=b.n('tee',32.8,z-0.3), w=b.n('fix',34.6,z+0.3,{ft:'wc',lab:'WC'});
      b.p(cs[i],ct,'cu',1); b.p(ct,cz,'cu',1); b.p(cz,c1,'cu',1); b.p(c1,c2,'cu',1); b.p(c2,w,'cu',0,{r:'hv'});
      const v=b.n('tmv',23.8,z+HB,{lab:tr('nm_tmv')}), hz=b.n('ball',26,z+HB), w1=b.n('tee',28.4,z+HB), w2=b.n('tee',31.2,z+HB);
      const l=b.n('fix',29.2,z+0.9,{ft:'lav',lab:'LAV',conn:'mix'}), sh=b.n('fix',32,z+1.2,{ft:'shr',lab:'SHR',conn:'mix'});
      b.p(hs[i],v,'cu',1); b.p(ct,v,'cu',1); b.p(v,hz,'cu',1); b.p(hz,w1,'cu',1); b.p(w1,w2,'cu',0);
      b.p(c1,l,'cu',0); b.p(c2,sh,'cu',0); b.p(w1,l,'cu',0); b.p(w2,sh,'cu',0);
      b.zn(27.6, z-0.45, 36.0, z+2.6, 'BATH-'+(i+1)); }
    // top of the hot riser: tee with an air vent; return: balancing valve, circulating pump, check valve
    const J=b.n('tee',19,2*H+HB+0.7), av=b.n('aav',19,2*H+HB+1.3), bv=b.n('balv',15,2*H+HB+0.7,{lab:tr('nm_balv')}), cp=b.n('circ',15,6.0,{lab:tr('nm_circ')}), ck=b.n('check',15,4.3);
    b.p(hs[2],J,'cu',1); b.p(J,av,'cu',0); b.p(J,bv,'cu',0,{ret:1}); b.p(bv,cp,'cu',0,{ret:1}); b.p(cp,ck,'cu',0,{ret:1}); b.p(ck,ht,'cu',0,{ret:1});
    b.lv(3*H,tr('roofL')); const o=E.autosize(b.out({th:60}));
    o.pipes.forEach(p=>{ if(p.ret) p.sz=0; }); return o;
  }
};

/* ---------- state in the link, projects, reset ---------- */
const b64u = buf=>{ let s=''; const a=new Uint8Array(buf); for(let i=0;i<a.length;i+=0x8000) s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
const unb64u = s=>{ s=s.replace(/-/g,'+').replace(/_/g,'/'); while(s.length%4) s+='='; const b=atob(s); const a=new Uint8Array(b.length); for(let i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; };
let HASH = '';
async function enc(){ const txt=snapshot(); if(typeof CompressionStream==='undefined') return 'j'+b64u(new TextEncoder().encode(txt));
  const cs=new Blob([txt]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z'+b64u(await new Response(cs).arrayBuffer()); }
async function dec(s){ if(!s||s.length>400000) return null; const kind=s[0], data=unb64u(s.slice(1)); let txt;
  if(kind==='z'){ const rd=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts=[]; let n=0;
    for(;;){ const {done,value}=await rd.read(); if(done) break; n+=value.length; if(n>3e6){ try{ rd.cancel(); }catch(e){} return null; } parts.push(value); }   // a link can never unpack past 3 MB
    const all=new Uint8Array(n); let o=0; for(const v of parts){ all.set(v,o); o+=v.length; } txt=new TextDecoder().decode(all); }
  else if(kind==='j') txt=new TextDecoder().decode(data); else return null;
  if(txt.length>3e6) return null; return JSON.parse(txt); }
async function saveHash(){
  if(undoS.length){ try{ const t=snapshot(); if(t.length<1.5e6) localStorage.setItem('ps_last', JSON.stringify({t:Date.now(), d:t})); }catch(e){} }
  try{ HASH = await enc(); }catch(e){ return; }
  const on = document.querySelector('.tool.on'); if(!on || on.id!=='t-pres') return;
  const q = new URLSearchParams(location.hash.slice(1)); q.set('t','pres'); q.set('w',HASH); history.replaceState(null,'','#'+q.toString());
}
function load(d, fit){ ST = clean(d||{}); sel.clear(); pipeFrom=null; changed(); if(fit) fitView(); }


/* ---------- start menu and the hands-on tutorial ---------- */
const menu = $('wa_menu'), startB = $('wa_start');
function openMenu(on){ menu.hidden = !on; startB.setAttribute('aria-expanded', String(on)); if(on){ buildMenu(); const b=menu.querySelector('button'); if(b) b.focus(); } }
function buildMenu(){
  const it = (act,ic,t,sub,cls='')=>`<button type="button" role="menuitem" data-m="${act}" class="${cls}">${ic?`<svg viewBox="0 0 24 24" aria-hidden="true">${I[ic]}</svg>`:''}<b>${esc(t)}</b>${sub?`<small>${esc(sub)}</small>`:''}</button>`;
  menu.innerHTML = it('tut','start',tr('m_tut'),tr('m_tuts')) + it('new','dup',tr('m_new'),tr('m_news')) + '<hr>'
    + `<div class="tc" style="padding:4px 12px;font:600 12px 'IBM Plex Sans';letter-spacing:.06em;text-transform:uppercase;color:var(--muted)">${esc(tr('m_ex'))}</div>`
    + [1,2,3,4,5,6].map(i=>it('ex'+i,'',tr('ex'+i),'','sub')).join('') + '<hr>'
    + `<div class="tc" style="padding:4px 12px;font:600 12px 'IBM Plex Sans';letter-spacing:.06em;text-transform:uppercase;color:var(--muted)">${esc(tr('m_keys'))}</div>`
    + `<div class="keys">${[['Ctrl+S',tr('pj_save')],['Ctrl+Z / Ctrl+Y',tr('undo')+' / '+tr('redo')],['P / V',tr('mode_pipe')+' / '+tr('mode_sel')],['Delete',tr('del')],['R',tr('rot')],['M',tr('flip')],['Shift + click',tr('conns')],['Ctrl+D',tr('dup')],['← ↑ → ↓',tr('k_nudge')],['F',tr('fit')],['F2',tr('k_ren')]].map(([k,t])=>`<kbd>${esc(k)}</kbd><span>${esc(t)}</span>`).join('')}</div>`;
}
startB.addEventListener('click', e=>{ e.stopPropagation(); openMenu(menu.hidden); });
menu.addEventListener('click', e=>{ const b=e.target.closest('[data-m]'); if(!b) return; e.stopPropagation(); const m=b.dataset.m; openMenu(false);
  if(m==='tut') Tut.start();
  else if(m==='new'){ if(ST.nodes.length && !confirm(tr('conf_new'))) return; pushUndo(); load({}, true); }
  else if(m.startsWith('ex')){ if(ST.nodes.length && !confirm(tr('conf_ex'))) return; pushUndo(); load(EX[m.slice(2)](), true); } });
document.addEventListener('click', e=>{ if(!menu.hidden && !e.target.closest('.wpstart')) openMenu(false); });
menu.addEventListener('keydown', e=>{ if(e.key==='Escape'){ openMenu(false); startB.focus(); }
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); const bs=[...menu.querySelectorAll('button')], i=bs.indexOf(document.activeElement); bs[(i+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length].focus(); } });

const Tut = (()=>{
  let on=false, idx=0, saved=null, base={}, spot=null, bub=null, raf=0, tick=0, flags={};
  const nd = k=>ST.nodes.find(n=>n.k===k), fx = ()=>ST.nodes.find(n=>n.k==='fix'||n.k==='hose'), src = ()=>ST.nodes.find(n=>E.isSrc(n));
  const VALVES = ['gate','ball','bfly','globe','check','balv','sol','prv','strn','meter','flex'];
  const nodeEl = n=> n && svg.querySelector(`[data-n="${n.id}"]`);
  const pal = (k,ft)=> [...host.querySelectorAll(`.pi[data-k="${k}"]`)].find(b=>!ft || (b.dataset.x||'').includes(ft));
  const field = id=>{ const e=$(id); return e && (e.closest('.f')||e); };
  const reached = n=> n && R.nodes.get(n.id) && Number.isFinite(R.nodes.get(n.id).p);
  const ltr = v=>'\u2066'+v+'\u2069';   // numbers and units stay left-to-right inside Arabic text
  const kpa = n=>{ const r=n&&R.nodes.get(n.id); return r&&Number.isFinite(r.p) ? ltr(pS(r,1,1)) : '—'; };
  const S = [
    {id:'intro', center:1},
    {id:'main', keep:1, t:()=>pal('main'), done:()=>!!src(), after:()=>{ const m=src(); if(m){ sel=new Set([m.id]); renderProps(); } }},
    {id:'press', t:()=>field('wq_p')||field('wq_th')||$('wp_props'), enter:()=>{ const m=src(); if(m && !sel.has(m.id)){ sel=new Set([m.id]); renderProps(); draw(); } base.src=m?JSON.stringify([m.p,m.ps,m.th,m.lw,m.hw]):''; },
      done:()=>{ const m=src(); if(!m) return false; if(m.k==='main' && (m.mm||'fixed')==='fixed') return m.p!=null && m.p!=='' && Number.isFinite(+m.p); return JSON.stringify([m.p,m.ps,m.th,m.lw,m.hw])!==base.src; }},
    {id:'wc', keep:1, t:()=>pal('fix','"wc"'), done:()=>!!fx()},
    {id:'tool', t:()=>$('wm_pipe'), done:()=>mode==='pipe'},
    {id:'draw', keep:1, t:()=>stage, done:()=>reached(fx()), live:()=>fx()&&!reached(fx()) ? tr('tu_wait') : null},
    {id:'res', t:()=>host.querySelector('.wpres'), enter:()=>{ setMode('sel'); }},
    {id:'valve', keep:1, t:()=>pal('gate'), enter:()=>{ if(mode!=='sel') setMode('sel'); }, done:()=>ST.nodes.some(g=>VALVES.includes(g.k) && ST.pipes.filter(p=>p.a===g.id||p.b===g.id).length>=2) },
    {id:'move', keep:1, t:()=>nodeEl(fx())||stage, pad:26, enter:()=>{ const w=fx(); base.z=w?w.z:0; base.p=w&&R.nodes.get(w.id)?R.nodes.get(w.id).p:null; },
      done:()=>{ const w=fx(); return !!w && Math.abs(w.z-base.z) >= 0.99; },
      live:()=>{ const w=fx(); if(!w) return null; return tr('tu_live',{z:ltr('+'+f(w.z-base.z,2)+' m'), p:kpa(w), p0:base.p!=null?ltr(f(base.p,1)+' kPa'):'—'}); }},
    {id:'size', keep:1, t:()=>(sel.size===1 && P([...sel][0])) ? field('wq_sz') : stage, enter:()=>{ base.sz=new Map(ST.pipes.map(p=>[p.id,p.sz])); }, done:()=>ST.pipes.some(p=>base.sz.has(p.id) && base.sz.get(p.id)!==p.sz),
      live:()=>{ const w=fx(); return w ? tr('tu_livep',{p:kpa(w)}) : null; }},
    {id:'auto', t:()=>$('wa_size'), enter:()=>{ flags.sized=false; }, done:()=>flags.sized},
    {id:'level', keep:1, t:()=>(mode==='level'?stage:$('wm_level')), enter:()=>{ base.lv=ST.levels.length; }, done:()=>ST.levels.length>base.lv, after:()=>setMode('sel')},
    {id:'tools', t:()=>host.querySelector('.wpbar')},
    {id:'warn', t:()=>$('wp_status')},
    {id:'ex', t:()=>startB},
    {id:'share', t:()=>document.querySelector('[data-act="link"]') ? document.querySelector('[data-act="link"]').parentElement : startB},
    {id:'end', center:1}
  ];
  function build(){
    spot = document.createElement('div'); spot.className='wptut-spot'; document.body.appendChild(spot);
    bub = document.createElement('div'); bub.className='wptut-bub'; bub.setAttribute('role','dialog'); bub.setAttribute('aria-live','polite');
    bub.dir = document.documentElement.dir || 'ltr'; document.body.appendChild(bub);
    bub.addEventListener('click', e=>{ const b=e.target.closest('[data-t]'); if(!b) return; const a=b.dataset.t;
      if(a==='next'){ const s=step(); if(s.done && !s.done()){ nudge(); return; } go(idx+1); } else if(a==='back') go(idx-1); else if(a==='skip') go(idx+1); else if(a==='exit') stop(false); else if(a==='keep') stop(true); else if(a==='mine') stop(false); });
  }
  function step(){ return S[idx]; }
  function nudge(){ const st=bub.querySelector('.st'); if(!st) return; st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake');
    st.querySelector('span').textContent = tr('tu_notyet'); clearTimeout(nudge.t); nudge.t=setTimeout(()=>{ bub._h=null; render(); }, 2600); }
  function render(){
    const s=step(), n=S.length-2, isAct=!!s.done, ok=isAct && s.done();
    const num = s.center ? '' : `<div class="tc"><span>${esc(tr('tu_step',{i:idx,n}))}</span><span class="bar"><i style="width:${Math.round(idx/n*100)}%"></i></span></div>`;
    let st='';
    if(isAct){ const lv = s.live ? s.live() : null; st = `<div class="st${ok?' ok':''}"><span style="white-space:nowrap">${ok ? '✓ '+esc(tr('tu_done')) : esc(tr('tu_doit'))}</span>${lv?`<b>${esc(lv)}</b>`:''}</div>`; }
    let btn;
    if(s.id==='intro') btn = `<button type="button" class="pr" data-t="next">${esc(tr('tu_go'))}</button><span class="sp"></span><button type="button" class="ln" data-t="exit">${esc(tr('tu_later'))}</button>`;
    else if(s.id==='end') btn = `<button type="button" class="pr" data-t="keep">${esc(tr('tu_keep'))}</button><button type="button" data-t="mine">${esc(saved && saved.nodes && saved.nodes.length ? tr('tu_mine') : tr('tu_close'))}</button>`;
    else btn = `<button type="button" data-t="back">${esc(tr('tu_back'))}</button><button type="button" class="pr${isAct&&!ok?' soft':''}" data-t="next">${esc(tr('tu_next'))}</button>${isAct&&!ok?`<button type="button" class="ln" data-t="skip">${esc(tr('tu_skip'))}</button>`:''}<span class="sp"></span><button type="button" class="ln" data-t="exit" aria-label="${esc(tr('tu_exit'))}">${esc(tr('tu_exit'))}</button>`;
    const html = `${num}<h4>${esc(tr('tu_'+s.id+'_h'))}</h4><p>${esc(tr('tu_'+s.id))}</p>${st}<div class="bt">${btn}</div>`;
    if(html!==bub._h){ const foc = document.activeElement && bub.contains(document.activeElement) ? document.activeElement.dataset.t : null; bub.innerHTML=html; bub._h=html; if(foc){ const b=bub.querySelector(`[data-t="${foc}"]`); if(b && !b.disabled) b.focus(); } }
  }
  function place(){
    if(!on) return; const s=step(), vw=innerWidth, vh=innerHeight, phone = vw<760;
    const el = s.center ? null : (s.t && s.t());
    if(el){ const r=el.getBoundingClientRect(), pad=s.pad||6; spot.style.display='block';
      Object.assign(spot.style,{left:(r.left-pad)+'px', top:(r.top-pad)+'px', width:(r.width+2*pad)+'px', height:(r.height+2*pad)+'px'});
      spot.classList.toggle('pulse', !!s.done && !s.done());
      bub.classList.toggle('dock', phone);
      if(!phone){ const bw=bub.offsetWidth, bh=bub.offsetHeight, g=16; let x, y;
        // keep clear: the target, and the drawing when the step is done on it
        const clear = [r]; if(s.keep){ const k=stage.getBoundingClientRect(); clear.push(k); }
        const ov = (x,y)=> clear.some(c=> x < c.right+4 && x+bw > c.left-4 && y < c.bottom+4 && y+bh > c.top-4);
        const yy = t=> Math.max(12, Math.min(vh-bh-12, t));
        const K = s.keep ? stage.getBoundingClientRect() : r;
        const cands = [[r.right+g, yy(r.top)], [r.left-g-bw, yy(r.top)], [K.right+g, yy(r.top)], [K.left-g-bw, yy(r.top)], [r.left, r.bottom+g], [r.left, r.top-g-bh], [K.right-bw, K.bottom+g], [K.right-bw, K.top-g-bh], [vw-bw-16, vh-bh-16], [16, vh-bh-16]];
        const ok = cands.find(([cx,cy])=> cx>=12 && cx+bw<=vw-12 && cy>=12 && cy+bh<=vh-12 && !ov(cx,cy));
        if(ok){ [x,y]=ok; } else if(s.keep){ bub.classList.add('dock'); return; } else { x=vw-bw-16; y=vh-bh-16; }
        x=Math.max(12,Math.min(vw-bw-12,x)); y=Math.max(12,Math.min(vh-bh-12,y)); bub.style.left=x+'px'; bub.style.top=y+'px'; }
    } else { spot.style.display = s.id==='intro' && s.welcome ? 'none' : 'block';
      Object.assign(spot.style,{left:(vw/2)+'px', top:(vh/2)+'px', width:'0px', height:'0px'}); spot.classList.remove('pulse'); bub.classList.toggle('dock', phone);
      if(!phone){ bub.style.left=((vw-bub.offsetWidth)/2)+'px'; bub.style.top=((vh-bub.offsetHeight)/2)+'px'; } }
  }
  function loop(){ if(!on) return; if(++tick%6===0){ const s=step(); render(); if(s.done && s.done() && !s._auto){ s._auto=true; if(s.after) s.after(); } } place(); raf=requestAnimationFrame(loop); }
  function go(i){ if(i<0||i>=S.length) return; const prev=step(); if(prev && prev.after && !prev._auto && i>idx && prev.done && prev.done()) prev.after();
    idx=i; const s=step(); s._auto=false; base={...base}; if(s.enter) s.enter(); bub._h=null; render();
    const el = s.center?null:(s.t&&s.t()); if(el && el.scrollIntoView){ const r=el.getBoundingClientRect(); if(r.top<70 || r.bottom>innerHeight-70) el.scrollIntoView({block:'center', behavior:'smooth'}); }
    requestAnimationFrame(place); setTimeout(()=>{ const b=bub.querySelector('button.pr:not([disabled])')||bub.querySelector('button'); if(b) b.focus({preventScroll:true}); }, 60); }
  function start(){
    try{ localStorage.setItem('ps_tut_seen','1'); }catch(e){}
    if(on) stop(false);
    saved = JSON.parse(snapshot()); pushUndo(); load({}, false); view.k=40; view.px=90; view.py=Math.round(stage.clientHeight*0.78); redraw();
    on=true; if(!spot) build(); spot.style.display='block'; bub.style.display='block'; bub.classList.remove('welcome'); flags={}; S.forEach(x=>x._auto=false);
    go(0); S[0].welcome=false; loop();
    host.querySelector('.wpcv').scrollIntoView({block:'start', behavior:'smooth'});
  }
  function stop(keep){
    if(!on && !bub) return; on=false; cancelAnimationFrame(raf);
    if(spot) spot.style.display='none'; if(bub) bub.style.display='none';
    if(!keep && saved){ load(saved, true); } saved=null; setMode('sel');
  }
  function welcome(){
    let seen=false; try{ seen = localStorage.getItem('ps_tut_seen')==='1'; }catch(e){ seen=true; }
    if(seen) return;
    if(!bub) build(); spot.style.display='none';
    bub.className='wptut-bub welcome'; bub.style.display='block';
    bub.innerHTML = `<h4>${esc(tr('tu_intro_h'))}</h4><p>${esc(tr('tu_welcome'))}</p><div class="bt"><button type="button" class="pr" data-w="go">${esc(tr('tu_go'))}</button><span class="sp"></span><button type="button" class="ln" data-w="no">${esc(tr('tu_later'))}</button></div>`;
    bub.onclick = e=>{ const b=e.target.closest('[data-w]'); if(!b) return; bub.onclick=null; try{ localStorage.setItem('ps_tut_seen','1'); }catch(x){}
      if(b.dataset.w==='go') start(); else bub.style.display='none'; };
  }
  return {start, stop, welcome, flag:k=>{ flags[k]=true; }, get on(){ return on; }};
})();
$('wa_size').addEventListener('click', ()=>Tut.flag('sized'));
$('wa_new').onclick=()=>{ if(ST.nodes.length && !confirm(tr('conf_new'))) return; pushUndo(); load({}, true); toast(tr('newdone')); };
$('wa_ex').onchange=e=>{ const v=e.target.value; e.target.value=''; if(!v) return; if(ST.nodes.length && !confirm(tr('conf_ex'))) return; pushUndo(); load(EX[v](), true); };
setTimeout(()=>Tut.welcome(), 900);

window.WPRES = {
  hash: ()=>HASH,
  get: ()=>JSON.parse(snapshot()),
  set: st=>{ pushUndo(); load(st, true); },
  reset: ()=>{ pushUndo(); load(EX[1](), true); },
  summary: ()=>({p: $('wp_o_p').textContent, s: $('wp_o_s').textContent, v: $('wp_o_v').textContent, ok: !R.issues.some(i=>i.code==='low')}),
  printMenu, report:openReport, tab:showTab, dxf:()=>dxfText(), xlsx:()=>xlsxBytes(), project:projectDlg, open:readFile, ports: id=>{ const n=N(id); const ps=n&&portsOf(n); if(!ps) return null; const r=svg.getBoundingClientRect(); return ps.map(q=>({id:q.id, x:r.x+q.x, y:r.y+q.y})); }, onRun: null, solve: ()=>R, state: ()=>ST, fit: fitView, tutorial: ()=>Tut.start(), example: n=>{ pushUndo(); load(n?EX[n]():{}, true); }
};

let printFreeze = null;   // print the view exactly as it is on screen, scaled to the paper
/* ---------- print: paper size, orientation, what to include, how much of the drawing ---------- */
const PAPER = {a4:[210,297], a3:[297,420], a2:[420,594], a1:[594,841], a0:[841,1189], letter:[215.9,279.4], legal:[215.9,355.6], tabloid:[279.4,431.8], archd:[609.6,914.4]};
const PAPN = {a4:'A4', a3:'A3', a2:'A2', a1:'A1', a0:'A0', letter:'Letter', legal:'Legal', tabloid:'Tabloid (11 × 17 in)', archd:'ARCH D (24 × 36 in)'};
let printSaved = null;
function printMenu(){
  let o={paper:'a3', ori:'land', inc:'all', view:'fit'}; try{ Object.assign(o, JSON.parse(localStorage.getItem('ps_print')||'{}')); }catch(e){}
  let m=$('wp_print'); if(m) m.remove();
  m=document.createElement('div'); m.id='wp_print'; m.className='wpprint'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-labelledby','wp_print_h');
  const opt=(id,lab,list,v)=>`<label class="f"><span>${esc(lab)}</span><select id="${id}">${list.map(([k,t])=>`<option value="${k}"${k===v?' selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  m.innerHTML=`<div class="box"><h3 id="wp_print_h">${esc(tr('pr_h'))}</h3>
    ${opt('wpp_paper',tr('pr_paper'),Object.keys(PAPER).map(k=>[k,PAPN[k]]),o.paper)}
    ${opt('wpp_ori',tr('pr_ori'),[['land',tr('pr_land')],['port',tr('pr_port')]],o.ori)}
    ${opt('wpp_inc',tr('pr_inc'),[['all',tr('pr_all')],['sum',tr('pr_sum')],['draw',tr('pr_draw')]],o.inc)}
    ${opt('wpp_view',tr('pr_view'),[['fit',tr('pr_fit')],['screen',tr('pr_screen')]],o.view)}
    <p class="hint2">${esc(tr('pr_note'))}</p>
    <div class="row"><button type="button" class="btn pri" id="wpp_go">${esc(tr('pr_go'))}</button><button type="button" class="btn" id="wpp_x">${esc(tr('pr_cancel'))}</button></div></div>`;
  $('wp').appendChild(m); $('wpp_go').focus();
  const close=()=>{ m.remove(); };
  $('wpp_x').onclick=close; m.onclick=e=>{ if(e.target===m) close(); }; m.onkeydown=e=>{ if(e.key==='Escape') close(); };
  $('wpp_go').onclick=()=>{ const c={paper:$('wpp_paper').value, ori:$('wpp_ori').value, inc:$('wpp_inc').value, view:$('wpp_view').value};
    try{ localStorage.setItem('ps_print', JSON.stringify(c)); }catch(e){} close(); doPrint(c); };
}
function doPrint(c){
  const [a,b]=PAPER[c.paper]||PAPER.a4, land=c.ori==='land', w=land?Math.max(a,b):Math.min(a,b), h=land?Math.min(a,b):Math.max(a,b), mg = w<300 ? 10 : 12;
  let st=$('wp_page'); if(!st){ st=document.createElement('style'); st.id='wp_page'; document.head.appendChild(st); }
  st.textContent=`@page{size:${w}mm ${h}mm;margin:${mg}mm}`;
  const html=document.documentElement; html.classList.remove('pr-draw','pr-sum'); if(c.inc==='draw') html.classList.add('pr-draw'); if(c.inc==='sum') html.classList.add('pr-sum');
  const pxmm=96/25.4, W=Math.round((w-2*mg)*pxmm), Hp=Math.round((h-2*mg)*pxmm), H=Math.round(c.inc==='draw' ? Hp-80 : Math.max(Hp*0.45, Hp-330));   // room for the title, and for the results under the drawing
  printSaved={view:{...view}};
  if(c.view==='screen'){ const sw=stage.clientWidth||800, sh=stage.clientHeight||500, cx=wx(sw/2), cz=wz(sh/2); printFreeze={W,H}; view.px = W/2 - cx*view.k; view.py = H/2 + cz*view.k; }
  else { printFreeze={W,H}; fitView(true); }
  stage.style.aspectRatio = W+' / '+H; draw();
  setTimeout(()=>window.print(), 60);
}
addEventListener('beforeprint', ()=>{ if(document.documentElement.classList.contains('pr-rep')) return; DTABS.forEach(renderTab); if(printFreeze) return; printFreeze = {W:stage.clientWidth||800, H:stage.clientHeight||500}; stage.style.aspectRatio = printFreeze.W+' / '+printFreeze.H; draw(); });
addEventListener('afterprint', ()=>{ printFreeze = null; stage.style.aspectRatio = ''; document.documentElement.classList.remove('pr-draw','pr-sum','pr-rep'); const st=$('wp_page'); if(st) st.textContent=''; if($('wp_report')) return;
  if(printSaved){ view=printSaved.view; printSaved=null; } redraw(); });

(async()=>{
  const q = new URLSearchParams(location.hash.slice(1)); let d=null;
  if(q.get('t')==='pres' && q.get('w')){ try{ d = await dec(q.get('w')); }catch(e){ d=null; } }
  load(d || EX[1](), true);
})();
})();
