/* 服裝輪廓、袖子、配件與虛擬人台：全部以「身體座標」繪製
   u：寬度方向（-1＝畫面左側身體邊緣，+1＝右側；超過 ±1 往外）
   t：高度方向（0＝肩線，0.5＝腰，1＝臀，2＝膝，3＝腳踝；負值往上到脖子與頭）
   袖子不在輪廓裡，而是沿著「肩→肘→腕」的手臂鏈繪製，所以真人抬手時袖子會跟著走。
   分類：top 上半身／bottom 下半身／full 全身套裝；配件另列 */
(function(){
  'use strict';
  const F=window.Fabrics;
  const lerp=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});

  /* an：LS RS LW RW LH RH（必要），below（臀到膝的距離，可省略），arms:{L:[肩,肘,腕],R:[...]}（可省略或只給一邊） */
  function makeFrame(an){
    const pick=(a,b)=>a.x<=b.x?[a,b]:[b,a];
    const [LS,RS]=pick(an.LS,an.RS),[LW,RW]=pick(an.LW,an.RW),[LH,RH]=pick(an.LH,an.RH);
    const Sc=lerp(LS,RS,.5),Hc=lerp(LH,RH,.5);
    const sx=RS.x-LS.x,sy=RS.y-LS.y,halfW=Math.hypot(sx,sy)/2||1,angle=Math.atan2(sy,sx);
    let dx=Hc.x-Sc.x,dy=Hc.y-Sc.y;const len=Math.hypot(dx,dy)||1;
    let nx=-Math.sin(angle),ny=Math.cos(angle);if(nx*dx+ny*dy<0){nx=-nx;ny=-ny;}
    const below=an.below||len*.95;
    const edge=(side,t)=>{const S=side<0?LS:RS,W=side<0?LW:RW,H=side<0?LH:RH;
      if(t<=0)return{x:S.x-nx*(-t)*len,y:S.y-ny*(-t)*len};
      if(t<=.5)return lerp(S,W,t/.5);
      if(t<=1)return lerp(W,H,(t-.5)/.5);
      return{x:H.x+nx*(t-1)*below,y:H.y+ny*(t-1)*below};};
    const P=(u,t)=>{const a=edge(-1,t),b=edge(1,t);return lerp(a,b,(u+1)/2);};
    const waistHalf=Math.hypot(RW.x-LW.x,RW.y-LW.y)/2;
    const ax={x:Math.cos(angle),y:Math.sin(angle)};
    const defArm=side=>{const S=side<0?LS:RS,o=side;
      const E={x:S.x+nx*.6*len+ax.x*o*.2*halfW,y:S.y+ny*.6*len+ax.y*o*.2*halfW};
      const W={x:E.x+nx*.52*len+ax.x*o*.05*halfW,y:E.y+ny*.52*len+ax.y*o*.05*halfW};return[S,E,W];};
    const arms={L:(an.arms&&an.arms.L)||defArm(-1),R:(an.arms&&an.arms.R)||defArm(1)};
    return{P,halfW,angle,len,below,waistHalf,LS,RS,LW,RW,LH,RH,Sc,Hc,arms,n:{x:nx,y:ny}};
  }
  /* 手臂鏈上的位置：s=0 肩、0.5 肘、1 腕，>1 往手掌延伸 */
  function armAt(ch,s){if(s<=.5)return lerp(ch[0],ch[1],s/.5);if(s<=1)return lerp(ch[1],ch[2],(s-.5)/.5);
    const k=(s-1)/.5;return{x:ch[2].x+(ch[2].x-ch[1].x)*k,y:ch[2].y+(ch[2].y-ch[1].y)*k};}
  function armDir(ch,s){const a=armAt(ch,Math.max(0,s-.04)),b=armAt(ch,s+.04);const d=Math.hypot(b.x-a.x,b.y-a.y)||1;return{x:(b.x-a.x)/d,y:(b.y-a.y)/d};}

  function smoothPath(pts){const p=new Path2D();const n=pts.length;
    const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    let m=mid(pts[n-1],pts[0]);p.moveTo(m.x,m.y);
    for(let i=0;i<n;i++){const c=pts[i],nx=mid(c,pts[(i+1)%n]);p.quadraticCurveTo(c.x,c.y,nx.x,nx.y);}
    p.closePath();return p;}
  function sym(left,bot,top){const r=left.slice().reverse().map(([u,t])=>[-u,t]);return[...left,...(bot?[bot]:[]),...r,...(top?[top]:[])];}

  /* 繪圖小工具 */
  const line=(ctx,pts)=>{ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.stroke();};
  const L=(ctx,f,uv)=>line(ctx,uv.map(([u,t])=>f.P(u,t)));
  function poly(f,uv){const p=new Path2D();uv.forEach(([u,t],i)=>{const q=f.P(u,t);i?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y);});p.closePath();return p;}
  const fillP=(ctx,f,uv,style)=>{ctx.setLineDash([]);ctx.fillStyle=style;ctx.fill(poly(f,uv));};
  const band=(ctx,f,t0,t1,style,u0,u1)=>fillP(ctx,f,[[u0??-2.2,t0],[u1??2.2,t0],[u1??2.2,t1],[u0??-2.2,t1]],style);
  function stitch(ctx,f,col,w){ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,f.halfW*(w||.018));ctx.setLineDash([f.halfW*.06,f.halfW*.045]);}
  function solid(ctx,f,col,w){ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,f.halfW*(w||.02));ctx.setLineDash([]);}
  function button(ctx,q,r,c){ctx.setLineDash([]);ctx.fillStyle=c;ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=r*.18;ctx.stroke();
    ctx.fillStyle='rgba(0,0,0,.45)';for(const[a,b]of[[-.3,-.3],[.3,-.3],[-.3,.3],[.3,.3]]){ctx.beginPath();ctx.arc(q.x+a*r,q.y+b*r,r*.14,0,Math.PI*2);ctx.fill();}}
  /* 不透明底色＋柔和陰影：衣服不會和人台、背景混在一起 */
  /* 不透明底色＋柔和陰影：衣服不會和人台、背景混在一起 */
  function solidBase(ctx,f,p,col){ctx.save();ctx.setLineDash([]);ctx.shadowColor='rgba(31,27,46,.24)';ctx.shadowBlur=Math.max(3,f.halfW*.12);ctx.shadowOffsetY=Math.max(1,f.halfW*.035);ctx.fillStyle=col;ctx.fill(p);ctx.restore();}
  /* 輪廓線用「衣服本身顏色的深色」，像布邊的陰影，不像貼紙的黑框 */
  function contour(ctx,f,p,col){ctx.save();ctx.setLineDash([]);ctx.lineJoin='round';ctx.strokeStyle=F.rgba(F.shade(col||'#555555',-.5),.7);ctx.lineWidth=Math.max(1.1,f.halfW*.02);ctx.stroke(p);ctx.restore();}
  const W55='rgba(255,255,255,.55)',D25='rgba(0,0,0,.25)';
  const swap=c=>({main:c.sub,sub:c.main,accent:c.accent});
  const pat=(ctx,f,L0,c,fab)=>F.pattern(ctx,fab||L0.fabric,c,L0.fabScale,f.angle,f.halfW);
  function zig(ctx,f,t,amp,u0,u1,n){const pts=[];for(let i=0;i<=n;i++){const u=u0+(u1-u0)*i/n;pts.push([u,t+(i%2?amp:-amp)]);}L(ctx,f,pts);}

  /* ===================== 服裝 =====================
     sleeve：{len:沿手臂長度(0.5＝到肘，1＝到腕), w0:肩部寬, w1:袖口寬, shape:'puff'|'flare', cuff:袖口布} 寬度以半肩寬為單位 */
  const G={
    /* ---------- 上半身 ---------- */
    tee:{cat:'top',name:'T 恤',center:[0,.5],sleeve:{len:.32,w0:.36,w1:.3},
      outline:sym([[-.3,-.06],[-1.0,-.01],[-1.05,.12],[-.97,.32],[-.95,.55],[-1.03,1.02]],null,[0,.1]),
      detail(ctx,f,c){band(ctx,f,.3,.38,F.rgba(c.sub,.9));band(ctx,f,.41,.44,F.rgba(c.accent,.9));
        solid(ctx,f,c.sub,.05);L(ctx,f,[[-.3,-.06],[0,.1],[.3,-.06]]);stitch(ctx,f,W55);L(ctx,f,[[-1.1,.95],[1.1,.95]]);}},
    shirt:{cat:'top',name:'襯衫',center:[0,.5],sleeve:{len:1,w0:.32,w1:.22,cuff:true},
      outline:sym([[-.26,-.07],[-1.02,-.01],[-1.06,.14],[-.98,.4],[-.97,.6],[-1.04,1.08]],[0,1.14],[0,.06]),
      detail(ctx,f,c){solid(ctx,f,F.rgba(c.sub,.9),.025);L(ctx,f,[[0,.08],[0,1.12]]);
        for(const t of[.2,.4,.6,.8,1])button(ctx,f.P(.06,t),f.halfW*.035,c.accent);
        for(const s of[-1,1])fillP(ctx,f,[[s*.06,.03],[s*.3,-.09],[s*.42,.12],[s*.08,.17]],c.sub);
        stitch(ctx,f,W55);L(ctx,f,[[-.75,.3],[-.4,.3],[-.4,.5],[-.75,.5],[-.75,.3]]);}},
    deco:{cat:'top',name:'解構短外套',center:[0,.35],sleeve:{len:.66,w0:.4,w1:.38,raw:true},
      outline:[[-.3,-.07],[-1.08,-.02],[-1.12,.18],[-1.06,.55],[-.62,.66],[.08,.5],[.62,.8],[1.08,.74],[1.12,.18],[1.08,-.02],[.3,-.07],[0,.3]],
      detail(ctx,f,c,L0){fillP(ctx,f,[[.22,.05],[1.3,.05],[1.3,.9],[.3,.9]],pat(ctx,f,L0,swap(c)));
        fillP(ctx,f,[[-.3,-.08],[-.62,.26],[-.04,.34]],c.accent);
        solid(ctx,f,F.rgba(c.accent,.95),.03);L(ctx,f,[[.24,.04],[.3,.9]]);
        stitch(ctx,f,'rgba(255,255,255,.75)',.024);L(ctx,f,[[-1.0,.04],[-.98,.55]]);L(ctx,f,[[.5,.2],[.95,.2]]);L(ctx,f,[[-.2,.36],[-.12,.56]]);
        const b=f.P(-.36,.42);button(ctx,b,f.halfW*.09,c.accent);},
      over(ctx,f,c){solid(ctx,f,F.rgba(c.main,.9),.016);const E=[[-1.06,.55],[-.62,.66],[.08,.5],[.62,.8],[1.08,.74]];
        for(let i=0;i<E.length-1;i++)for(let k=0;k<6;k++){const a=E[i],b=E[i+1],q=k/6,u=a[0]+(b[0]-a[0])*q,t=a[1]+(b[1]-a[1])*q;L(ctx,f,[[u,t],[u+.02,t+.05+(k%2)*.03]]);}}},
    jacket:{cat:'top',name:'西裝外套',center:[0,.5],sleeve:{len:1,w0:.36,w1:.27},
      outline:sym([[-.3,-.07],[-1.08,-.01],[-1.11,.16],[-1.06,.4],[-1.07,.62],[-1.12,1.08]],null,[0,.46]),
      detail(ctx,f,c){const P=f.P;stitch(ctx,f,W55);L(ctx,f,[[0,.46],[0,1.08]]);L(ctx,f,[[-.75,.86],[-.35,.86]]);L(ctx,f,[[.35,.86],[.75,.86]]);
        ctx.fillStyle=F.rgba(c.sub,.92);for(const s of[-1,1]){const lp=new Path2D();const a=P(s*.3,-.07),b=P(s*.56,.22),d=P(s*.06,.5);lp.moveTo(a.x,a.y);lp.lineTo(b.x,b.y);lp.lineTo(d.x,d.y);lp.closePath();ctx.fill(lp);}
        for(const t of[.6,.76,.92])button(ctx,P(.08,t),f.halfW*.05,c.accent);}},
    hoodie:{cat:'top',name:'帽 T',center:[0,.5],sleeve:{len:1,w0:.38,w1:.28,cuff:true},
      outline:sym([[-.2,.02],[-.44,-.24],[-.66,-.06],[-1.04,0],[-1.08,.16],[-1.02,.45],[-1.0,.6],[-1.06,1.12]],null,[0,-.32]),
      detail(ctx,f,c){fillP(ctx,f,[[-.44,-.24],[-.2,.02],[0,.2],[.2,.02],[.44,-.24],[0,-.34]],F.shade(c.main,-.35));
        fillP(ctx,f,[[-.62,.72],[.62,.72],[.76,1.0],[-.76,1.0]],F.rgba(F.shade(c.main,-.12),.95));band(ctx,f,1.0,1.14,c.sub);
        solid(ctx,f,c.accent,.03);L(ctx,f,[[-.12,.12],[-.15,.45]]);L(ctx,f,[[.12,.12],[.15,.45]]);stitch(ctx,f,W55);L(ctx,f,[[-.62,.72],[.62,.72]]);}},
    wrap:{cat:'top',name:'交疊長袖上衣',center:[0,.4],sleeve:{len:1,w0:.34,w1:.24},
      outline:sym([[-.3,-.05],[-1.04,0],[-1.07,.16],[-.98,.5],[-1.02,.82]],null,[-.05,.5]),
      detail(ctx,f,c){band(ctx,f,.52,.6,c.sub);
        solid(ctx,f,F.rgba(F.shade(c.main,-.4),.8),.025);L(ctx,f,[[.3,-.05],[-.15,.4],[-.8,.7]]);
        const k=f.P(-1.02,.56);ctx.fillStyle=c.accent;ctx.beginPath();ctx.ellipse(k.x-f.halfW*.1,k.y,f.halfW*.12,f.halfW*.06,.5,0,Math.PI*2);ctx.ellipse(k.x+f.halfW*.02,k.y+f.halfW*.08,f.halfW*.05,f.halfW*.15,.3,0,Math.PI*2);ctx.fill();
        stitch(ctx,f,W55);L(ctx,f,[[-1.02,.8],[1.02,.8]]);}},
    crop:{cat:'top',name:'泡泡袖短版上衣',center:[0,.25],sleeve:{len:.3,w0:.42,w1:.34,shape:'puff'},
      outline:sym([[-.28,-.05],[-.98,-.02],[-1.03,.12],[-.94,.42],[-.98,.52]],null,[0,.14]),
      detail(ctx,f,c){band(ctx,f,.43,.53,c.sub);stitch(ctx,f,F.rgba(c.accent,.95),.03);L(ctx,f,[[-.28,-.03],[0,.16],[.28,-.03]]);}},
    vest:{cat:'top',name:'背心',center:[0,.55],
      outline:[[-.32,-.05],[-.9,0],[-.84,.32],[-.95,.6],[-1.0,1.0],[-.12,1.12],[0,1.02],[.12,1.12],[1.0,1.0],[.95,.6],[.84,.32],[.9,0],[.32,-.05],[0,.5]],
      detail(ctx,f,c){stitch(ctx,f,W55);L(ctx,f,[[0,.5],[0,1.02]]);L(ctx,f,[[-.84,.32],[-.6,.36]]);L(ctx,f,[[.84,.32],[.6,.36]]);
        for(const t of[.62,.76,.9])button(ctx,f.P(.06,t),f.halfW*.045,c.accent);}},
    poncho:{cat:'top',name:'斗篷',from:'安地斯山區',note:'斗篷常以羊駝、駱馬毛手織，幾何條紋與色彩各有地方意義。',center:[0,.5],
      outline:sym([[-.26,-.08],[-1.0,-.02],[-1.72,.62],[-1.58,1.0],[-.6,1.06]],[0,1.14],[0,.08]),
      detail(ctx,f,c){band(ctx,f,.34,.42,c.accent);band(ctx,f,.62,.7,c.accent);band(ctx,f,.45,.59,F.rgba(c.sub,.85));
        solid(ctx,f,c.main,.04);zig(ctx,f,.52,.04,-2,2,22);stitch(ctx,f,W55);L(ctx,f,[[-.26,-.06],[0,.1],[.26,-.06]]);},
      over(ctx,f,c){solid(ctx,f,c.accent,.022);for(let i=0;i<=24;i++){const k=i/24;const u=-1.58+k*3.16;const t=u<-.6?1.0+(u+1.58)/.98*.06:u>.6?1.06-(u-.6)/.98*.06:1.06+(1-Math.abs(u)/.6)*.08;L(ctx,f,[[u,t],[u,t+.1]]);}}},

    /* ---------- 下半身 ---------- */
    skirt:{cat:'bottom',name:'A 字裙',center:[0,1.2],
      outline:[[-.95,.46],[-1.02,.95],[-1.3,1.45],[-1.65,1.88],[0,1.94],[1.65,1.88],[1.3,1.45],[1.02,.95],[.95,.46]],
      detail(ctx,f,c){band(ctx,f,.46,.56,c.sub);solid(ctx,f,'rgba(0,0,0,.22)',.018);for(const u of[-.7,-.35,0,.35,.7])L(ctx,f,[[u,.58],[u*1.6,1.9]]);
        stitch(ctx,f,F.rgba(c.accent,.95));L(ctx,f,[[-1.6,1.82],[0,1.88],[1.6,1.82]]);button(ctx,f.P(.6,.51),f.halfW*.04,c.accent);}},
    pleat:{cat:'bottom',name:'百褶裙',center:[0,1.1],
      outline:sym([[-.95,.46],[-1.02,.92],[-1.34,1.6],[-.66,1.63]],null,[0,.46]),
      detail(ctx,f,c){for(let i=0;i<16;i++){const u=-1.6+i*.2;if(i%2)fillP(ctx,f,[[u*.62,.56],[(u+.2)*.62,.56],[(u+.2)*1.02,1.64],[u*1.02,1.64]],'rgba(0,0,0,.14)');}
        band(ctx,f,.46,.56,c.sub);stitch(ctx,f,F.rgba(c.accent,.95));L(ctx,f,[[-1.32,1.54],[0,1.57],[1.32,1.54]]);}},
    pencil:{cat:'bottom',name:'窄裙',center:[0,1.1],
      outline:sym([[-.95,.46],[-1.04,.92],[-1.0,1.4],[-.9,1.85]],null,[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.55,c.sub);solid(ctx,f,D25,.02);L(ctx,f,[[.42,1.55],[.4,1.86]]);
        stitch(ctx,f,W55);L(ctx,f,[[-.5,.56],[-.46,.75]]);L(ctx,f,[[.5,.56],[.46,.75]]);L(ctx,f,[[-.92,1.78],[.92,1.78]]);button(ctx,f.P(-.6,.505),f.halfW*.035,c.accent);}},
    shorts:{cat:'bottom',name:'短褲',center:[0,1.0],
      outline:sym([[-.95,.46],[-1.03,1.0],[-1.14,1.5],[-.14,1.5],[-.06,1.22]],[0,1.14],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.56,c.sub);stitch(ctx,f,W55);L(ctx,f,[[0,.56],[0,1.0]]);L(ctx,f,[[-1.1,1.42],[-.16,1.42]]);L(ctx,f,[[1.1,1.42],[.16,1.42]]);
        solid(ctx,f,D25,.02);L(ctx,f,[[-.9,.6],[-.62,.84]]);L(ctx,f,[[.9,.6],[.62,.84]]);button(ctx,f.P(0,.51),f.halfW*.04,c.accent);}},
    pants:{cat:'bottom',name:'長褲',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.03,1.0],[-.98,2.0],[-.86,2.96],[-.2,2.96],[-.1,1.5]],[0,1.16],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.56,c.sub);stitch(ctx,f,W55);L(ctx,f,[[0,.56],[0,1.0]]);
        solid(ctx,f,D25,.016);L(ctx,f,[[-.56,1.1],[-.53,2.94]]);L(ctx,f,[[.56,1.1],[.53,2.94]]);L(ctx,f,[[-.9,.6],[-.62,.84]]);L(ctx,f,[[.9,.6],[.62,.84]]);
        band(ctx,f,2.86,2.98,F.rgba(c.accent,.9));button(ctx,f.P(0,.51),f.halfW*.04,c.accent);}},
    wide:{cat:'bottom',name:'寬褲',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.06,1.0],[-1.3,2.0],[-1.48,2.96],[-.12,2.96],[-.06,1.5]],[0,1.2],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.42,.6,c.sub);solid(ctx,f,D25,.016);for(const u of[-.8,-.45,.45,.8])L(ctx,f,[[u,.62],[u*1.3,2.94]]);
        stitch(ctx,f,F.rgba(c.accent,.95));L(ctx,f,[[-1.44,2.86],[-.16,2.86]]);L(ctx,f,[[1.44,2.86],[.16,2.86]]);}},
    sarong:{cat:'bottom',name:'紗籠',from:'東南亞',note:'紗籠是一塊圍成筒狀或直接纏繞的布，常見蠟染與格紋，男女皆可穿。',center:[0,1.5],
      outline:sym([[-.95,.46],[-1.05,1.0],[-1.12,1.8],[-1.06,2.55]],null,[0,.46]),
      detail(ctx,f,c){fillP(ctx,f,[[.55,.48],[1.2,.48],[1.2,2.6],[.1,2.6]],'rgba(0,0,0,.13)');
        solid(ctx,f,F.rgba(c.sub,.9),.03);L(ctx,f,[[.55,.5],[.1,2.55]]);band(ctx,f,2.34,2.44,c.accent);band(ctx,f,.46,.54,F.rgba(c.sub,.9));},
      over(ctx,f,c){const k=f.P(.58,.52),r=f.halfW;ctx.setLineDash([]);ctx.fillStyle=c.sub;ctx.beginPath();ctx.ellipse(k.x,k.y,r*.11,r*.08,0,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.moveTo(k.x-r*.05,k.y);ctx.quadraticCurveTo(k.x-r*.12,k.y+r*.3,k.x-r*.02,k.y+r*.46);ctx.lineTo(k.x+r*.08,k.y+r*.42);ctx.quadraticCurveTo(k.x+r*.02,k.y+r*.25,k.x+r*.06,k.y);ctx.fill();}},
    kilt:{cat:'bottom',name:'蘇格蘭裙',from:'蘇格蘭',note:'蘇格蘭裙多用格紋（tartan），不同格紋常代表不同家族或地區。建議搭配「格紋」布料。',center:[0,1.0],
      outline:sym([[-.95,.46],[-1.03,.95],[-1.2,1.62],[-.6,1.65]],null,[0,.46]),
      detail(ctx,f,c){for(let i=0;i<8;i++){const u=.22+i*.12;if(i%2)fillP(ctx,f,[[u,.56],[u+.12,.56],[u*1.18+.14,1.66],[u*1.18,1.66]],'rgba(0,0,0,.15)');}
        band(ctx,f,.46,.55,F.shade(c.sub,-.3));solid(ctx,f,F.rgba(c.sub,.9),.03);L(ctx,f,[[.22,.55],[.26,1.64]]);
        ctx.setLineDash([]);const p=f.P(.5,1.3),r=f.halfW;ctx.fillStyle=c.accent;ctx.fillRect(p.x-r*.02,p.y-r*.16,r*.04,r*.3);ctx.beginPath();ctx.arc(p.x,p.y-r*.17,r*.04,0,Math.PI*2);ctx.fill();
        stitch(ctx,f,W55);L(ctx,f,[[-1.18,1.57],[1.18,1.57]]);}},

    /* ---------- 全身套裝 ---------- */
    dress:{cat:'full',name:'連身裙',center:[0,.9],
      outline:[[-.28,-.04],[-.92,-.01],[-.98,.16],[-.9,.3],[-.93,.5],[-1.02,.95],[-1.25,1.5],[-1.55,1.98],[0,2.04],[1.55,1.98],[1.25,1.5],[1.02,.95],[.93,.5],[.9,.3],[.98,.16],[.92,-.01],[.28,-.04],[0,.14]],
      detail(ctx,f,c){solid(ctx,f,F.rgba(c.accent,.95),.03);L(ctx,f,[[-.93,.5],[.93,.5]]);
        stitch(ctx,f,'rgba(0,0,0,.28)',.016);for(const u of[-.45,0,.45])L(ctx,f,[[u,.55],[u*1.7,1.96]]);
        stitch(ctx,f,W55);L(ctx,f,[[-1.5,1.9],[0,1.96],[1.5,1.9]]);L(ctx,f,[[-.22,.02],[0,.18],[.22,.02]]);}},
    qipao:{cat:'full',name:'旗袍',from:'華人',note:'旗袍在 1920 年代的上海發展成貼身剪裁，立領、斜襟與盤扣是代表特徵。',center:[0,1.2],sleeve:{len:.18,w0:.36,w1:.34},
      outline:sym([[-.17,-.16],[-.32,-.06],[-.98,-.01],[-1.04,.14],[-.97,.24],[-.92,.48],[-1.03,.96],[-.98,1.8],[-.86,2.7]],null,[0,-.18]),
      detail(ctx,f,c){band(ctx,f,-.2,-.06,c.sub,-.4,.4);solid(ctx,f,c.accent,.035);L(ctx,f,[[-.02,-.06],[.3,.04],[.62,.13],[.86,.3]]);L(ctx,f,[[.86,.3],[.94,.6]]);
        for(const q of[[.2,.03],[.5,.1],[.86,.32],[.92,.52]]){const p=f.P(q[0],q[1]),r=f.halfW*.05;ctx.setLineDash([]);ctx.strokeStyle=c.sub;ctx.lineWidth=r*.5;ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.3,r*.6,.3,0,Math.PI*2);ctx.stroke();}
        solid(ctx,f,'rgba(0,0,0,.35)',.02);L(ctx,f,[[.84,1.95],[.82,2.7]]);stitch(ctx,f,W55);L(ctx,f,[[-.86,2.62],[.84,2.62]]);}},
    kimono:{cat:'full',name:'和服',from:'日本',note:'和服是左襟壓右襟（從穿的人看）；反過來是喪葬用法。腰帶稱為「帶（obi）」。',center:[0,1.2],sleeve:{len:.66,w0:.5,w1:.66,shape:'flare'},
      outline:sym([[-.22,-.06],[-1.0,-.02],[-1.07,.3],[-1.03,.64],[-1.05,1.2],[-1.0,2.94]],null,[0,.32]),
      detail(ctx,f,c){band(ctx,f,.4,.72,c.sub);solid(ctx,f,c.accent,.03);L(ctx,f,[[-1.1,.56],[1.1,.56]]);
        const k=f.P(.1,.56),r=f.halfW;ctx.setLineDash([]);ctx.fillStyle=c.accent;ctx.beginPath();ctx.ellipse(k.x,k.y,r*.09,r*.05,0,0,Math.PI*2);ctx.fill();
        solid(ctx,f,'#F5F0E6',.1);L(ctx,f,[[-.24,-.06],[0,.36]]);solid(ctx,f,F.shade(c.sub,-.2),.12);L(ctx,f,[[.24,-.07],[-.22,.42]]);L(ctx,f,[[-.26,.72],[-.44,2.94]]);
        stitch(ctx,f,W55);L(ctx,f,[[-1.02,2.84],[1.02,2.84]]);}},
    hanbok:{cat:'full',name:'韓服',from:'韓國',note:'韓服由短上衣（jeogori）和高腰長裙（chima）組成，胸前長飄帶稱為 goreum。',center:[0,1.2],sleeve:{len:1,w0:.38,w1:.3,stripes:true},
      outline:sym([[-.24,-.06],[-1.0,-.02],[-1.05,.2],[-1.0,.34],[-1.1,.8],[-1.48,1.9],[-1.8,2.9]],[0,2.96],[0,.18]),
      detail(ctx,f,c,L0){fillP(ctx,f,[[-2.4,.34],[2.4,.34],[2.4,3.1],[-2.4,3.1]],pat(ctx,f,L0,swap(c)));
        solid(ctx,f,'rgba(0,0,0,.18)',.016);for(const u of[-1.2,-.7,-.25,.25,.7,1.2])L(ctx,f,[[u*.85,.4],[u*1.3,2.9]]);
        solid(ctx,f,'#F5F0E6',.07);L(ctx,f,[[-.24,-.05],[-.04,.2]]);L(ctx,f,[[.24,-.05],[-.04,.2]]);},
      over(ctx,f,c){const P=f.P,r=f.halfW,k=P(.12,.26);ctx.setLineDash([]);ctx.fillStyle=c.accent;
        ctx.beginPath();ctx.ellipse(k.x,k.y,r*.1,r*.06,-.3,0,Math.PI*2);ctx.fill();
        for(const[a,b,w]of[[.1,1.25,.07],[.2,1.05,.06]]){const e=P(a,b);ctx.beginPath();ctx.moveTo(k.x-r*w,k.y);ctx.quadraticCurveTo(k.x+r*.02,(k.y+e.y)/2,e.x-r*w,e.y);ctx.lineTo(e.x+r*w,e.y);ctx.quadraticCurveTo(k.x+r*.1,(k.y+e.y)/2,k.x+r*w,k.y);ctx.fill();}}},
    sari:{cat:'full',name:'紗麗',from:'南亞',note:'紗麗是一整塊 4.5–8 公尺的長布，不經裁剪直接纏繞，披過肩的一端稱為 pallu。',center:[0,1.2],sleeve:{len:.2,w0:.36,w1:.34},
      outline:sym([[-.3,-.06],[-.96,-.01],[-1.03,.14],[-.95,.3],[-.95,.55],[-1.06,1.0],[-1.12,2.0],[-1.15,2.94]],null,[0,.12]),
      detail(ctx,f,c,L0){fillP(ctx,f,[[-2,-.4],[2,-.4],[2,.42],[-2,.42]],pat(ctx,f,L0,swap(c)));
        solid(ctx,f,'rgba(0,0,0,.2)',.016);for(const u of[-.15,0,.15,.3,.45])L(ctx,f,[[u,.75],[u*1.4+.1,2.92]]);band(ctx,f,2.8,2.96,c.accent);
        const pal=[[.98,-.03],[.36,-.07],[-.62,.52],[-1.08,1.06],[-.66,1.18],[.96,.36]];fillP(ctx,f,pal,'rgba(0,0,0,.18)');fillP(ctx,f,pal,pat(ctx,f,L0,c));
        solid(ctx,f,c.accent,.07);L(ctx,f,[[.36,-.07],[-.62,.52],[-1.08,1.06]]);L(ctx,f,[[.96,.36],[-.66,1.18]]);}},
    jumpsuit:{cat:'full',name:'連身褲',center:[0,1.4],sleeve:{len:.3,w0:.36,w1:.32},
      outline:sym([[-.3,-.06],[-1.0,-.01],[-1.05,.14],[-1.0,.3],[-.95,.5],[-1.03,1.0],[-1.0,2.0],[-.9,2.96],[-.18,2.96],[-.08,1.45]],[0,1.16],[0,.18]),
      detail(ctx,f,c){band(ctx,f,.47,.56,c.sub);solid(ctx,f,F.rgba(c.accent,.95),.025);L(ctx,f,[[0,.18],[0,1.0]]);
        stitch(ctx,f,W55);for(const s of[-1,1])L(ctx,f,[[s*.75,.2],[s*.4,.2],[s*.4,.38],[s*.75,.38],[s*.75,.2]]);L(ctx,f,[[-.9,2.86],[-.18,2.86]]);L(ctx,f,[[.9,2.86],[.18,2.86]]);
        button(ctx,f.P(.55,.515),f.halfW*.04,c.accent);}},
    robe:{cat:'full',name:'長袍',from:'北非・中東・中亞',note:'寬鬆長袍適合炎熱乾燥氣候，領口刺繡常有地方圖紋。',center:[0,1.2],sleeve:{len:.78,w0:.44,w1:.62,shape:'flare',cuff:'accent'},
      outline:sym([[-.26,-.06],[-1.0,0],[-1.09,.3],[-1.1,.66],[-1.12,1.4],[-1.22,2.94]],null,[0,.12]),
      detail(ctx,f,c){fillP(ctx,f,[[-.32,-.08],[.32,-.08],[.2,.75],[-.2,.75]],c.sub);
        solid(ctx,f,c.accent,.03);zig(ctx,f,.3,.04,-.24,.24,6);zig(ctx,f,.5,.04,-.2,.2,6);L(ctx,f,[[-.26,-.04],[0,.14],[.26,-.04]]);
        band(ctx,f,2.78,2.96,c.sub);stitch(ctx,f,c.accent,.022);L(ctx,f,[[-1.2,2.78],[1.2,2.78]]);}},
    aodai:{cat:'full',name:'越南長衫',from:'越南',note:'越南長衫（áo dài）是合身長上衣，兩側從腰開衩，下面搭配寬長褲。',center:[0,1.2],sleeve:{len:1,w0:.3,w1:.21},
      outline:sym([[-.16,-.16],[-.3,-.06],[-.98,-.01],[-1.04,.14],[-.97,.4],[-.92,.5],[-1.0,.92],[-.72,.98],[-.62,2.8]],null,[0,-.18]),
      under(ctx,f){const pts=sym([[-.9,.9],[-1.1,2.0],[-1.2,2.98],[-.1,2.98],[-.05,1.6]],[0,1.3],[0,.9]).map(([u,t])=>f.P(u,t));ctx.setLineDash([]);ctx.fillStyle=F.rgba('#F5F0E6',.96);const p=smoothPath(pts);ctx.fill(p);ctx.strokeStyle='rgba(0,0,0,.2)';ctx.lineWidth=f.halfW*.012;ctx.stroke(p);},
      detail(ctx,f,c){band(ctx,f,-.2,-.06,c.sub,-.4,.4);solid(ctx,f,c.accent,.03);L(ctx,f,[[0,-.06],[.5,.08],[.92,.3]]);
        for(const q of[[.25,0],[.5,.08],[.75,.18]])button(ctx,f.P(q[0],q[1]),f.halfW*.03,c.accent);
        const p=f.P(-.25,1.7),r=f.halfW*.13;ctx.setLineDash([]);for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.fillStyle=F.rgba(c.accent,.9);ctx.beginPath();ctx.ellipse(p.x+Math.cos(a)*r*.6,p.y+Math.sin(a)*r*.6,r*.55,r*.3,a,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle=c.sub;ctx.beginPath();ctx.arc(p.x,p.y,r*.3,0,Math.PI*2);ctx.fill();stitch(ctx,f,W55);L(ctx,f,[[-.64,2.72],[.64,2.72]]);}},
    /* ---------- 新增款式 ---------- */
    cami:{cat:'top',name:'細肩帶上衣',center:[0,.5],
      outline:sym([[-.2,.13],[-.95,.1],[-1.02,.3],[-.97,.55],[-1.04,.95]],null,[0,.17]),
      detail(ctx,f,c){band(ctx,f,.08,.17,c.sub);solid(ctx,f,c.accent,.03);zig(ctx,f,.17,.025,-1.1,1.1,18);stitch(ctx,f,W55);L(ctx,f,[[-1.06,.88],[1.06,.88]]);},
      over(ctx,f,c){solid(ctx,f,c.sub,.05);L(ctx,f,[[-.5,.12],[-.56,-.06]]);L(ctx,f,[[.5,.12],[.56,-.06]]);}},
    offsh:{cat:'top',name:'一字領上衣',center:[0,.35],
      outline:sym([[-1.32,.06],[-1.36,.28],[-1.02,.32],[-.96,.55],[-1.0,.66]],null,[0,.1]),
      detail(ctx,f,c){band(ctx,f,.02,.17,c.sub);solid(ctx,f,c.accent,.03);zig(ctx,f,.17,.03,-1.5,1.5,24);band(ctx,f,.58,.68,F.rgba(c.accent,.85));
        stitch(ctx,f,'rgba(0,0,0,.2)',.016);for(const u of[-1.2,-.6,0,.6,1.2])L(ctx,f,[[u,.2],[u*1.02,.55]]);}},
    cardigan:{cat:'top',name:'V 領開襟衫',center:[0,.5],sleeve:{len:1,w0:.36,w1:.26,cuff:true},
      outline:sym([[-.28,-.07],[-1.04,-.01],[-1.08,.16],[-1.02,.45],[-1.06,1.12]],[0,1.14],[0,.42]),
      detail(ctx,f,c){solid(ctx,f,c.sub,.09);L(ctx,f,[[-.28,-.06],[0,.44],[0,1.12]]);L(ctx,f,[[.28,-.06],[0,.44]]);band(ctx,f,1.02,1.14,c.sub);
        for(const t of[.55,.7,.85,1.0])button(ctx,f.P(.0,t),f.halfW*.04,c.accent);
        stitch(ctx,f,W55);for(const s of[-1,1])L(ctx,f,[[s*.75,.7],[s*.35,.7],[s*.35,.95],[s*.75,.95],[s*.75,.7]]);
        solid(ctx,f,'rgba(0,0,0,.12)',.012);for(let u=-1;u<=1;u+=.12)L(ctx,f,[[u,1.03],[u,1.13]]);}},
    trench:{cat:'top',name:'風衣',center:[0,.9],sleeve:{len:1,w0:.38,w1:.3,cuff:true},
      outline:sym([[-.32,-.08],[-1.1,-.02],[-1.14,.18],[-1.08,.45],[-1.2,1.1],[-1.42,2.02]],[0,2.06],[0,.3]),
      detail(ctx,f,c){const P=f.P;ctx.fillStyle=F.rgba(c.sub,.95);for(const s of[-1,1]){const lp=new Path2D(),a=P(s*.32,-.08),b=P(s*.7,.2),d=P(s*.05,.32);lp.moveTo(a.x,a.y);lp.lineTo(b.x,b.y);lp.lineTo(d.x,d.y);lp.closePath();ctx.fill(lp);}
        fillP(ctx,f,[[.3,-.03],[1.1,-.01],[1.1,.3],[.5,.32]],F.rgba(F.shade(c.main,-.12),.9));
        band(ctx,f,.47,.57,F.shade(c.main,-.2));ctx.setLineDash([]);const k=P(-.05,.52),r=f.halfW;ctx.strokeStyle=c.accent;ctx.lineWidth=r*.04;ctx.strokeRect(k.x-r*.09,k.y-r*.07,r*.18,r*.14);
        for(const t of[.4,.7,.9])for(const u of[-.25,.25])button(ctx,P(u,t),f.halfW*.045,c.accent);
        stitch(ctx,f,W55);L(ctx,f,[[0,.3],[0,2.04]]);L(ctx,f,[[-1.36,1.94],[1.36,1.94]]);}},
    dashiki:{cat:'top',name:'達西奇衫',from:'西非',note:'達西奇是西非常見的寬鬆套頭衫，V 領周圍有華麗刺繡；1960 年代也成為美國非裔文化認同的象徵。',center:[0,.6],sleeve:{len:.3,w0:.46,w1:.46},
      outline:sym([[-.26,-.06],[-1.04,0],[-1.1,.2],[-1.1,.6],[-1.16,1.36]],null,[0,.1]),
      detail(ctx,f,c){fillP(ctx,f,[[-.5,-.08],[.5,-.08],[.3,.4],[0,.68],[-.3,.4]],c.accent);fillP(ctx,f,[[-.28,-.08],[.28,-.08],[0,.5]],c.sub);
        solid(ctx,f,c.main,.03);zig(ctx,f,.2,.04,-.36,.36,8);zig(ctx,f,.34,.04,-.26,.26,6);
        for(const s of[-1,1]){band(ctx,f,.5,1.36,c.accent,s*.82,s*.96);solid(ctx,f,c.sub,.025);for(let t=.55;t<1.32;t+=.1)L(ctx,f,[[s*.82,t],[s*.96,t+.05]]);}
        band(ctx,f,1.26,1.36,c.sub);}},
    huipil:{cat:'top',name:'惠皮爾衫',from:'墨西哥・瓜地馬拉',note:'惠皮爾是中美洲原住民女性（包含馬雅族）的傳統上衣，常用背帶織布機手織，圖紋能看出來自哪個社群。',center:[0,.5],
      outline:sym([[-.24,-.06],[-1.38,-.03],[-1.38,.42],[-1.1,.44],[-1.12,1.2]],null,[0,.12]),
      detail(ctx,f,c){fillP(ctx,f,[[-.62,-.08],[.62,-.08],[.62,.52],[-.62,.52]],c.sub);
        ctx.setLineDash([]);for(let i=0;i<5;i++)for(let j=0;j<3;j++){const p=f.P(-.48+i*.24,.06+j*.16),r=f.halfW*.07;ctx.fillStyle=(i+j)%2?c.accent:c.main;ctx.beginPath();ctx.moveTo(p.x,p.y-r);ctx.lineTo(p.x+r,p.y);ctx.lineTo(p.x,p.y+r);ctx.lineTo(p.x-r,p.y);ctx.closePath();ctx.fill();}
        solid(ctx,f,c.accent,.04);zig(ctx,f,.7,.05,-1.5,1.5,22);band(ctx,f,1.1,1.2,c.accent);solid(ctx,f,'#F5F0E6',.05);L(ctx,f,[[-.24,-.05],[0,.12],[.24,-.05]]);}},
    mermaid:{cat:'bottom',name:'魚尾裙',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.04,1.0],[-.84,1.85],[-.98,2.3],[-1.6,2.95]],[0,2.98],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.55,c.sub);solid(ctx,f,'rgba(0,0,0,.2)',.016);for(const u of[-.6,-.3,0,.3,.6])L(ctx,f,[[u*.9,1.9],[u*2.4,2.94]]);
        band(ctx,f,1.86,1.92,F.rgba(c.accent,.9));stitch(ctx,f,F.rgba(c.accent,.95));L(ctx,f,[[-1.55,2.88],[0,2.92],[1.55,2.88]]);}},
    tiered:{cat:'bottom',name:'蛋糕裙',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.05,.9],[-1.2,.96],[-1.26,1.6],[-1.4,1.66],[-1.5,2.3],[-1.64,2.36],[-1.76,2.95]],[0,2.98],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.55,c.sub);for(const t of[.94,1.64,2.34])band(ctx,f,t,t+.06,F.rgba(c.sub,.9));
        solid(ctx,f,'rgba(0,0,0,.16)',.014);for(const[t0,t1,w]of[[.56,.93,1.1],[1.0,1.63,1.3],[1.7,2.33,1.5],[2.4,2.94,1.7]])for(let u=-w;u<=w;u+=.22)L(ctx,f,[[u*.95,t0],[u,t1]]);}},
    culottes:{cat:'bottom',name:'七分寬褲',center:[0,1.4],
      outline:sym([[-.95,.46],[-1.08,1.0],[-1.3,1.8],[-1.42,2.45],[-.1,2.45],[-.05,1.5]],[0,1.2],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.58,c.sub);band(ctx,f,2.34,2.46,F.rgba(c.accent,.9));solid(ctx,f,D25,.016);for(const u of[-.7,-.4,.4,.7])L(ctx,f,[[u,.6],[u*1.25,2.3]]);
        button(ctx,f.P(0,.52),f.halfW*.04,c.accent);}},
    gown:{cat:'full',name:'禮服',center:[0,1.3],
      outline:sym([[-.4,.1],[-.94,.06],[-1.0,.28],[-.92,.5],[-1.3,.9],[-1.9,2.0],[-2.2,3.0]],[0,3.04],[0,.16]),
      detail(ctx,f,c){band(ctx,f,.46,.54,c.accent);solid(ctx,f,'rgba(0,0,0,.14)',.016);L(ctx,f,[[-.5,.18],[-.45,.46]]);L(ctx,f,[[.5,.18],[.45,.46]]);
        for(const u of[-1.4,-.9,-.45,0,.45,.9,1.4])L(ctx,f,[[u*.5,.6],[u*1.45,2.98]]);band(ctx,f,2.84,3.06,F.rgba(c.sub,.9));
        stitch(ctx,f,F.rgba(c.accent,.95));L(ctx,f,[[-.92,.12],[0,.2],[.92,.12]]);},
      over(ctx,f,c){solid(ctx,f,c.accent,.045);L(ctx,f,[[-.55,.08],[-.55,-.06]]);L(ctx,f,[[.55,.08],[.55,-.06]]);}},
    overalls:{cat:'full',name:'吊帶褲',center:[0,1.4],
      outline:sym([[-.5,.12],[-.55,.46],[-1.0,.46],[-1.05,1.0],[-1.0,2.0],[-.9,2.96],[-.18,2.96],[-.08,1.45]],[0,1.16],[0,.12]),
      detail(ctx,f,c){stitch(ctx,f,F.rgba(c.accent,.95),.022);L(ctx,f,[[-.3,.2],[.3,.2],[.3,.4],[-.3,.4],[-.3,.2]]);L(ctx,f,[[0,.56],[0,1.0]]);L(ctx,f,[[-.92,2.86],[-.18,2.86]]);L(ctx,f,[[.92,2.86],[.18,2.86]]);
        for(const q of[[-.5,.5],[.5,.5],[-.85,.62],[.85,.62]])button(ctx,f.P(q[0],q[1]),f.halfW*.035,c.accent);solid(ctx,f,D25,.016);L(ctx,f,[[-.9,.6],[-.62,.86]]);L(ctx,f,[[.9,.6],[.62,.86]]);},
      over(ctx,f,c){solid(ctx,f,F.shade(c.main,-.15),.09);L(ctx,f,[[-.44,.14],[-.56,-.05]]);L(ctx,f,[[.44,.14],[.56,-.05]]);for(const s of[-1,1])button(ctx,f.P(s*.44,.15),f.halfW*.05,c.accent);}},
    deel:{cat:'full',name:'蒙古袍',from:'蒙古',note:'蒙古袍（deel）立領、斜襟，腰間繫寬腰帶，長袖可保暖，適合草原的寒冷氣候與騎馬。',center:[0,1.2],sleeve:{len:1.04,w0:.4,w1:.32,cuff:'accent'},
      outline:sym([[-.16,-.16],[-.3,-.06],[-1.04,-.01],[-1.1,.2],[-1.06,.5],[-1.12,1.2],[-1.3,2.9]],null,[0,-.18]),
      detail(ctx,f,c){band(ctx,f,-.2,-.06,c.accent,-.4,.4);solid(ctx,f,c.accent,.06);L(ctx,f,[[0,-.06],[-.4,.06],[-.75,.18],[-.9,.4]]);
        for(const q of[[-.3,.04],[-.6,.12],[-.86,.3]])button(ctx,f.P(q[0],q[1]),f.halfW*.04,c.sub);
        band(ctx,f,.45,.64,c.sub);band(ctx,f,2.75,2.9,c.accent);stitch(ctx,f,W55);L(ctx,f,[[-.9,.4],[-.95,2.88]]);},
      over(ctx,f,c){const k=f.P(-.7,.6),r=f.halfW;ctx.setLineDash([]);ctx.fillStyle=c.sub;ctx.beginPath();ctx.moveTo(k.x-r*.06,k.y);ctx.lineTo(k.x-r*.14,k.y+r*.55);ctx.lineTo(k.x+r*.02,k.y+r*.5);ctx.lineTo(k.x+r*.06,k.y);ctx.closePath();ctx.fill();}},
    kente:{cat:'full',name:'肯特布披掛',from:'迦納',note:'肯特布源自迦納的阿散蒂人與埃維人，用窄布條手織後拼接，每種圖紋與顏色都有名稱與意義。',center:[0,1.2],
      outline:[[-1.04,.24],[-.4,.12],[.2,-.06],[.62,-.1],[1.12,-.02],[1.26,.4],[1.18,1.4],[1.22,2.9],[-1.22,2.9],[-1.16,1.4],[-1.07,.6]],
      detail(ctx,f,c){const cols=[c.accent,c.sub,c.main,'#1F1B2E'];let i=0;for(let t=-.15;t<2.95;t+=.22,i++){band(ctx,f,t,t+.07,cols[i%4]);for(let u=-1.3;u<1.35;u+=.32)fillP(ctx,f,[[u,t+.07],[u+.14,t+.07],[u+.14,t+.22],[u,t+.22]],F.rgba(cols[(i+1)%4],.75));}
        solid(ctx,f,'rgba(0,0,0,.25)',.02);L(ctx,f,[[.6,-.06],[-.2,.6],[-.5,1.4]]);L(ctx,f,[[1.0,.1],[.5,1.0],[.4,2.0]]);}},
    /* ---------- 第三批款式 ---------- */
    polo:{cat:'top',name:'POLO 衫',center:[0,.5],sleeve:{len:.3,w0:.36,w1:.31,cuff:true},
      outline:sym([[-.24,-.07],[-1.0,-.01],[-1.05,.13],[-.97,.32],[-.95,.55],[-1.03,1.02]],null,[0,.04]),
      detail(ctx,f,c){fillP(ctx,f,[[-.08,.02],[.08,.02],[.08,.38],[-.08,.38]],F.rgba(c.sub,.9));for(const t of[.12,.26])button(ctx,f.P(0,t),f.halfW*.03,c.accent);
        for(const s of[-1,1])fillP(ctx,f,[[s*.04,-.03],[s*.26,-.1],[s*.38,.1],[s*.08,.1]],c.sub);
        const p=f.P(-.55,.25);ctx.setLineDash([]);ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(p.x,p.y,f.halfW*.06,0,Math.PI*2);ctx.fill();stitch(ctx,f,W55);L(ctx,f,[[-1.1,.95],[1.1,.95]]);}},
    blouse:{cat:'top',name:'荷葉領上衣',center:[0,.45],sleeve:{len:1,w0:.32,w1:.3,shape:'puff'},
      outline:sym([[-.26,-.06],[-1.0,-.01],[-1.04,.14],[-.97,.4],[-.95,.6],[-1.0,.95]],null,[0,.08]),
      detail(ctx,f,c){ctx.setLineDash([]);for(let i=0;i<=8;i++){const u=-.5+i*.125,p=f.P(u,i===0||i===8?-.02:.0+Math.sin(i/8*Math.PI)*.08);ctx.fillStyle=i%2?c.sub:F.shade(c.sub,.2);ctx.beginPath();ctx.arc(p.x,p.y,f.halfW*.1,0,Math.PI*2);ctx.fill();}
        for(let t=.16;t<.9;t+=.09){const p=f.P(0,t);ctx.fillStyle=c.sub;ctx.beginPath();ctx.ellipse(p.x,p.y,f.halfW*.1,f.halfW*.05,0,0,Math.PI*2);ctx.fill();}
        solid(ctx,f,'rgba(0,0,0,.12)',.012);for(const u of[-.5,-.35,.35,.5])L(ctx,f,[[u,.2],[u,.8]]);}},
    sweater:{cat:'top',name:'毛衣',center:[0,.5],sleeve:{len:1,w0:.38,w1:.28,cuff:true},
      outline:sym([[-.26,-.07],[-1.04,-.01],[-1.08,.16],[-1.03,.5],[-1.06,1.08]],null,[0,.04]),
      detail(ctx,f,c){band(ctx,f,.2,.34,F.rgba(c.sub,.9));solid(ctx,f,c.accent,.03);zig(ctx,f,.27,.04,-1.3,1.3,22);band(ctx,f,.98,1.1,c.sub);
        solid(ctx,f,F.shade(c.sub,-.2),.06);L(ctx,f,[[-.26,-.06],[0,.05],[.26,-.06]]);
        solid(ctx,f,'rgba(0,0,0,.14)',.014);for(let u=-1;u<=1;u+=.1)L(ctx,f,[[u,.99],[u,1.09]]);for(const u of[-.45,.45]){zig(ctx,f,.6,.0,u-.06,u+.06,1);for(let t=.42;t<.95;t+=.1)L(ctx,f,[[u-.07,t],[u+.07,t+.05]]);}}},
    bomber:{cat:'top',name:'飛行外套',center:[0,.5],sleeve:{len:1,w0:.4,w1:.3,cuff:'accent'},
      outline:sym([[-.3,-.07],[-1.08,-.01],[-1.12,.18],[-1.07,.5],[-1.04,.86],[-.98,.98]],null,[0,.0]),
      detail(ctx,f,c){band(ctx,f,.86,.98,c.accent);solid(ctx,f,c.sub,.02);for(const t of[.9,.94])L(ctx,f,[[-1.1,t],[1.1,t]]);
        solid(ctx,f,c.accent,.07);L(ctx,f,[[-.3,-.06],[0,.02],[.3,-.06]]);
        solid(ctx,f,'#CFC9C0',.035);L(ctx,f,[[0,.02],[0,.97]]);ctx.setLineDash([f.halfW*.02,f.halfW*.02]);ctx.strokeStyle='#8E877C';ctx.lineWidth=f.halfW*.06;L(ctx,f,[[0,.05],[0,.95]]);
        stitch(ctx,f,W55);L(ctx,f,[[-.75,.55],[-.5,.75]]);L(ctx,f,[[.75,.55],[.5,.75]]);
        fillP(ctx,f,[[-.7,.15],[-.45,.15],[-.45,.3],[-.7,.3]],c.sub);}},
    kurta:{cat:'top',name:'庫爾塔衫',from:'南亞',note:'庫爾塔是南亞常見的寬鬆長上衣，兩側開衩，男女都穿，常搭配長褲。',center:[0,1.0],sleeve:{len:.95,w0:.34,w1:.27},
      outline:sym([[-.18,-.1],[-.3,-.06],[-1.0,-.01],[-1.06,.14],[-1.0,.45],[-1.06,1.0],[-1.14,1.5],[-1.22,2.05]],null,[0,-.12]),
      detail(ctx,f,c){band(ctx,f,-.14,-.04,c.accent,-.4,.4);fillP(ctx,f,[[-.08,-.04],[.08,-.04],[.08,.48],[-.08,.48]],F.rgba(c.sub,.92));
        for(const t of[.08,.2,.32,.44])button(ctx,f.P(0,t),f.halfW*.03,c.accent);solid(ctx,f,c.accent,.03);zig(ctx,f,.52,.03,-.3,.3,8);
        solid(ctx,f,'rgba(0,0,0,.3)',.02);L(ctx,f,[[-1.12,1.35],[-1.2,2.04]]);L(ctx,f,[[1.12,1.35],[1.2,2.04]]);band(ctx,f,1.94,2.06,c.accent);}},
    barong:{cat:'top',name:'巴隆衫',from:'菲律賓',note:'巴隆他加祿是菲律賓的正式服裝，傳統用鳳梨纖維（piña）織成薄透的布，以刺繡裝飾，穿在外面不紮。',center:[0,.55],sleeve:{len:1,w0:.33,w1:.24,cuff:true},
      outline:sym([[-.24,-.07],[-1.02,-.01],[-1.06,.14],[-.98,.45],[-1.02,1.15]],null,[0,.04]),
      detail(ctx,f,c){band(ctx,f,-.2,1.3,'rgba(255,255,255,.22)');solid(ctx,f,c.accent,.025);
        for(const u of[-.35,.35]){L(ctx,f,[[u,.08],[u,1.05]]);for(let t=.14;t<1.05;t+=.16){const p=f.P(u,t),r=f.halfW*.05;ctx.setLineDash([]);ctx.fillStyle=c.accent;for(let k=0;k<4;k++){const a=k*Math.PI/2+.6;ctx.beginPath();ctx.ellipse(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,r*.8,r*.4,a,0,Math.PI*2);ctx.fill();}}}
        for(const t of[.12,.26,.4])button(ctx,f.P(0,t),f.halfW*.03,c.sub);fillP(ctx,f,[[-.24,-.07],[.24,-.07],[.2,.02],[-.2,.02]],c.sub);}},
    jeans:{cat:'bottom',name:'牛仔直筒褲',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.03,1.0],[-.95,2.0],[-.84,2.96],[-.22,2.96],[-.1,1.5]],[0,1.16],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.56,F.shade(c.main,-.1));stitch(ctx,f,F.rgba(c.accent,.95),.022);L(ctx,f,[[-.95,.6],[-.62,.66],[-.5,.85]]);L(ctx,f,[[.95,.6],[.62,.66],[.5,.85]]);
        L(ctx,f,[[0,.56],[0,.92],[.18,1.0],[.2,.58]]);L(ctx,f,[[-.98,1.0],[-.92,2.9]]);L(ctx,f,[[.98,1.0],[.92,2.9]]);
        for(const u of[-.75,-.3,.3,.75]){ctx.setLineDash([]);fillP(ctx,f,[[u-.03,.46],[u+.03,.46],[u+.03,.58],[u-.03,.58]],F.shade(c.main,-.2));}
        band(ctx,f,2.82,2.96,F.shade(c.main,.25));button(ctx,f.P(0,.51),f.halfW*.04,c.accent);}},
    cargo:{cat:'bottom',name:'工作褲',center:[0,1.6],
      outline:sym([[-.95,.46],[-1.06,1.0],[-1.08,2.0],[-.96,2.96],[-.16,2.96],[-.08,1.45]],[0,1.16],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.56,c.sub);for(const s of[-1,1]){fillP(ctx,f,[[s*1.08,1.4],[s*.62,1.4],[s*.62,1.85],[s*1.08,1.85]],F.shade(c.main,-.12));fillP(ctx,f,[[s*1.09,1.36],[s*.6,1.36],[s*.6,1.5],[s*1.09,1.5]],F.shade(c.main,-.22));button(ctx,f.P(s*.85,1.45),f.halfW*.035,c.accent);}
        stitch(ctx,f,W55);L(ctx,f,[[-1.0,2.0],[-.2,2.0]]);L(ctx,f,[[1.0,2.0],[.2,2.0]]);band(ctx,f,2.84,2.96,c.sub);solid(ctx,f,c.accent,.02);L(ctx,f,[[-.1,.56],[-.14,.72]]);L(ctx,f,[[.1,.56],[.14,.72]]);}},
    wrapskirt:{cat:'bottom',name:'圍裹裙',center:[0,1.3],
      outline:sym([[-.95,.46],[-1.04,.95],[-1.3,1.7],[-1.36,2.2]],[0,2.24],[0,.46]),
      detail(ctx,f,c){fillP(ctx,f,[[.55,.48],[1.5,.48],[1.5,2.3],[.1,2.3]],'rgba(0,0,0,.12)');solid(ctx,f,c.sub,.05);L(ctx,f,[[.55,.5],[.4,1.2],[.12,2.22]]);band(ctx,f,.46,.55,c.sub);
        stitch(ctx,f,W55);L(ctx,f,[[-1.32,2.14],[1.32,2.14]]);},
      over(ctx,f,c){const k=f.P(.6,.52),r=f.halfW;ctx.setLineDash([]);ctx.fillStyle=c.accent;ctx.beginPath();ctx.ellipse(k.x-r*.1,k.y-r*.02,r*.12,r*.06,-.4,0,Math.PI*2);ctx.ellipse(k.x+r*.1,k.y-r*.02,r*.12,r*.06,.4,0,Math.PI*2);ctx.fill();ctx.fillRect(k.x-r*.03,k.y,r*.05,r*.4);ctx.fillRect(k.x+r*.02,k.y,r*.05,r*.32);}},
    circle:{cat:'bottom',name:'中長傘裙',center:[0,1.4],
      outline:sym([[-.95,.46],[-1.05,.8],[-1.6,1.6],[-2.0,2.32]],[0,2.4],[0,.46]),
      detail(ctx,f,c){band(ctx,f,.46,.56,c.sub);solid(ctx,f,'rgba(0,0,0,.18)',.016);for(let i=-6;i<=6;i++)L(ctx,f,[[i*.14,.58],[i*.32,2.36]]);band(ctx,f,2.22,2.42,F.rgba(c.accent,.9));}},
    hakama:{cat:'bottom',name:'袴',from:'日本',note:'袴是日本傳統的寬褶褲（也有裙式），穿在和服外面；現在常見於劍道、弓道與畢業典禮。',center:[0,1.5],
      outline:sym([[-.98,.42],[-1.1,.9],[-1.4,2.0],[-1.55,2.9],[-.08,2.9],[-.04,1.9]],[0,1.7],[0,.42]),
      detail(ctx,f,c){band(ctx,f,.42,.54,c.sub);solid(ctx,f,'rgba(0,0,0,.28)',.03);for(const u of[-.75,-.45,-.18,.18,.45,.75])L(ctx,f,[[u,.55],[u*1.6,2.88]]);
        solid(ctx,f,c.sub,.05);L(ctx,f,[[-.9,.46],[0,.6],[.9,.46]]);}},
    shirtdress:{cat:'full',name:'襯衫洋裝',center:[0,1.0],sleeve:{len:.32,w0:.34,w1:.3,cuff:true},
      outline:sym([[-.24,-.07],[-1.0,-.01],[-1.05,.13],[-.95,.32],[-.9,.5],[-1.05,.95],[-1.3,1.6],[-1.42,2.06]],[0,2.1],[0,.06]),
      detail(ctx,f,c){for(const s of[-1,1])fillP(ctx,f,[[s*.04,.02],[s*.26,-.09],[s*.38,.12],[s*.08,.16]],c.sub);solid(ctx,f,F.rgba(c.sub,.9),.025);L(ctx,f,[[0,.08],[0,2.06]]);
        for(const t of[.2,.35,.7,1.0,1.3,1.6])button(ctx,f.P(.06,t),f.halfW*.035,c.accent);band(ctx,f,.47,.56,c.sub);
        const k=f.P(.06,.515),r=f.halfW;ctx.setLineDash([]);ctx.strokeStyle=c.accent;ctx.lineWidth=r*.03;ctx.strokeRect(k.x-r*.08,k.y-r*.06,r*.16,r*.12);
        stitch(ctx,f,W55);for(const s of[-1,1])L(ctx,f,[[s*.75,.18],[s*.4,.18],[s*.4,.36],[s*.75,.36],[s*.75,.18]]);}},
    slipdress:{cat:'full',name:'細肩帶洋裝',center:[0,1.1],
      outline:sym([[-.22,.13],[-.95,.08],[-1.0,.3],[-.92,.5],[-1.05,1.0],[-1.12,1.8],[-1.15,2.5]],null,[0,.22]),
      detail(ctx,f,c){solid(ctx,f,'rgba(255,255,255,.22)',.05);for(const u of[-.6,-.2,.2,.6])L(ctx,f,[[u,.4],[u*1.2,2.45]]);band(ctx,f,2.36,2.5,F.rgba(c.sub,.9));solid(ctx,f,c.accent,.025);zig(ctx,f,2.36,.025,-1.3,1.3,26);
        solid(ctx,f,c.sub,.04);L(ctx,f,[[-.95,.1],[-.22,.15],[0,.23],[.22,.15],[.95,.1]]);},
      over(ctx,f,c){solid(ctx,f,c.sub,.04);L(ctx,f,[[-.5,.12],[-.55,-.06]]);L(ctx,f,[[.5,.12],[.55,-.06]]);}},
    dirndl:{cat:'full',name:'迪恩德爾',from:'德國・奧地利',note:'迪恩德爾是德國南部與奧地利阿爾卑斯山區的傳統服裝：緊身胸衣、白襯衫、寬裙和圍裙。',center:[0,1.1],sleeve:{len:.28,w0:.42,w1:.36,shape:'puff'},sleeveDefault:{main:'#F7F2E8',sub:'#FFFFFF'},
      outline:sym([[-.3,-.06],[-1.0,-.01],[-1.04,.14],[-.95,.34],[-.9,.5],[-1.2,.9],[-1.6,2.0],[-1.7,2.4]],[0,2.44],[0,.1]),
      detail(ctx,f,c,L0){fillP(ctx,f,[[-1.1,-.1],[1.1,-.1],[1.1,.06],[.5,.2],[-.5,.2],[-1.1,.06]],'#F7F2E8');
        solid(ctx,f,'rgba(0,0,0,.12)',.012);for(const u of[-.3,-.15,0,.15,.3])L(ctx,f,[[u,-.04],[u,.16]]);
        solid(ctx,f,c.accent,.025);for(let t=.22;t<.48;t+=.07){L(ctx,f,[[-.12,t],[.12,t+.07]]);L(ctx,f,[[.12,t],[-.12,t+.07]]);}
        fillP(ctx,f,[[-.6,.54],[.6,.54],[.85,2.2],[-.85,2.2]],pat(ctx,f,L0,swap(c)));solid(ctx,f,'rgba(0,0,0,.15)',.014);for(const u of[-.4,0,.4])L(ctx,f,[[u,.6],[u*1.3,2.15]]);
        band(ctx,f,.48,.56,c.sub);solid(ctx,f,'rgba(0,0,0,.18)',.016);for(const u of[-1.3,-1.0,1.0,1.3])L(ctx,f,[[u*.8,.6],[u,2.38]]);},
      over(ctx,f,c){const k=f.P(-.55,.53),r=f.halfW;ctx.setLineDash([]);ctx.fillStyle=c.sub;ctx.beginPath();ctx.ellipse(k.x-r*.1,k.y,r*.12,r*.06,-.4,0,Math.PI*2);ctx.ellipse(k.x+r*.1,k.y,r*.12,r*.06,.4,0,Math.PI*2);ctx.fill();ctx.fillRect(k.x-r*.05,k.y,r*.05,r*.42);ctx.fillRect(k.x+r*.02,k.y,r*.05,r*.36);}},
    kebaya:{cat:'full',name:'可巴雅',from:'印尼・馬來西亞',note:'可巴雅是東南亞（印尼、馬來西亞、新加坡等地）的傳統上衣，常有蕾絲或刺繡，搭配蠟染長裙。',center:[0,1.2],sleeve:{len:1,w0:.3,w1:.22},
      outline:sym([[-.26,-.06],[-1.0,-.01],[-1.04,.14],[-.96,.4],[-1.02,.9],[-1.06,1.8],[-1.0,2.9]],null,[0,.4]),
      detail(ctx,f,c,L0){fillP(ctx,f,[[-2,1.08],[2,1.08],[2,3.0],[-2,3.0]],F.pattern(ctx,'batik',swap(c),L0.fabScale,f.angle,f.halfW));
        solid(ctx,f,'rgba(0,0,0,.25)',.02);L(ctx,f,[[.5,1.1],[.3,2.88]]);band(ctx,f,2.78,2.9,c.accent);
        solid(ctx,f,c.sub,.05);zig(ctx,f,1.06,.03,-1.1,1.1,26);L(ctx,f,[[-.26,-.05],[0,.4]]);L(ctx,f,[[.26,-.05],[0,.4]]);
        for(const t of[.48,.64,.8]){const p=f.P(0,t),r=f.halfW*.05;ctx.setLineDash([]);ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();}
        solid(ctx,f,c.accent,.012);L(ctx,f,[[0,.48],[0,.8]]);}}

  };

  /* 穿法：這些上衣和下身一起穿時，預設紮進去（惠皮爾在瓜地馬拉也常紮進長裙裡） */
  for(const k of['tee','shirt','wrap','cami','offsh','huipil','crop','polo','blouse'])G[k].tuck=true;
  for(const k of['jacket','deco','cardigan','trench','vest','poncho','hoodie','dashiki','bomber','kurta','barong'])G[k].outer=true;
  for(const k in G)G[k].topT=Math.min(...G[k].outline.map(p=>p[1]));

  /* ===================== 配件 ===================== */
  const PR={
    hat:{name:'帽子',at:[0,-.6],tk:.5,draw(ctx,c){const p=new Path2D();p.ellipse(0,16,84,16,0,0,Math.PI*2);p.rect(-40,-34,80,50);return{p,paint(){ctx.setLineDash([]);
      ctx.fillStyle=F.shade(c.main,-.15);ctx.beginPath();ctx.ellipse(0,16,84,16,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=c.fab;ctx.beginPath();ctx.moveTo(-38,14);ctx.bezierCurveTo(-42,-40,42,-40,38,14);ctx.closePath();ctx.fill();
      ctx.fillStyle=c.accent;ctx.fillRect(-39,0,78,10);ctx.fillStyle=c.sub;ctx.beginPath();ctx.arc(24,4,8,0,Math.PI*2);ctx.fill();}};}},
    necklace:{name:'項鍊',at:[0,.08],tk:.7,draw(ctx,c){const p=new Path2D();p.rect(-46,-32,92,82);return{p,paint(){ctx.setLineDash([]);
      for(let i=0;i<=16;i++){const a=Math.PI*(i/16);const x=-Math.cos(a)*42,y=-26+Math.sin(a)*52;ctx.fillStyle=i%2?c.accent:c.sub;ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill();}
      ctx.fillStyle=c.main;ctx.beginPath();ctx.moveTo(0,28);ctx.lineTo(10,40);ctx.lineTo(0,52);ctx.lineTo(-10,40);ctx.closePath();ctx.fill();ctx.strokeStyle=c.accent;ctx.lineWidth=2;ctx.stroke();}};}},
    bowtie:{name:'領結',at:[0,-.02],draw(ctx,c){const p=new Path2D();p.moveTo(-34,-16);p.lineTo(0,0);p.lineTo(-34,16);p.closePath();p.moveTo(34,-16);p.lineTo(0,0);p.lineTo(34,16);p.closePath();p.rect(-8,-9,16,18);
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.fillStyle=F.shade(c.main,-.3);ctx.fillRect(-8,-9,16,18);ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=1.5;ctx.stroke(p);}};}},
    tie:{name:'領帶',at:[0,.3],tk:.55,draw(ctx,c){const p=new Path2D();p.moveTo(-9,-40);p.lineTo(9,-40);p.lineTo(6,-28);p.lineTo(16,86);p.lineTo(0,104);p.lineTo(-16,86);p.lineTo(-6,-28);p.closePath();
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.save();ctx.clip(p);ctx.strokeStyle=F.rgba(c.sub,.6);ctx.lineWidth=5;for(let y=-40;y<110;y+=18){ctx.beginPath();ctx.moveTo(-20,y);ctx.lineTo(20,y+16);ctx.stroke();}ctx.restore();
        ctx.fillStyle=F.shade(c.main,-.3);ctx.fillRect(-9,-40,18,12);}};}},
    scarf:{name:'領巾',at:[0,-.02],draw(ctx,c){const p=new Path2D();p.moveTo(-30,-8);p.lineTo(30,-8);p.lineTo(8,8);p.lineTo(18,46);p.lineTo(4,42);p.lineTo(0,14);p.lineTo(-4,42);p.lineTo(-18,46);p.lineTo(-8,8);p.closePath();return{p,paint(){ctx.fillStyle=c.fab;ctx.fill(p);ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(0,4,9,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=2;ctx.setLineDash([3,3]);ctx.stroke(p);ctx.setLineDash([]);}};}},
    shawl:{name:'披肩',at:[0,.06],tk:.34,draw(ctx,c){const p=new Path2D();p.moveTo(-118,-18);p.quadraticCurveTo(0,-34,118,-18);p.lineTo(126,150);p.lineTo(92,150);p.lineTo(80,30);p.quadraticCurveTo(0,120,-80,30);p.lineTo(-92,150);p.lineTo(-126,150);p.closePath();
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.save();ctx.clip(p);ctx.fillStyle=F.rgba(c.accent,.85);for(const y of[10,40])ctx.fillRect(-140,y,280,8);ctx.restore();
        ctx.strokeStyle=c.accent;ctx.lineWidth=2;for(const x0 of[-126,92])for(let x=x0;x<=x0+34;x+=5){ctx.beginPath();ctx.moveTo(x,150);ctx.lineTo(x,166);ctx.stroke();}}};}},
    belt:{name:'腰帶',at:[0,.53],tk:.38,belt:true,draw(ctx,c,f){const w=(f.waistHalf/f.halfW)*100*1.06;const p=new Path2D();p.rect(-w,-8,w*2,16);return{p,paint(){ctx.fillStyle=c.fab;ctx.fill(p);ctx.strokeStyle=c.accent;ctx.lineWidth=5;ctx.strokeRect(-12,-12,24,24);ctx.setLineDash([4,3]);ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-w,-5);ctx.lineTo(w,-5);ctx.moveTo(-w,5);ctx.lineTo(w,5);ctx.stroke();ctx.setLineDash([]);}};}},
    sash:{name:'斜背帶',at:[0,.5],tk:.3,draw(ctx,c){const p=new Path2D();p.moveTo(64,-150);p.lineTo(96,-136);p.lineTo(-70,140);p.lineTo(-100,124);p.closePath();
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.strokeStyle=c.accent;ctx.lineWidth=3;ctx.setLineDash([6,4]);ctx.stroke(p);ctx.setLineDash([]);}};}},
    brooch:{name:'胸花',at:[-.5,.2],draw(ctx,c){const p=new Path2D();p.arc(0,0,22,0,Math.PI*2);return{p,paint(){ctx.setLineDash([]);
      for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.fillStyle=i%2?c.fab:F.shade(c.main,.25);ctx.beginPath();ctx.ellipse(Math.cos(a)*11,Math.sin(a)*11,11,7,a,0,Math.PI*2);ctx.fill();}
      ctx.fillStyle=c.sub;ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.fillStyle=c.main;ctx.beginPath();ctx.ellipse(16,22,10,5,.8,0,Math.PI*2);ctx.fill();}};}},
    patch:{name:'布章',at:[.55,.3],draw(ctx,c){const p=new Path2D();p.arc(0,0,18,0,Math.PI*2);return{p,paint(){ctx.fillStyle=c.fab;ctx.fill(p);ctx.setLineDash([3,2.5]);ctx.strokeStyle=c.accent;ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,14,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=c.sub;ctx.beginPath();for(let i=0;i<10;i++){const r=i%2?4:10,a=-Math.PI/2+i*Math.PI/5;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();}};}},
    buttons:{name:'鈕扣',at:[0,.72],draw(ctx,c){const p=new Path2D();p.rect(-10,-38,20,76);return{p,paint(){for(const y of[-26,0,26])button(ctx,{x:0,y},8,c.accent);}};}},
    pocket:{name:'口袋',at:[.55,.86],draw(ctx,c){const p=new Path2D();p.rect(-22,-16,44,40);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.fillStyle=F.shade(c.main,-.2);ctx.fillRect(-23,-18,46,12);ctx.setLineDash([3,2.5]);ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=1.5;ctx.strokeRect(-18,-2,36,22);ctx.setLineDash([]);button(ctx,{x:0,y:-12},4,c.accent);}};}},
    epaulette:{name:'肩飾',at:[-.86,.03],draw(ctx,c){const p=new Path2D();p.rect(-24,-8,48,28);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fillRect(-24,-8,48,12);ctx.strokeStyle=c.accent;ctx.lineWidth=2;for(let x=-22;x<=22;x+=4){ctx.beginPath();ctx.moveTo(x,4);ctx.lineTo(x,20);ctx.stroke();}button(ctx,{x:16,y:-2},4,c.sub);}};}},
    fan:{name:'扇子',at:[1.45,.7],tk:.75,draw(ctx,c){const p=new Path2D();p.moveTo(0,30);p.arc(0,30,58,-Math.PI*.85,-Math.PI*.15);p.closePath();return{p,paint(){ctx.setLineDash([]);
      for(let i=0;i<8;i++){const a0=-Math.PI*.85+i*Math.PI*.7/8,a1=a0+Math.PI*.7/8;ctx.fillStyle=i%2?c.fab:c.sub;ctx.beginPath();ctx.moveTo(0,30);ctx.arc(0,30,58,a0,a1);ctx.closePath();ctx.fill();}
      ctx.strokeStyle=c.accent;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,30,56,-Math.PI*.85,-Math.PI*.15);ctx.stroke();ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(0,30,5,0,Math.PI*2);ctx.fill();}};}},
    bag:{name:'包袋',at:[1.4,1.0],draw(ctx,c){const p=new Path2D();p.moveTo(-30,-10);p.lineTo(30,-10);p.lineTo(36,34);p.lineTo(-36,34);p.closePath();p.moveTo(-14,-10);p.arc(0,-10,14,Math.PI,0);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;const b=new Path2D();b.moveTo(-30,-10);b.lineTo(30,-10);b.lineTo(36,34);b.lineTo(-36,34);b.closePath();ctx.fill(b);
      ctx.strokeStyle=c.sub;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,-10,16,Math.PI,0);ctx.stroke();ctx.fillStyle=c.accent;ctx.fillRect(-30,2,60,6);ctx.setLineDash([3,3]);ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1.5;ctx.stroke(b);ctx.setLineDash([]);}};}},
    beret:{name:'貝雷帽',at:[-.12,-.66],tk:.6,draw(ctx,c){const p=new Path2D();p.ellipse(0,0,62,22,-.15,0,Math.PI*2);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.fillStyle=F.shade(c.main,-.25);ctx.beginPath();ctx.ellipse(4,12,44,7,-.15,0,Math.PI*2);ctx.fill();ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(-6,-20,5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#1F1B2E';ctx.lineWidth=2;ctx.stroke(p);}};}},
    glasses:{name:'太陽眼鏡',at:[0,-.45],tk:1.2,draw(ctx,c){const p=new Path2D();p.rect(-36,-12,72,26);return{p,paint(){ctx.setLineDash([]);for(const x of[-18,18]){ctx.fillStyle=F.rgba(F.shade(c.accent,-.55),.92);ctx.beginPath();ctx.ellipse(x,0,15,11,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=c.main;ctx.lineWidth=3;ctx.stroke();ctx.fillStyle='rgba(255,255,255,.45)';ctx.beginPath();ctx.ellipse(x-5,-4,4,2.5,-.5,0,Math.PI*2);ctx.fill();}
      ctx.strokeStyle=c.main;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-4,-2);ctx.quadraticCurveTo(0,-6,4,-2);ctx.stroke();}};}},
    longscarf:{name:'長圍巾',at:[0,.02],tk:.42,draw(ctx,c){const p=new Path2D();p.moveTo(-50,-22);p.quadraticCurveTo(0,-34,50,-22);p.lineTo(52,6);p.quadraticCurveTo(0,22,-52,6);p.closePath();p.moveTo(14,0);p.lineTo(44,0);p.lineTo(52,150);p.lineTo(20,152);p.closePath();p.moveTo(-6,4);p.lineTo(22,6);p.lineTo(4,120);p.lineTo(-22,116);p.closePath();
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.save();ctx.clip(p);ctx.fillStyle=F.rgba(c.sub,.6);for(let y=-30;y<160;y+=22)ctx.fillRect(-60,y,120,8);ctx.restore();ctx.strokeStyle='rgba(31,27,46,.6)';ctx.lineWidth=1.5;ctx.stroke(p);
        ctx.strokeStyle=c.accent;ctx.lineWidth=2;for(let x=22;x<=50;x+=5){ctx.beginPath();ctx.moveTo(x,151);ctx.lineTo(x,164);ctx.stroke();}for(let x=-20;x<=2;x+=5){ctx.beginPath();ctx.moveTo(x,118);ctx.lineTo(x-1,130);ctx.stroke();}}};}},
    lei:{name:'花環',at:[0,.12],tk:.62,draw(ctx,c){const p=new Path2D();p.rect(-56,-34,112,100);return{p,paint(){ctx.setLineDash([]);for(let i=0;i<=18;i++){const a=Math.PI*(i/18),x=-Math.cos(a)*50,y=-28+Math.sin(a)*86;
      for(let k=0;k<5;k++){const b=k*Math.PI*2/5;ctx.fillStyle=[c.accent,c.sub,c.main][i%3];ctx.beginPath();ctx.ellipse(x+Math.cos(b)*5,y+Math.sin(b)*5,5,3.5,b,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#FFD23F';ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.fill();}}};}}
,
    strawhat:{name:'草帽',at:[0,-.64],tk:.45,draw(ctx,c){const p=new Path2D();p.ellipse(0,14,104,18,0,0,Math.PI*2);p.rect(-40,-30,80,44);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.beginPath();ctx.ellipse(0,14,104,18,0,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.moveTo(-40,12);ctx.bezierCurveTo(-44,-36,44,-36,40,12);ctx.closePath();ctx.fill();ctx.fillStyle='rgba(0,0,0,.12)';ctx.beginPath();ctx.ellipse(0,14,104,18,0,0,Math.PI);ctx.fill();ctx.fillStyle=c.accent;ctx.fillRect(-41,0,82,9);ctx.strokeStyle='rgba(31,27,46,.45)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,14,104,18,0,0,Math.PI*2);ctx.stroke();}};}},
    cap:{name:'棒球帽',at:[0,-.62],tk:.6,draw(ctx,c){const p=new Path2D();p.ellipse(0,0,46,34,0,Math.PI,0);p.ellipse(0,6,52,12,0,0,Math.PI*2);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.beginPath();ctx.ellipse(0,4,46,36,0,Math.PI,0);ctx.closePath();ctx.fill();
      ctx.fillStyle=c.sub;ctx.beginPath();ctx.ellipse(0,8,54,11,0,0,Math.PI);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1.5;for(const x of[-16,16]){ctx.beginPath();ctx.moveTo(0,-32);ctx.quadraticCurveTo(x*1.5,-10,x*1.6,4);ctx.stroke();}
      ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(0,-31,4,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(0,-12,7,0,Math.PI*2);ctx.fill();}};}},
    nonla:{name:'斗笠',from:'越南',note:'越南斗笠（nón lá）用棕櫚葉編成，可遮陽擋雨，也常和越南長衫一起出現。',at:[0,-.7],tk:.45,draw(ctx,c){const p=new Path2D();p.moveTo(0,-62);p.lineTo(106,14);p.lineTo(-106,14);p.closePath();return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);
      ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=1.2;for(let k=1;k<6;k++){const y=-62+k*13,w=(y+62)/76*106;ctx.beginPath();ctx.moveTo(-w,y);ctx.quadraticCurveTo(0,y+4,w,y);ctx.stroke();}
      ctx.strokeStyle=c.accent;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-30,14);ctx.quadraticCurveTo(0,70,30,14);ctx.stroke();ctx.strokeStyle='rgba(31,27,46,.45)';ctx.lineWidth=1.5;ctx.stroke(p);}};}},
    beanie:{name:'毛線帽',at:[0,-.64],tk:.6,draw(ctx,c){const p=new Path2D();p.ellipse(0,0,46,40,0,Math.PI,0);p.rect(-46,-4,92,18);p.arc(0,-44,10,0,Math.PI*2);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.beginPath();ctx.ellipse(0,0,46,40,0,Math.PI,0);ctx.closePath();ctx.fill();
      ctx.fillStyle=c.sub;ctx.fillRect(-46,-4,92,18);ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=1.5;for(let x=-42;x<=42;x+=7){ctx.beginPath();ctx.moveTo(x,-3);ctx.lineTo(x,13);ctx.stroke();}
      ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(0,-44,11,0,Math.PI*2);ctx.fill();}};}},
    bandana:{name:'頭帶',at:[0,-.55],tk:.8,draw(ctx,c){const p=new Path2D();p.moveTo(-44,-8);p.quadraticCurveTo(0,-18,44,-8);p.lineTo(44,8);p.quadraticCurveTo(0,0,-44,8);p.closePath();p.moveTo(40,0);p.lineTo(64,18);p.lineTo(56,26);p.closePath();
      return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fill(p);ctx.fillStyle=c.accent;for(const x of[-28,-8,12,32]){ctx.beginPath();ctx.arc(x,-4,2.5,0,Math.PI*2);ctx.fill();}ctx.strokeStyle='rgba(31,27,46,.4)';ctx.lineWidth=1.2;ctx.stroke(p);}};}},
    pearls:{name:'珍珠項鍊',at:[0,.06],tk:.75,draw(ctx,c){const p=new Path2D();p.rect(-48,-30,96,72);return{p,paint(){ctx.setLineDash([]);for(const[r0,n]of[[40,18],[50,22]])for(let i=0;i<=n;i++){const a=Math.PI*(i/n),x=-Math.cos(a)*r0*1.05,y=-24+Math.sin(a)*r0*1.15;
      const g=ctx.createRadialGradient(x-1.5,y-1.5,.5,x,y,5);g.addColorStop(0,'#FFFFFF');g.addColorStop(.6,F.shade(c.sub,.6));g.addColorStop(1,F.shade(c.sub,.1));ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.fill();}}};}},
    apron:{name:'圍裙',at:[0,.9],tk:.3,draw(ctx,c){const p=new Path2D();p.rect(-38,-130,76,70);p.rect(-72,-60,144,210);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;ctx.fillRect(-38,-130,76,72);ctx.fillRect(-72,-62,144,212);
      ctx.fillStyle=c.sub;ctx.fillRect(-80,-66,160,12);ctx.fillRect(-46,40,40,34);ctx.fillRect(8,40,40,34);ctx.strokeStyle=c.accent;ctx.lineWidth=3;ctx.setLineDash([5,4]);ctx.strokeRect(-72,-62,144,212);ctx.strokeRect(-38,-130,76,70);ctx.setLineDash([]);
      ctx.strokeStyle=c.sub;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-36,-128);ctx.lineTo(-56,-190);ctx.moveTo(36,-128);ctx.lineTo(56,-190);ctx.stroke();}};}},
    hairbow:{name:'蝴蝶結',at:[.3,-.72],tk:1,draw(ctx,c){const p=new Path2D();p.moveTo(0,0);p.bezierCurveTo(-30,-26,-44,10,0,0);p.bezierCurveTo(30,-26,44,10,0,0);p.rect(-7,-7,14,14);return{p,paint(){ctx.setLineDash([]);ctx.fillStyle=c.fab;
      ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-34,-30,-48,14,0,0);ctx.fill();ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(34,-30,48,14,0,0);ctx.fill();ctx.fillRect(-4,2,6,22);ctx.fillRect(2,2,6,18);ctx.fillStyle=c.accent;ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();}};}}

  };

  /* 袖子：沿手臂鏈取樣，兩側依法向量展開寬度 */
  function sleevePath(f,side,sl){const ch=side<0?f.arms.L:f.arms.R,N=12,A=[],B=[];
    for(let i=0;i<=N;i++){const s=sl.len*i/N,c=armAt(ch,s),d=armDir(ch,s),n={x:-d.y,y:d.x};
      let w=(sl.w0+(sl.w1-sl.w0)*i/N)*f.halfW*(f.fitK||1);if(sl.shape==='puff')w*=1+.4*Math.sin(Math.PI*i/N);
      A.push({x:c.x+n.x*w,y:c.y+n.y*w});B.push({x:c.x-n.x*w,y:c.y-n.y*w});}
    const cap=f.P(side*.72,-.03);return{path:smoothPath([...A,...B.reverse(),cap]),end:[A[N],B[0]],ch};}
  function drawSleeve(ctx,f,L0,def,side){const sl=def.sleeve,sp=L0.sleeve||{},c=sp.colors||L0.colors,fab=sp.fabric||L0.fabric;
    const r=sleevePath(f,side,sl),p=r.path;ctx.save();ctx.globalAlpha*=sp.opacity??1;solidBase(ctx,f,p,c.main);
    ctx.fillStyle=F.pattern(ctx,fab,c,sp.fabScale||L0.fabScale,f.angle,f.halfW);ctx.fill(p);ctx.clip(p);
    const a=armAt(r.ch,0),b=armAt(r.ch,sl.len),g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,'rgba(0,0,0,.25)');g.addColorStop(.35,'rgba(255,255,255,.05)');g.addColorStop(1,'rgba(0,0,0,.15)');ctx.fillStyle=g;ctx.fill(p);
    const [e1,e2]=r.end;
    if(sl.cuff){const k=sl.len-.1,q=armAt(r.ch,k),d=armDir(r.ch,k),n={x:-d.y,y:d.x},w=sl.w1*f.halfW*1.3;ctx.fillStyle=sl.cuff==='accent'?c.accent:c.sub;ctx.beginPath();ctx.moveTo(q.x+n.x*w,q.y+n.y*w);ctx.lineTo(q.x-n.x*w,q.y-n.y*w);ctx.lineTo(e2.x-d.x*f.halfW,e2.y-d.y*f.halfW+0);ctx.lineTo(e1.x+d.x*f.halfW,e1.y+d.y*f.halfW);ctx.closePath();ctx.fill();}
    if(sl.stripes){for(let i=0;i<4;i++){const k=sl.len*(.55+i*.09),q=armAt(r.ch,k),d=armDir(r.ch,k),n={x:-d.y,y:d.x},w=sl.w1*f.halfW*1.6;ctx.strokeStyle=[c.accent,'#FF6B5B','#19C3B1','#FFC93C'][i];ctx.lineWidth=f.halfW*.06;ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(q.x+n.x*w,q.y+n.y*w);ctx.lineTo(q.x-n.x*w,q.y-n.y*w);ctx.stroke();}}
    if(sl.shape==='puff'){ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=f.halfW*.016;ctx.setLineDash([]);for(const k of[-.5,0,.5]){const q0=armAt(r.ch,0),d0=armDir(r.ch,0),n0={x:-d0.y,y:d0.x},w0=sl.w0*f.halfW;ctx.beginPath();ctx.moveTo(q0.x+n0.x*w0*k,q0.y+n0.y*w0*k);ctx.lineTo((e1.x+e2.x)/2+(e1.x-e2.x)/2*k,(e1.y+e2.y)/2+(e1.y-e2.y)/2*k);ctx.stroke();}}
    stitch(ctx,f,sl.raw?'rgba(255,255,255,.8)':W55);ctx.beginPath();const m1=lerp(e1,e2,.08),m2=lerp(e1,e2,.92),d=armDir(r.ch,sl.len);ctx.moveTo(m1.x-d.x*f.halfW*.07,m1.y-d.y*f.halfW*.07);ctx.lineTo(m2.x-d.x*f.halfW*.07,m2.y-d.y*f.halfW*.07);ctx.stroke();
    ctx.setLineDash([f.halfW*.045,f.halfW*.045]);ctx.strokeStyle=F.rgba(c.accent,.55);ctx.lineWidth=f.halfW*.03;ctx.stroke(p);ctx.restore();
    contour(ctx,f,p,c.main);return p;}

  /* 依圖層與錨點畫出一件服裝或配件；回傳 hit test 用的路徑與矩陣 */
  /* 配件也能選布：c.fab 是用配件顏色做成的布料圖樣（配件座標裡 100＝半肩寬） */
  function propColors(ctx,L0){return Object.assign({},L0.colors,{fab:F.pattern(ctx,L0.fabric||'solid',L0.colors,L0.fabScale||1,0,100)});}
  /* 版型：修身（<1）／寬鬆（>1）只改變衣服的寬度，不改長度 */
  function fitFrame(f,k){const g=Object.create(f);g.P=(u,t)=>f.P(u*k,t);g.fitK=k;return g;}
  function drawLayer(ctx,L0,f,opt){
    opt=opt||{};const c=L0.colors,isG=L0.kind==='garment',def=isG?G[L0.type]:PR[L0.type];if(!def)return null;
    if(isG&&L0.fit&&L0.fit!==1)f=fitFrame(f,L0.fit);
    const base=isG?f.P(def.center[0],def.center[1]):f.P(def.at[0],def.at[1]);
    let m=new DOMMatrix().translateSelf(base.x+L0.dx*f.halfW,base.y+L0.dy*f.halfW).rotateSelf(L0.rot+(isG?0:f.angle*180/Math.PI)).scaleSelf(L0.scale,L0.scale);
    if(isG)m=m.translateSelf(-base.x,-base.y);else{const k=f.halfW/100;m=m.scaleSelf(k,k);}
    ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.globalAlpha=L0.opacity*(opt.alpha??1);
    let path;const extra=[];
    if(isG){path=smoothPath(def.outline.map(([u,t])=>f.P(u,t)));
      const tk=def.cat==='top'&&opt.tuckAt!=null?opt.tuckAt:null;ctx.save();
      /* 紮進去：上衣只畫到下身的腰頭，腰線微微蓬起 */
      if(tk!=null)ctx.clip(smoothPath([[-3.5,-2],[3.5,-2],[3.5,tk],[1.6,tk+.015],[.8,tk+.03],[0,tk+.035],[-.8,tk+.03],[-1.6,tk+.015],[-3.5,tk]].map(([u,t])=>f.P(u,t))));
      if(def.under)def.under(ctx,f,c,L0);
      solidBase(ctx,f,path,c.main);
      ctx.fillStyle=pat(ctx,f,L0,c);ctx.fill(path);
      ctx.save();ctx.clip(path);const g=ctx.createLinearGradient(f.LS.x,0,f.RS.x,0);g.addColorStop(0,'rgba(0,0,0,.22)');g.addColorStop(.45,'rgba(255,255,255,.06)');g.addColorStop(1,'rgba(0,0,0,.25)');ctx.fillStyle=g;ctx.fill(path);
      def.detail(ctx,f,c,L0);ctx.setLineDash([f.halfW*.045,f.halfW*.045]);ctx.strokeStyle=F.rgba(c.accent,.55);ctx.lineWidth=f.halfW*.03;ctx.stroke(path);
      if(tk!=null){ctx.setLineDash([]);ctx.strokeStyle='rgba(0,0,0,.16)';ctx.lineWidth=f.halfW*.016;for(const u of[-.7,-.35,0,.35,.7]){const a=f.P(u-.06,tk-.1),b=f.P(u,tk-.01),d=f.P(u+.06,tk-.1);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(b.x,b.y+f.halfW*.03,d.x,d.y);ctx.stroke();}}
      ctx.restore();
      contour(ctx,f,path,c.main);
      if(def.over)def.over(ctx,f,c,L0);ctx.setLineDash([]);ctx.restore();
      if(def.sleeve&&(!L0.sleeve||L0.sleeve.visible!==false)){for(const s of[-1,1])extra.push(drawSleeve(ctx,f,L0,def,s));}}
    else{const r=def.draw(ctx,propColors(ctx,L0),f);path=r.p;r.paint();ctx.setLineDash([]);}
    ctx.restore();
    if(opt.selected){ctx.save();ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);const s=Math.hypot(m.a,m.b);ctx.setLineDash([8/s,6/s]);for(const pp of[path,...extra]){ctx.strokeStyle='#1F1B2E';ctx.lineWidth=5/s;ctx.stroke(pp);ctx.strokeStyle='#D4F23A';ctx.lineWidth=2.5/s;ctx.stroke(pp);}ctx.restore();}
    return{path,extra,m};
  }

  /* ===================== 虛擬人台（網頁繪製，非照片、非鏡頭） ===================== */
  function tube(ctx,ch,s0,s1,w0,w1){const N=10,A=[],B=[];for(let i=0;i<=N;i++){const s=s0+(s1-s0)*i/N,c=armAt(ch,s),d=armDir(ch,s),n={x:-d.y,y:d.x},w=w0+(w1-w0)*i/N;A.push({x:c.x+n.x*w,y:c.y+n.y*w});B.push({x:c.x-n.x*w,y:c.y-n.y*w});}return smoothPath([...A,...B.reverse()]);}
  function drawMannequin(ctx,f,o){o=o||{};const P=f.P,h=f.halfW,skin=o.skin||'#DEDAE4',edge='#A49DB4';
    ctx.save();ctx.setLineDash([]);
    const grad=(a,b)=>{const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,F.shade(skin,-.12));g.addColorStop(.45,skin);g.addColorStop(1,F.shade(skin,-.16));return g;};
    const paint=(p,g)=>{ctx.fillStyle=g;ctx.fill(p);ctx.strokeStyle=edge;ctx.lineWidth=Math.max(1,h*.02);ctx.stroke(p);};
    // 底座與支架
    const foot=P(0,3.12);ctx.fillStyle='rgba(31,27,46,.12)';ctx.beginPath();ctx.ellipse(foot.x,foot.y+h*.12,h*1.3,h*.16,0,0,Math.PI*2);ctx.fill();
    // 腿
    for(const s of[-1,1]){const leg=smoothPath([[s*.12,1.05],[s*1.0,1.0],[s*.94,1.5],[s*.82,2.0],[s*.74,2.5],[s*.66,2.98],[s*.7,3.1],[s*.3,3.12],[s*.36,2.98],[s*.34,2.5],[s*.3,2.0],[s*.16,1.5]].map(([u,t])=>P(u,t)));paint(leg,grad(P(s*1,2),P(s*.1,2)));
      ctx.strokeStyle=F.rgba(edge,.6);ctx.lineWidth=h*.015;const k=P(s*.56,2.0);ctx.beginPath();ctx.ellipse(k.x,k.y,h*.16,h*.07,0,0,Math.PI*2);ctx.stroke();}
    // 手臂
    for(const ch of[f.arms.L,f.arms.R]){paint(tube(ctx,ch,.02,1.02,h*.21,h*.13),grad(ch[0],ch[2]));const hand=armAt(ch,1.16),d=armDir(ch,1.1);ctx.fillStyle=F.shade(skin,-.05);ctx.beginPath();ctx.ellipse(hand.x,hand.y,h*.12,h*.18,Math.atan2(d.y,d.x)-Math.PI/2,0,Math.PI*2);ctx.fill();ctx.stroke();
      const el=armAt(ch,.5);ctx.strokeStyle=F.rgba(edge,.6);ctx.beginPath();ctx.arc(el.x,el.y,h*.09,0,Math.PI*2);ctx.stroke();}
    // 軀幹
    const torso=smoothPath([[-.2,-.2],[-.24,-.08],[-.62,-.06],[-.98,-.02],[-1.06,.12],[-1.0,.3],[-.98,.5],[-1.02,.78],[-1.04,1.0],[-.6,1.14],[0,1.18],[.6,1.14],[1.04,1.0],[1.02,.78],[.98,.5],[1.0,.3],[1.06,.12],[.98,-.02],[.62,-.06],[.24,-.08],[.2,-.2]].map(([u,t])=>P(u,t)));
    paint(torso,grad(f.LS,f.RS));
    // 頭
    const hc=P(0,-.42);ctx.fillStyle=grad({x:hc.x-h*.4,y:hc.y},{x:hc.x+h*.4,y:hc.y});ctx.beginPath();ctx.ellipse(hc.x,hc.y,h*.4,f.len*.2,f.angle,0,Math.PI*2);ctx.fill();ctx.stroke();
    // 縫線與胸腰臀標記
    ctx.strokeStyle=F.rgba('#8F88A3',.6);ctx.lineWidth=h*.014;ctx.setLineDash([h*.05,h*.05]);
    line(ctx,[P(0,-.1),P(0,1.15)]);for(const s of[-1,1])line(ctx,[P(s*.55,-.06),P(s*.5,.5),P(s*.56,1.0)]);
    ctx.restore();}
  const GUIDES=[[0,'肩線'],[.22,'胸線'],[.5,'腰線'],[1,'臀線'],[2,'膝線／裙長'],[2.96,'腳踝']];
  function drawGuideLines(ctx,f){ctx.save();for(const[t]of GUIDES){const a=f.P(-2.3,t),b=f.P(2.3,t);ctx.setLineDash([6,5]);ctx.strokeStyle='rgba(123,92,255,.45)';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}ctx.restore();}
  function drawGuideLabels(ctx,f,W){const h=f.halfW;ctx.save();ctx.font=`700 ${Math.max(10,h*.16)}px "Noto Sans TC",sans-serif`;ctx.textBaseline='middle';
    for(const[t,lab]of GUIDES){const b=f.P(2.3,t);const tw=ctx.measureText(lab).width+12,x=Math.min(b.x+4,W-tw-4);ctx.fillStyle='rgba(123,92,255,.92)';ctx.beginPath();ctx.roundRect?ctx.roundRect(x,b.y-10,tw,20,10):ctx.rect(x,b.y-10,tw,20);ctx.fill();ctx.fillStyle='#fff';ctx.fillText(lab,x+6,b.y+1);}
    ctx.restore();}

  /* 縮圖：用固定錨點畫一件 */
  const thumbAn={LS:{x:31,y:14},RS:{x:57,y:14},LW:{x:35.5,y:26},RW:{x:52.5,y:26},LH:{x:33,y:36},RH:{x:55,y:36},below:16};
  function thumb(cv,L0){const ctx=cv.getContext('2d');cv.width=88;cv.height=88;ctx.clearRect(0,0,88,88);
    if(L0.kind==='prop'){const def=PR[L0.type];ctx.save();ctx.translate(44,46);const k=def.tk||1.05;ctx.scale(k,k);const r=def.draw(ctx,propColors(ctx,Object.assign({fabScale:.8},L0)),{waistHalf:80,halfW:100});r.paint();ctx.restore();return;}
    const def=G[L0.type],cat=def.cat;let an=thumbAn;
    if(cat==='top'){an={LS:{x:28,y:22},RS:{x:60,y:22},LW:{x:33,y:40},RW:{x:55,y:40},LH:{x:30,y:58},RH:{x:58,y:58},below:20};}
    const f=makeFrame(an);drawMannequin(ctx,f,{skin:'#E6E2EC'});
    drawLayer(ctx,Object.assign({dx:0,dy:0,rot:0,scale:1,opacity:1,fabScale:.6},L0),f);}

  window.Garments={G,PR,makeFrame,drawLayer,thumb,smoothPath,drawMannequin,drawGuideLines,drawGuideLabels,armAt,armDir,
    CATS:{top:'上半身',bottom:'下半身',full:'全身套裝',prop:'配件道具'}};
})();
