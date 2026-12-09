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
      x.fillStyle=c.accent;for(const[cx,cy]of[[48,16],[16,48]]){x.beginPath();x.arc(cx,cy,3,0,Math.PI*2);x.fill();}}},
    houndstooth:{name:'千鳥格',draw(x,c){x.fillStyle=c.sub;x.fillRect(0,0,T,T);x.fillStyle=c.main;
      const tooth=(ox,oy)=>{x.beginPath();x.moveTo(ox,oy);x.lineTo(ox+16,oy);x.lineTo(ox+24,oy-8);x.lineTo(ox+24,oy+8);x.lineTo(ox+16,oy+16);x.lineTo(ox+16,oy+24);x.lineTo(ox+8,oy+16);x.lineTo(ox-8,oy+24);x.lineTo(ox,oy+16);x.closePath();x.fill();};
      for(const[ox,oy]of[[0,0],[32,32],[64,0],[0,64],[64,64],[32,-32],[-32,32]])tooth(ox,oy);}},
    herringbone:{name:'人字紋',draw(x,c){x.fillStyle=shade(c.main,-.1);x.fillRect(0,0,T,T);x.lineWidth=2.4;
      for(let col=0;col<T;col+=16){const dir=(col/16)%2?1:-1;for(let y=-16;y<T+16;y+=5){x.strokeStyle=rgba(y%10?c.sub:shade(c.main,.3),.75);x.beginPath();x.moveTo(col,y);x.lineTo(col+16,y+dir*8);x.stroke();}}}},
    gingham:{name:'小方格',draw(x,c){x.fillStyle=shade(c.sub,.5);x.fillRect(0,0,T,T);x.fillStyle=rgba(c.main,.45);
      for(let i=0;i<T;i+=16){x.fillRect(i,0,8,T);x.fillRect(0,i,T,8);}x.fillStyle=rgba(c.main,.55);for(let i=0;i<T;i+=16)for(let j=0;j<T;j+=16)x.fillRect(i,j,8,8);}},
    floral:{name:'碎花',draw(x,c){x.fillStyle=shade(c.sub,.45);x.fillRect(0,0,T,T);
      const fl=(cx,cy,s,col)=>{for(const[dx,dy]of[[0,0],[T,0],[-T,0],[0,T],[0,-T]]){for(let k=0;k<5;k++){const a=k*Math.PI*2/5;x.fillStyle=col;x.beginPath();x.ellipse(cx+dx+Math.cos(a)*s,cy+dy+Math.sin(a)*s,s*.8,s*.55,a,0,Math.PI*2);x.fill();}x.fillStyle=c.accent;x.beginPath();x.arc(cx+dx,cy+dy,s*.5,0,Math.PI*2);x.fill();}};
      fl(14,16,4,c.main);fl(44,10,3,shade(c.main,.3));fl(32,42,4.5,c.main);fl(56,54,3,shade(c.main,.3));fl(6,50,3,shade(c.main,-.2));
      x.fillStyle=rgba(shade(c.main,-.3),.6);for(const[cx,cy]of[[26,26],[50,30],[10,36],[40,58]]){x.beginPath();x.ellipse(cx,cy,3,1.5,.6,0,Math.PI*2);x.fill();}}},
    paisley:{name:'佩斯利',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);
      const pz=(cx,cy,a,s)=>{for(const[dx,dy]of[[0,0],[T,0],[-T,0],[0,T],[0,-T]]){x.save();x.translate(cx+dx,cy+dy);x.rotate(a);x.fillStyle=c.sub;x.beginPath();x.moveTo(0,-s);x.bezierCurveTo(s*1.1,-s*.6,s*.9,s*.9,0,s);x.bezierCurveTo(-s*.9,s*.9,-s*.6,0,-s*.15,-s*.2);x.quadraticCurveTo(-s*.3,-s*.8,0,-s);x.fill();
        x.strokeStyle=c.accent;x.lineWidth=1.3;x.beginPath();x.ellipse(s*.05,s*.35,s*.35,s*.42,0,0,Math.PI*2);x.stroke();x.fillStyle=c.accent;x.beginPath();x.arc(s*.05,s*.35,s*.12,0,Math.PI*2);x.fill();x.restore();}};
      pz(18,20,.5,13);pz(48,48,-2.4,12);}},
    batik:{name:'蠟染',from:'印尼',draw(x,c){x.fillStyle=shade(c.main,-.25);x.fillRect(0,0,T,T);const r=rng(21);
      x.strokeStyle=rgba(shade(c.sub,.2),.35);x.lineWidth=.8;for(let i=0;i<14;i++){let px=r()*T,py=r()*T;x.beginPath();x.moveTo(px,py);for(let k=0;k<4;k++){px+=(r()-.5)*16;py+=(r()-.5)*16;x.lineTo(px,py);}x.stroke();}
      const kaw=(cx,cy)=>{for(const dx of[-T,0,T])for(const dy of[-T,0,T])for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5]){x.save();x.translate(cx+dx,cy+dy);x.rotate(a+Math.PI/4);x.fillStyle=c.sub;x.beginPath();x.ellipse(0,-8,5,8,0,0,Math.PI*2);x.fill();x.fillStyle=shade(c.main,-.25);x.beginPath();x.ellipse(0,-8,1.6,4,0,0,Math.PI*2);x.fill();x.restore();}};
      kaw(16,16);kaw(48,48);x.fillStyle=c.accent;for(const[cx,cy]of[[16,16],[48,48],[48,16],[16,48]]){x.beginPath();x.arc(cx,cy,2.2,0,Math.PI*2);x.fill();}}},
    shibori:{name:'絞染',from:'日本',draw(x,c){x.fillStyle=shade(c.sub,.55);x.fillRect(0,0,T,T);
      for(const[cx,cy]of[[16,16],[48,48],[48,-16],[-16,48],[80,16],[16,80],[48,80],[80,48]]){const g=x.createRadialGradient(cx,cy,2,cx,cy,15);g.addColorStop(0,rgba(shade(c.sub,.55),1));g.addColorStop(.35,rgba(c.main,.95));g.addColorStop(.65,rgba(c.main,.55));g.addColorStop(1,rgba(c.main,0));x.fillStyle=g;x.fillRect(cx-16,cy-16,32,32);}
      x.fillStyle=rgba(c.main,.35);for(const[cx,cy]of[[48,16],[16,48]]){x.beginPath();x.arc(cx,cy,3,0,Math.PI*2);x.fill();}}},
    ikat:{name:'伊卡',from:'中亞・東南亞',draw(x,c){x.fillStyle=c.sub;x.fillRect(0,0,T,T);
      const dia=(cx,cy,w,h,col)=>{for(let y=-h;y<=h;y+=2){const half=w*(1-Math.abs(y)/h);const jit=((y/2)%2?3:-2);x.fillStyle=col;x.fillRect(cx-half+jit,cy+y,2*half,2);}};
      for(const[cx,cy]of[[16,32],[48,0],[48,64]])dia(cx,cy,14,26,c.main);for(const[cx,cy]of[[16,32],[48,0],[48,64]])dia(cx,cy,6,12,c.accent);
      for(const[cx,cy]of[[48,32],[16,0],[16,64]])dia(cx,cy,5,10,shade(c.main,.2));}},
    sashiko:{name:'刺子繡',from:'日本',draw(x,c){x.fillStyle=shade(c.main,-.3);x.fillRect(0,0,T,T);x.strokeStyle=rgba('#FFFFFF',.85);x.lineWidth=1.6;x.setLineDash([4,4]);
      for(let i=0;i<T;i+=16){x.lineDashOffset=(i/16)%2?4:0;x.beginPath();x.moveTo(0,i+.5);x.lineTo(T,i+.5);x.stroke();x.beginPath();x.moveTo(i+.5,0);x.lineTo(i+.5,T);x.stroke();}
      x.setLineDash([3,3]);x.strokeStyle=rgba(c.accent,.8);for(let i=0;i<T;i+=32)for(let j=0;j<T;j+=32){x.beginPath();x.moveTo(i,j);x.lineTo(i+32,j+32);x.moveTo(i+32,j);x.lineTo(i,j+32);x.stroke();}x.setLineDash([]);}},
    knit:{name:'針織',draw(x,c){x.fillStyle=shade(c.main,-.15);x.fillRect(0,0,T,T);
      for(let y=0;y<T;y+=8)for(let xx=0;xx<T;xx+=8){x.fillStyle=(y/8)%4===2?c.sub:shade(c.main,.08);x.beginPath();x.moveTo(xx,y);x.lineTo(xx+4,y+7);x.lineTo(xx+4,y+3);x.closePath();x.fill();x.beginPath();x.moveTo(xx+8,y);x.lineTo(xx+4,y+7);x.lineTo(xx+4,y+3);x.closePath();x.fill();}}},
    lace:{name:'蕾絲',draw(x,c){x.fillStyle=shade(c.main,.55);x.fillRect(0,0,T,T);x.strokeStyle=rgba(c.main,.55);x.lineWidth=.8;
      for(let i=-T;i<T*2;i+=6){x.beginPath();x.moveTo(i,0);x.lineTo(i+T,T);x.stroke();x.beginPath();x.moveTo(i,T);x.lineTo(i+T,0);x.stroke();}
      x.strokeStyle=c.main;x.lineWidth=2;for(const[cx,cy]of[[16,16],[48,48],[48,-16],[-16,48],[80,16],[16,80]]){x.beginPath();x.arc(cx,cy,10,0,Math.PI*2);x.stroke();for(let k=0;k<8;k++){const a=k*Math.PI/4;x.beginPath();x.arc(cx+Math.cos(a)*10,cy+Math.sin(a)*10,3,0,Math.PI*2);x.stroke();}}
      x.fillStyle=c.accent;for(const[cx,cy]of[[16,16],[48,48]]){x.beginPath();x.arc(cx,cy,2.5,0,Math.PI*2);x.fill();}}},
    geo:{name:'幾何織紋',from:'安地斯',draw(x,c){x.fillStyle=c.main;x.fillRect(0,0,T,T);
      const step=(cx,cy,col)=>{x.fillStyle=col;for(let k=0;k<4;k++){x.fillRect(cx-4*(4-k),cy-4*k-4,8*(4-k),4);x.fillRect(cx-4*(4-k),cy+4*k,8*(4-k),4);}};
      step(32,32,c.sub);x.fillStyle=c.accent;x.fillRect(28,28,8,8);
      for(let i=0;i<T;i+=8){x.fillStyle=(i/8)%2?c.accent:c.sub;x.beginPath();x.moveTo(i,0);x.lineTo(i+4,6);x.lineTo(i+8,0);x.fill();x.beginPath();x.moveTo(i,T);x.lineTo(i+4,T-6);x.lineTo(i+8,T);x.fill();}}}

  };
  const cache=new Map();
  function tile(kind,c){const key=kind+c.main+c.sub+c.accent;if(cache.has(key))return cache.get(key);
    const cv=document.createElement('canvas');cv.width=cv.height=T;const x=cv.getContext('2d');(DEF[kind]||DEF.solid).draw(x,c);
    if(cache.size>200)cache.clear();cache.set(key,cv);return cv;}
  function pattern(ctx,kind,c,scale,angle,unit){const p=ctx.createPattern(tile(kind,c),'repeat');
    const s=Math.max(.2,scale*(unit/90));const m=new DOMMatrix().rotateSelf(angle*180/Math.PI).scaleSelf(s,s);try{p.setTransform(m);}catch(e){}return p;}
  window.Fabrics={DEF,tile,pattern,shade,rgba,T};
})();
