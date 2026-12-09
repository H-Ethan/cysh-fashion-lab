/* 布料紋理：以 Canvas 產生可平鋪的圖樣（不依賴外部圖檔） */
(function(){
  'use strict';
  function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
  function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=n>>16,g=n>>8&255,b=n&255;
    const f=v=>Math.max(0,Math.min(255,Math.round(amt<0?v*(1+amt):v+(255-v)*amt)));
    return '#'+[f(r),f(g),f(b)].map(v=>v.toString(16).padStart(2,'0')).join('');}
  function rgba(hex,a){const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`;}

  const T=64; // 基本圖塊尺寸
  const DEF={
    solid:{name:'純色',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);const r=rng(3);x.strokeStyle=rgba(shade(c.main,-.25),.25);x.lineWidth=1;
      for(let i=0;i<T;i+=4){x.beginPath();x.moveTo(0,i+.5);x.lineTo(T,i+.5);x.stroke();}
      x.strokeStyle=rgba(shade(c.main,.25),.12);for(let i=0;i<T;i+=4){x.beginPath();x.moveTo(i+.5,0);x.lineTo(i+.5,T);x.stroke();}
      for(let i=0;i<40;i++){x.fillStyle=rgba(shade(c.main,r()>.5?.2:-.2),.25);x.fillRect(r()*T,r()*T,2,1);}}},
    woven:{name:'手織感',draw(x,c){x.fillStyle=shade(c.main,-.08);x.fillRect(0,0,T,T);const r=rng(11);
      for(let y=0;y<T;y+=4){x.strokeStyle=rgba(y%8?c.main:shade(c.main,.18),.95);x.lineWidth=3;x.beginPath();x.moveTo(0,y+2);for(let i=0;i<=T;i+=8)x.lineTo(i,y+2+(r()-.5)*1.4);x.stroke();}
      for(let xx=0;xx<T;xx+=8){x.strokeStyle=rgba(c.sub,.55);x.lineWidth=2;x.setLineDash([3,5]);x.lineDashOffset=(xx/8)%2*4;x.beginPath();x.moveTo(xx+4,0);x.lineTo(xx+4,T);x.stroke();}
      x.setLineDash([]);for(let i=0;i<12;i++){x.fillStyle=rgba(c.accent,.55);x.fillRect(r()*T,r()*T,3,1.5);}}},
    stripe:{name:'條紋',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);x.fillStyle=c.sub;x.fillRect(0,0,16,T);x.fillRect(32,0,16,T);
      x.fillStyle=c.accent;x.fillRect(22,0,4,T);x.fillRect(54,0,4,T);}},
    denim:{name:'丹寧',draw(x,c){const base=shade(c.main,-.35);x.fillStyle=base;x.fillRect(0,0,T,T);
      x.strokeStyle=rgba(shade(c.main,.15),.7);x.lineWidth=2;for(let i=-T;i<T*2;i+=5){x.beginPath();x.moveTo(i,0);x.lineTo(i+T,T);x.stroke();}
      const r=rng(7);for(let i=0;i<70;i++){x.fillStyle=rgba('#ffffff',.12*r());x.fillRect(r()*T,r()*T,1+r()*3,1);}
      x.strokeStyle=rgba(c.accent,.85);x.setLineDash([4,3]);x.lineWidth=1.5;x.beginPath();x.moveTo(0,T-6);x.lineTo(T,T-6);x.stroke();x.setLineDash([]);}},
    botanical:{name:'植物印花',draw(x,c){x.fillStyle=shade(c.sub,.35);x.fillRect(0,0,T,T);
      const leaf=(cx,cy,a,s,col)=>{x.save();x.translate(cx,cy);x.rotate(a);x.fillStyle=col;x.beginPath();x.ellipse(0,0,s,s*.42,0,0,Math.PI*2);x.fill();x.strokeStyle=rgba('#ffffff',.5);x.lineWidth=1;x.beginPath();x.moveTo(-s,0);x.lineTo(s,0);x.stroke();x.restore();};
      for(const[cx,cy,a,s]of[[14,14,.6,11],[46,20,-.8,10],[30,44,1.9,12],[60,52,.3,8],[4,52,-.4,8],[52,-6,1,9],[-8,22,.2,8]]){leaf(cx,cy,a,s,c.main);leaf(cx+T,cy,a,s,c.main);leaf(cx,cy+T,a,s,c.main);}
      x.fillStyle=c.accent;for(const[cx,cy]of[[34,12],[10,34],[56,36]]){x.beginPath();x.arc(cx,cy,3.2,0,Math.PI*2);x.fill();}}},
    plaid:{name:'格紋',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);x.fillStyle=rgba(c.sub,.55);x.fillRect(0,20,T,18);x.fillRect(20,0,18,T);
      x.fillStyle=rgba(shade(c.sub,-.3),.45);x.fillRect(20,20,18,18);x.fillStyle=rgba(c.accent,.9);x.fillRect(0,50,T,3);x.fillRect(50,0,3,T);
      x.strokeStyle=rgba('#ffffff',.18);x.lineWidth=1;for(let i=0;i<T;i+=3){x.beginPath();x.moveTo(i,0);x.lineTo(i+T,T);x.stroke();}}},
    dots:{name:'波點',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);x.fillStyle=c.sub;for(const[cx,cy]of[[16,16],[48,48],[48,-16],[-16,48],[80,16],[16,80]]){x.beginPath();x.arc(cx,cy,7,0,Math.PI*2);x.fill();}
      x.fillStyle=c.accent;for(const[cx,cy]of[[48,16],[16,48]]){x.beginPath();x.arc(cx,cy,3,0,Math.PI*2);x.fill();}}}
  };
  const cache=new Map();
  function tile(kind,c){const key=kind+c.main+c.sub+c.accent;if(cache.has(key))return cache.get(key);
    const cv=document.createElement('canvas');cv.width=cv.height=T;const x=cv.getContext('2d');(DEF[kind]||DEF.solid).draw(x,c);
    if(cache.size>200)cache.clear();cache.set(key,cv);return cv;}
  function pattern(ctx,kind,c,scale,angle,unit){const p=ctx.createPattern(tile(kind,c),'repeat');
    const s=Math.max(.2,scale*(unit/90));const m=new DOMMatrix().rotateSelf(angle*180/Math.PI).scaleSelf(s,s);try{p.setTransform(m);}catch(e){}return p;}
  window.Fabrics={DEF,tile,pattern,shade,rgba,T};
})();
