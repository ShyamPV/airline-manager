const Sim=require('../js/sim.js');
const f=(n)=>Math.abs(n)>=1e6?(n/1e6).toFixed(2)+'M':(n/1e3).toFixed(0)+'K';
const S=Sim.newGame({name:'T',code:'TT',livery:{p:'#000',a:'#fff'},home:process.argv[2]||'AKL',seed:1});
console.log('rivals',Sim.league(S).map(v=>`${v.name} r${v.routes.length} f${v.fleet} ${f(v.pax)} lf${(v.lf||0).toFixed(2)}`).join('\n  '));
let t0=Date.now();
for(const b of (process.argv[3]||'WLG,ZQN,SYD,NAN,SIN,LAX,DOH,HND').split(',')){
  const L=Sim.adviseTypes(S,S.home,b); const m=Sim.market(S.home,b);
  console.log(`\n${S.home}-${b} ${Sim.dist(S.home,b)}km mkt ${Math.round(m.total)} j${m.j.toFixed(0)} f${m.f.toFixed(0)} c${m.c.toFixed(0)}`);
  for(const o of L.slice(0,5).concat(L.filter(o=>o.type.cat==='f').slice(0,1))) console.log(`  ${o.type.name.padEnd(20)} n${o.n}/${o.max} lf ${o.f.lf.y.toFixed(2)}/${o.f.lf.j.toFixed(2)}/${o.f.lf.c.toFixed(2)} fare ${o.fare.y} ${o.fare.j} ${o.fare.c} rev ${f(o.f.total)} fuel ${f(o.f.cost.fuel)} spend ${f(o.f.spend)} profit ${f(o.full)} cfg ${o.cfg.y}/${o.cfg.j}/${o.cfg.f} dep ${f(o.lease.deposit)}`);
}
console.log('ms',Date.now()-t0); t0=Date.now();
console.log(Sim.adviseRoutes(S,S.home).map(r=>`${r.code} ${r.d} ${r.best.type.name} ${f(r.best.full)}/${f(r.best.lease.deposit)}`).join('\n')); console.log('ms',Date.now()-t0);
