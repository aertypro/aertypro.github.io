/* PM monthly closing price chart with hover crosshair. Data: Alpha Vantage, monthly closes (not dividend-adjusted). */
(function(){
  var DATA = [["2016-01",90.01],["2016-02",91.03],["2016-03",98.11],["2016-04",98.12],["2016-05",98.68],["2016-06",101.72],["2016-07",100.26],["2016-08",99.93],["2016-09",97.22],["2016-10",96.44],["2016-11",88.28],["2016-12",91.49],["2017-01",96.13],["2017-02",109.35],["2017-03",112.9],["2017-04",110.84],["2017-05",119.8],["2017-06",117.45],["2017-07",116.71],["2017-08",116.93],["2017-09",111.01],["2017-10",104.64],["2017-11",102.75],["2017-12",105.65],["2018-01",107.23],["2018-02",103.55],["2018-03",99.4],["2018-04",82.0],["2018-05",79.54],["2018-06",80.74],["2018-07",86.3],["2018-08",77.89],["2018-09",81.54],["2018-10",88.07],["2018-11",86.53],["2018-12",66.76],["2019-01",76.72],["2019-02",86.94],["2019-03",88.39],["2019-04",86.56],["2019-05",77.13],["2019-06",78.53],["2019-07",83.61],["2019-08",72.09],["2019-09",75.93],["2019-10",81.44],["2019-11",82.93],["2019-12",85.09],["2020-01",82.7],["2020-02",81.87],["2020-03",72.96],["2020-04",74.6],["2020-05",73.36],["2020-06",70.06],["2020-07",76.81],["2020-08",79.79],["2020-09",74.99],["2020-10",71.02],["2020-11",75.75],["2020-12",82.79],["2021-01",79.65],["2021-02",84.02],["2021-03",88.74],["2021-04",95.0],["2021-05",96.43],["2021-06",99.11],["2021-07",100.09],["2021-08",103.0],["2021-09",94.79],["2021-10",94.54],["2021-11",85.94],["2021-12",95.0],["2022-01",102.85],["2022-02",101.07],["2022-03",93.94],["2022-04",100.0],["2022-05",106.25],["2022-06",98.74],["2022-07",97.15],["2022-08",95.49],["2022-09",83.01],["2022-10",91.85],["2022-11",99.67],["2022-12",101.21],["2023-01",104.24],["2023-02",97.3],["2023-03",97.25],["2023-04",99.97],["2023-05",90.01],["2023-06",97.62],["2023-07",99.72],["2023-08",96.06],["2023-09",92.58],["2023-10",89.16],["2023-11",93.36],["2023-12",94.08],["2024-01",90.85],["2024-02",89.96],["2024-03",91.62],["2024-04",94.94],["2024-05",101.38],["2024-06",101.33],["2024-07",115.16],["2024-08",123.29],["2024-09",121.4],["2024-10",132.7],["2024-11",133.06],["2024-12",120.35],["2025-01",130.2],["2025-02",155.28],["2025-03",158.73],["2025-04",171.36],["2025-05",180.59],["2025-06",182.13],["2025-07",164.05],["2025-08",167.13],["2025-09",162.2],["2025-10",144.33],["2025-11",157.48],["2025-12",160.4],["2026-01",179.44],["2026-02",186.83],["2026-03",165.34],["2026-04",165.07],["2026-05",177.38],["2026-06",180.91],["2026-07",190.82],["2026-08",187.3],["2026-09",190.82],["2026-10",208.79],["2026-11",182.96],["2026-12",190.62]];
  var EVENTS = [{m:"2016-04", t:"IQOS across Japan"},{m:"2022-11", t:"Buys ZYN maker"}];
  var host = document.getElementById('pm-chart'); if(!host) return;
  var W=700,H=330,L=44,R=62,T=26,B=30, iw=W-L-R, ih=H-T-B;
  var ymin=50,ymax=225, n=DATA.length;
  function x(i){return L+i/(n-1)*iw} function y(v){return T+(1-(v-ymin)/(ymax-ymin))*ih}
  var ns='http://www.w3.org/2000/svg';
  function el(tag,attrs,parent){var e=document.createElementNS(ns,tag);for(var k in attrs)e.setAttribute(k,attrs[k]);(parent||svg).appendChild(e);return e}
  var svg=el('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Philip Morris share price, monthly close, January 2016 to December 2026'},host);
  // grid + y labels
  [50,100,150,200].forEach(function(v){
    el('line',{x1:L,x2:W-R,y1:y(v),y2:y(v),class:'g'});
    var t=el('text',{x:L-10,y:y(v)+4,class:'ax','text-anchor':'end'}); t.textContent='$'+v;
  });
  // x labels (every other year)
  DATA.forEach(function(d,i){ if(d[0].slice(5)==='01' && (+d[0].slice(0,4))%2===0){
    var t=el('text',{x:x(i),y:H-12,class:'ax','text-anchor':'middle'}); t.textContent=d[0].slice(0,4);
    el('line',{x1:x(i),x2:x(i),y1:T+ih,y2:T+ih+5,class:'tk'});
  }});
  el('line',{x1:L,x2:W-R,y1:T+ih,y2:T+ih,class:'base'});
  // event markers
  EVENTS.forEach(function(e,k){
    var i=DATA.findIndex(function(d){return d[0]===e.m}); if(i<0) return;
    el('line',{x1:x(i),x2:x(i),y1:T,y2:T+ih,class:'ev'});
    var t=el('text',{x:x(i)+8,y:T-8,class:'evt'}); t.textContent=e.t;
  });
  // area + line
  var p=DATA.map(function(d,i){return (i?'L':'M')+x(i).toFixed(1)+' '+y(d[1]).toFixed(1)}).join(' ');
  el('path',{d:p+' L'+x(n-1)+' '+(T+ih)+' L'+L+' '+(T+ih)+'Z',class:'area'});
  el('path',{d:p,class:'line'});
  var last=DATA[n-1]; el('circle',{cx:x(n-1),cy:y(last[1]),r:4.5,class:'end'});
  var lt=el('text',{x:x(n-1)+9,y:y(last[1])+4,class:'lab'}); lt.textContent='$'+last[1].toFixed(2);
  // hover
  var hv=el('g',{class:'hv',style:'display:none'});
  var hl=el('line',{y1:T,y2:T+ih,class:'cross'},hv), hc=el('circle',{r:5,class:'dot'},hv);
  var tip=document.createElement('div'); tip.className='tip'; host.appendChild(tip);
  var M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var hit=el('rect',{x:L,y:T,width:iw,height:ih,fill:'transparent'});
  function move(ev){
    var r=svg.getBoundingClientRect(), px=(ev.clientX-r.left)/r.width*W;
    var i=Math.max(0,Math.min(n-1,Math.round((px-L)/iw*(n-1)))), d=DATA[i];
    hv.style.display=''; hl.setAttribute('x1',x(i)); hl.setAttribute('x2',x(i)); hc.setAttribute('cx',x(i)); hc.setAttribute('cy',y(d[1]));
    tip.innerHTML='<b>$'+d[1].toFixed(2)+'</b><span>'+M[+d[0].slice(5)-1]+' '+d[0].slice(0,4)+'</span>';
    tip.style.display='block';
    var lx=x(i)/W*r.width, ly=y(d[1])/H*r.height;
    tip.style.left=Math.min(r.width-130,Math.max(0,lx+12))+'px'; tip.style.top=Math.max(0,ly-54)+'px';
  }
  hit.addEventListener('mousemove',move); hit.addEventListener('touchstart',function(e){move(e.touches[0])},{passive:true});
  hit.addEventListener('mouseleave',function(){hv.style.display='none';tip.style.display='none'});
})();
