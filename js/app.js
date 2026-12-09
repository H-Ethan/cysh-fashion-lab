/* 穿越布料｜全球服裝設計實驗室：主程式
   流程：虛擬人台設計（完全不碰鏡頭）→ 完成設計 → 真人試穿（參觀者按下按鈕才請求鏡頭）→ 分享
   - 所有按鈕在頁面載入時即綁定，不依賴任何 CDN
   - AI 姿勢模型只在真人鏡頭畫面出現後才延遲載入；失敗只停用自動定位，改為手動對位
   - 全頁只有一個 requestAnimationFrame 迴圈；只對新影格推論；關閉鏡頭即停止推論 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const G=window.Garments,F=window.Fabrics;

/* ---------- 資料 ---------- */
const PALETTES=[
  {name:'潮汐',note:'海港與浪花',c:['#0B3C5D','#328CC1','#8FD1E6','#F3E9D2','#D9B44A']},
  {name:'赤土',note:'陶土與夕陽',c:['#8C3B23','#C8643B','#E9A970','#F2DCC0','#3F2A1E']},
  {name:'夜市霓虹',note:'城市的夜晚',c:['#1B1035','#FF3D7F','#FFD23F','#2EE6D6','#7B5CFF']},
  {name:'森林',note:'山林與苔蘚',c:['#1F3B2C','#3E6B48','#8FB17A','#D8C99B','#A4452C']},
  {name:'稻浪',note:'秋收的田野',c:['#E8D48B','#B9A04E','#6F8F3C','#F6F1DC','#C25B3A']}
];
/* 虛擬人台：畫在 600×800 的虛擬畫布上（像素座標），三種體型共用同一個身體座標系統 */
const VB={w:600,h:800};
function body(sw,ww,hw,k){k=k||1;const y=v=>150+(v-150)*k;return{LS:[300-sw,150],RS:[300+sw,150],LW:[300-ww,y(238)],RW:[300+ww,y(238)],LH:[300-hw,y(320)],RH:[300+hw,y(320)],below:160*k};}
/* 體型：肩、腰、臀半寬（像素）；嬌小把身長縮短 */
const BODIES={std:body(70,48,64),slim:body(62,40,58),broad:body(84,52,64),curvy:body(66,40,74),straight:body(66,56,62),petite:body(62,44,58,.86)};
const PHOTO={src:'assets/mannequin/photo-front.webp',w:900,h:1199,an:{LS:[.318,.2485],RS:[.6044,.2485],LW:[.3622,.4178],RW:[.54,.4178],LH:[.3233,.5822],RH:[.56,.5822]},belowK:.62};
const ISSUES=[
  {q:'Q1 色彩從哪裡來？',h:'顏色背後有地方與文化',p:'染料可能來自植物、礦物或化學合成。借用某個文化的圖紋或配色前，先了解它的意義與出處。',a:'在作品卡寫下你的「靈感來源」'},
  {q:'Q2 一件衣服的旅程',h:'種棉、紡紗、染色、裁縫、運輸',p:'一件衣服可能跨越好幾個國家才到你手上，每一段都消耗水、能源與人力。',a:'猜猜看：選一個「布料來源推測」'},
  {q:'Q3 誰做了這件衣服？',h:'標籤看不到的勞動',p:'成衣工人的工時、工資與安全，是消費正義的核心問題。',a:'在設計理念加一句：你願意怎麼支持合理勞動？'},
  {q:'Q4 衣服的下一段人生',h:'修補、交換、再製',p:'延長一件衣服的穿著時間，是最直接的永續行動。',a:'勾選一個你的「永續設計想法」'}
];

/* ---------- 狀態 ---------- */
const S={view:'design',slot:'main',colors:{main:'#328CC1',sub:'#F3E9D2',accent:'#D9B44A'},fabric:'woven',layers:[],sel:null,part:'all',
  body:'std',guides:true,cat:'top',issue:0,dirty:true,
  mirror:true,q:'fast',tadj:{s:1,x:0,y:0},
  person:{raw:null,seen:0,alpha:0,state:'',side:false},mask:null,autoFit:true,shape:null,lastMeasure:0,poseFailed:false,poseLoading:false,
  lastInf:0,lastVT:-1,infMs:0,fps:0,lastFrame:0,hudT:0};
let uid=1;
const video=$('video'),cv=$('stage'),ctx=cv.getContext('2d');
const hitCtx=document.createElement('canvas').getContext('2d');
const photoImg=new Image();photoImg.onload=()=>{S.dirty=true;};photoImg.src=PHOTO.src;

/* ---------- 工具 ---------- */
const setStatus=(kind,text)=>{const el=$('status');el.className='status '+(kind||'');el.querySelector('.ico').textContent={ok:'✓',wait:'…',warn:'!'}[kind]||'●';el.querySelector('.txt').textContent=text;};
const camOn=()=>window.Camera.isOn()&&video.videoWidth>0;
const tryCam=()=>S.view==='tryon'&&camOn();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/* 目前要畫的「底圖」：真人鏡頭、實拍人台照片或虛擬人台 */
function media(o){if(!(o&&o.design)&&tryCam())return{el:video,w:video.videoWidth,h:video.videoHeight,video:true};
  if(S.body==='photo')return{el:photoImg,w:PHOTO.w,h:PHOTO.h,photo:true,ready:photoImg.complete&&photoImg.naturalWidth>0};
  return{w:VB.w,h:VB.h,virtual:true};}
/* 影像與疊圖共用同一套座標：鏡頭用 cover（裁切填滿），人台用 contain */
function fit(W,H,m){const s=m.video?Math.max(W/m.w,H/m.h):Math.min(W/m.w,H/m.h);const w=m.w*s,h=m.h*s;return{x:(W-w)/2,y:(H-h)/2,w,h,s};}
function toStage(p,r,m){const mx=m.video&&S.mirror?1-p[0]:p[0];return{x:r.x+mx*r.w,y:r.y+p[1]*r.h};}
function designAnchors(W,H,m){const r=fit(W,H,m),o={};
  if(m.photo){for(const k of['LS','RS','LW','RW','LH','RH'])o[k]=toStage(PHOTO.an[k],r,m);
    const sc={x:(o.LS.x+o.RS.x)/2,y:(o.LS.y+o.RS.y)/2},hc={x:(o.LH.x+o.RH.x)/2,y:(o.LH.y+o.RH.y)/2};o.below=Math.hypot(hc.x-sc.x,hc.y-sc.y)*PHOTO.belowK;return o;}
  const b=BODIES[S.body]||BODIES.std,mm=S.view==='tryon'&&!(m.virtual||m.photo)?{w:VB.w,h:VB.h}:m;const rr=fit(W,H,{w:mm.w,h:mm.h});
  for(const k of['LS','RS','LW','RW','LH','RH'])o[k]={x:rr.x+b[k][0]*rr.s,y:rr.y+b[k][1]*rr.s};o.below=b.below*rr.s;return o;}
/* 真人錨點（已平滑）→ 舞台座標；左右以畫面上的位置決定 */
function personAnchors(W,H,m){const R=S.person.raw;if(!R)return null;const r=fit(W,H,m),T=p=>toStage(p,r,m);
  const a={s:T(R.s11),e:R.e13&&T(R.e13),w:R.w15&&T(R.w15)},b={s:T(R.s12),e:R.e14&&T(R.e14),w:R.w16&&T(R.w16)};
  const [A,B]=a.s.x<=b.s.x?[a,b]:[b,a];const h1=T(R.h23),h2=T(R.h24),[HA,HB]=h1.x<=h2.x?[h1,h2]:[h2,h1];
  const mix=(p,q,k)=>({x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k});
  const grow=(p,q,k)=>{const c=mix(p,q,.5);return[mix(c,p,k),mix(c,q,k)];};
  let [LS,RS]=grow(A.s,B.s,1.06),[LH,RH]=grow(HA,HB,1.28);
  let [LW,RW]=grow(mix(LS,LH,.55),mix(RS,RH,.55),.86);
  /* 自動體型：用量到的肩、腰、臀寬（相對肩關節半寬）重新設定衣服的寬度 */
  const sh=S.shape;if(S.autoFit&&sh&&sh.nS>=3){const jh=Math.hypot(B.s.x-A.s.x,B.s.y-A.s.y)/2,ax={x:(B.s.x-A.s.x)/(2*jh||1),y:(B.s.y-A.s.y)/(2*jh||1)};
    const at=(c,k)=>[{x:c.x-ax.x*jh*k,y:c.y-ax.y*jh*k},{x:c.x+ax.x*jh*k,y:c.y+ax.y*jh*k}];
    const sc=mix(A.s,B.s,.5),hc=mix(HA,HB,.5);[LS,RS]=at(sc,sh.kS);
    if(sh.nW>=3)[LW,RW]=at(mix(sc,hc,.55),sh.kW);if(sh.nH>=3)[LH,RH]=at(hc,sh.kH);}
  const o={LS,RS,LW,RW,LH,RH,arms:{}};
  const chain=(X,S0)=>X.e?[S0,X.e,X.w||{x:X.e.x+(X.e.x-S0.x)*.9,y:X.e.y+(X.e.y-S0.y)*.9}]:null;
  const cl=chain(A,LS),cr=chain(B,RS);if(cl)o.arms.L=cl;if(cr)o.arms.R=cr;
  if(R.k25&&R.k26){const k1=T(R.k25),k2=T(R.k26);o.below=Math.hypot((k1.x+k2.x)/2-(HA.x+HB.x)/2,(k1.y+k2.y)/2-(HA.y+HB.y)/2);}
  return o;}
/* 試穿微調：只改試穿畫面，不改設計 */
function applyAdj(o,W,H){const t=S.tadj;if(t.s===1&&!t.x&&!t.y)return o;const c={x:(o.LS.x+o.RS.x)/2,y:(o.LS.y+o.RS.y)/2},dx=t.x*W*.3,dy=t.y*H*.3;
  const f=p=>({x:c.x+(p.x-c.x)*t.s+dx,y:c.y+(p.y-c.y)*t.s+dy});const n={};for(const k of['LS','RS','LW','RW','LH','RH'])n[k]=f(o[k]);
  if(o.below)n.below=o.below*t.s;if(o.arms){n.arms={};for(const s of['L','R'])if(o.arms[s])n.arms[s]=o.arms[s].map(f);}return n;}
function frameFor(W,H,o){o=o||{};const m=media(o);let an;
  if(!o.design&&tryCam()){an=S.poseFailed||!window.Pose.ready()?designAnchors(W,H,m):personAnchors(W,H,m);if(!an)return null;an=applyAdj(an,W,H);}
  else an=designAnchors(W,H,m);
  return G.makeFrame(an);}

/* ---------- 繪製 ---------- */
const occCv=document.createElement('canvas'),maskCv=document.createElement('canvas'),infCv=document.createElement('canvas');
function backdrop(c,W,H){const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,'#FFD9C7');g.addColorStop(.5,'#FFF3D6');g.addColorStop(1,'#CDEFEA');c.fillStyle=g;c.fillRect(0,0,W,H);
  const r=c.createRadialGradient(W*.5,H*.42,10,W*.5,H*.42,W*.75);r.addColorStop(0,'rgba(255,255,255,.75)');r.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=r;c.fillRect(0,0,W,H);}
function drawVideoTo(c,el,r,W){if(S.mirror){c.save();c.translate(W,0);c.scale(-1,1);c.drawImage(el,W-r.x-r.w,r.y,r.w,r.h);c.restore();}else c.drawImage(el,r.x,r.y,r.w,r.h);}
/* 畫質優先：用人物分割遮罩＋手臂位置，把「露在袖子外的手臂與手」畫回衣服前面 */
function drawOcclusion(c,W,H,m,f){if(S.q!=='quality'||!S.mask||!maskCv.width)return;
  let sl=0;for(const L of S.layers){if(!L.visible||L.kind!=='garment')continue;const d=G.G[L.type];if(d.sleeve&&(!L.sleeve||L.sleeve.visible!==false))sl=Math.max(sl,d.sleeve.len);}
  const s0=Math.min(1,sl),T=c.getTransform(),cw=c.canvas.width,ch=c.canvas.height;if(occCv.width!==cw||occCv.height!==ch){occCv.width=cw;occCv.height=ch;}
  const o=occCv.getContext('2d'),r=fit(W,H,m);o.setTransform(1,0,0,1,0,0);o.clearRect(0,0,cw,ch);o.setTransform(T);o.globalCompositeOperation='source-over';drawVideoTo(o,video,r,W);
  o.globalCompositeOperation='destination-in';o.lineCap='round';o.lineJoin='round';o.lineWidth=f.halfW*.62;o.strokeStyle='#000';o.beginPath();
  for(const chn of[f.arms.L,f.arms.R]){for(let i=0;i<=12;i++){const p=G.armAt(chn,s0+(1.3-s0)*i/12);i?o.lineTo(p.x,p.y):o.moveTo(p.x,p.y);}}o.stroke();
  drawVideoTo(o,maskCv,r,W);o.globalCompositeOperation='source-over';
  c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(occCv,0,0);c.restore();}
function render(c,W,H,opt){
  opt=opt||{};const m=media(opt),f=frameFor(W,H,opt);
  if(opt.backdrop||m.video&&false)backdrop(c,W,H);else c.clearRect(0,0,W,H);
  if(m.video){if(opt.backdrop)c.clearRect(0,0,W,H);drawVideoTo(c,video,fit(W,H,m),W);}
  else if(opt.noForm){/* 只輸出服裝設計 */}
  else if(m.photo){if(m.ready){const r=fit(W,H,m);c.drawImage(photoImg,r.x,r.y,r.w,r.h);}}
  else if(f)G.drawMannequin(c,f);
  if(f&&!m.video&&opt.ui&&S.guides)G.drawGuideLines(c,f);
  if(f){const alpha=m.video&&!S.poseFailed?S.person.alpha:1;
    const tuckAt=tuckLine();
    if(alpha>.01)for(const L of S.layers){if(!L.visible){L._hit=null;continue;}L._hit=G.drawLayer(c,L,f,{selected:opt.ui&&L.id===S.sel&&!m.video,alpha,tuckAt:isTucked(L)?tuckAt:null});}
    else S.layers.forEach(L=>L._hit=null);
    if(m.video&&alpha>.01&&!S.poseFailed)drawOcclusion(c,W,H,m,f);
    if(!m.video&&opt.ui&&S.guides)G.drawGuideLabels(c,f,W);}
  return f;}

/* 上下身搭配：有下身時，可紮的上衣自動紮進下身腰頭 */
function tuckLine(){const bs=S.layers.filter(l=>l.visible&&l.kind==='garment'&&G.G[l.type].cat==='bottom');return bs.length?Math.min(...bs.map(l=>G.G[l.type].topT))+.025:null;}
function isTucked(L){if(L.kind!=='garment')return false;const d=G.G[L.type];if(d.cat!=='top')return false;const w=L.wear||'auto';return w==='tuck'||(w==='auto'&&!!d.tuck);}
let cssW=0,cssH=0;
function resize(){const b=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;cssW=b.width;cssH=b.height;cv.width=Math.max(1,Math.round(b.width*d));cv.height=Math.max(1,Math.round(b.height*d));S.dirty=true;}
{const ro=new ResizeObserver(resize);ro.observe($('stageWrap'));ro.observe(cv);}
video.addEventListener('resize',()=>setAspect());
function setAspect(){const w=$('stageWrap');if(tryCam()){w.style.setProperty('--arn',(video.videoWidth/video.videoHeight).toFixed(4));}else w.style.setProperty('--arn','.75');}

/* ---------- 唯一的影格迴圈 ---------- */
function tick(now){
  const dt=Math.min(.1,(now-(S.lastFrame||now))/1000);S.lastFrame=now;
  if(tryCam()){S.dirty=true;if(dt>0)S.fps=S.fps*.9+(1/dt)*.1;
    if(window.Pose.ready()&&!S.poseFailed&&!document.hidden&&video.currentTime!==S.lastVT&&now-S.lastInf>=(S.q==='fast'?30:45)){S.lastVT=video.currentTime;S.lastInf=now;inferStep();}
    // 定位穩定度：短暫遺失保留最近姿勢；超過 0.7 秒開始淡出；側身也淡出
    const fresh=performance.now()-S.person.seen<700&&!S.person.side&&S.person.raw;const target=S.poseFailed?1:fresh?1:0;
    S.person.alpha+=clamp(target-S.person.alpha,-dt/.45,dt/.25);
    if(now-S.hudT>500){S.hudT=now;hud();}}
  if(S.dirty){S.dirty=false;const d=cv.width/(cssW||1);ctx.setTransform(d,0,0,d,0,0);render(ctx,cssW,cssH,{ui:true});}
  requestAnimationFrame(tick);}
requestAnimationFrame(tick);
function hud(){const el=$('hud');if(!tryCam()){el.textContent='鏡頭未開啟';return;}
  const mdl=S.poseFailed?'手動對位（AI 未載入）':window.Pose.ready()?(window.Pose.config().startsWith('full')?'Full＋分割':'Lite')+'・'+window.Pose.delegate():'模型載入中';
  const st=S.autoFit&&S.shape&&S.shape.nS>=3?'｜體型 '+shapeText():S.autoFit?'｜體型偵測中':'';
  el.textContent=`${mdl}｜${Math.round(S.fps)} fps｜推論 ${S.infMs?S.infMs.toFixed(0)+' ms':'—'}${st}`;}

/* ---------- 真人姿勢 ---------- */
function inferStep(){const vw=video.videoWidth,vh=video.videoHeight;const k=Math.min(1,640/vw);
  if(infCv.width!==Math.round(vw*k)){infCv.width=Math.round(vw*k);infCv.height=Math.round(vh*k);}
  infCv.getContext('2d').drawImage(video,0,0,infCv.width,infCv.height);
  const now=performance.now(),meas=S.autoFit&&now-S.lastMeasure>350;const t0=now;const r=window.Pose.detect(infCv,S.q==='quality'||meas);S.infMs=S.infMs?S.infMs*.85+(performance.now()-t0)*.15:performance.now()-t0;
  if(!r)return;if(r.mask&&S.q==='quality')setMask(r.mask);personUpdate(r.lm);
  if(r.mask&&meas&&r.lm&&S.person.state==='ok'){S.lastMeasure=now;measureBody(r.mask,r.lm);}}
/* ---------- 體型偵測：在人物分割遮罩上量肩、腰、臀的寬度 ---------- */
function measureBody(mk,L){const w=mk.w,h=mk.h,d=mk.data,a=L[11],b=L[12],c=L[23],e=L[24];
  if(Math.abs(a.y-b.y)>Math.abs(a.x-b.x)*.22)return;               // 身體太歪就不量
  const jh=Math.abs(a.x-b.x)/2;if(jh*w<10)return;                     // 人太小
  const sc={x:(a.x+b.x)/2,y:(a.y+b.y)/2},hc={x:(c.x+e.x)/2,y:(c.y+e.y)/2};
  const vis=i=>L[i]&&(L[i].visibility??1)>.5;
  /* 兩條手臂（肩→肘→腕），用來排除「手臂貼著身體」被算成腰或臀 */
  const chain=(s,el,wr)=>vis(el)?[L[s],L[el],vis(wr)?L[wr]:L[el]]:null;
  const arms=[chain(11,13,15),chain(12,14,16)].filter(Boolean);
  const armDx=(y,side)=>{let best=null;for(const ch of arms){const sx=ch[0].x-sc.x;if(Math.sign(sx)!==side)continue;
    for(let i=0;i<2;i++){const p=ch[i],q=ch[i+1];if((y-p.y)*(y-q.y)<=0&&p.y!==q.y){const x=p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y);best=Math.abs(x-sc.x);}}}return best;};
  const row=(t,maxK,checkArms)=>{const cx=sc.x+(hc.x-sc.x)*t,cy=sc.y+(hc.y-sc.y)*t,y=Math.round(cy*h),x0=Math.round(cx*w);
    if(y<0||y>=h||x0<0||x0>=w||d[y*w+x0]<.5)return null;const lim=Math.round(jh*maxK*w);let l=null,r=null;
    for(let k=1;k<=lim;k++){if(l===null&&(x0-k<0||d[y*w+x0-k]<.5))l=k;if(r===null&&(x0+k>=w||d[y*w+x0+k]<.5))r=k;if(l!==null&&r!==null)break;}
    if(l===null||r===null)return null;
    if(checkArms){for(const[side,k]of[[-1,l],[1,r]]){const ad=armDx(cy,side);if(ad!=null&&k/w>=ad-.35*jh)return null;}}
    return(l+r)/2/w;};
  const med=(t,k,ck)=>{const v=[row(t-.03,k,ck),row(t,k,ck),row(t+.03,k,ck)].filter(x=>x!=null).sort((p,q)=>p-q);return v.length>=2?v[Math.floor(v.length/2)]:null;};
  const s=med(.06,1.8,false);if(!s||s<jh*.95||s>jh*1.75)return;
  const wa=med(.55,1.6,true),hi=med(1.0,1.9,true);
  const sh=S.shape||(S.shape={kS:0,kW:0,kH:0,nS:0,nW:0,nH:0,told:false,armHint:false});
  const ema=(k,n,v)=>{const al=sh[n]<3?.5:.18;sh[k]=sh[n]?sh[k]+(v-sh[k])*al:v;sh[n]++;};
  ema('kS','nS',s/jh);
  if(wa&&wa>=s*.5&&wa<=s*1.0)ema('kW','nW',wa/jh);
  if(hi&&hi>=s*.6&&hi<=s*1.22)ema('kH','nH',hi/jh);
  if(!sh.told&&sh.nS>=4&&sh.nW>=4&&sh.nH>=4){sh.told=true;setStatus('ok',`已偵測體型：${shapeText()}；衣服已依你的肩寬、腰、臀自動調整大小`);}
  else if(!sh.told&&!sh.armHint&&sh.nS>=8&&(sh.nW<2||sh.nH<2)){sh.armHint=true;setStatus('wait','量體型中：手臂請稍微離開身體兩側，腰和臀會量得更準（目前先用肩寬調整）');}}
function shapeText(){const sh=S.shape;if(!sh||sh.nS<3)return'';const w=sh.nW>=3?sh.kW/sh.kS:null,hh=sh.nH>=3?sh.kH/sh.kS:null;
  let lab='標準型';if(hh!=null&&w!=null){if(hh>=1.0&&w<.8)lab='曲線型';else if(hh<.86)lab='寬肩型';else if(w>=.9)lab='直筒型';}
  return `${lab}（肩 100・腰 ${w!=null?Math.round(w*100):'—'}・臀 ${hh!=null?Math.round(hh*100):'—'}）`;}
function setMask(mk){if(maskCv.width!==mk.w||maskCv.height!==mk.h){maskCv.width=mk.w;maskCv.height=mk.h;}
  const x=maskCv.getContext('2d'),id=x.createImageData(mk.w,mk.h),d=id.data,a=mk.data;for(let i=0,j=0;i<a.length;i++,j+=4){d[j]=d[j+1]=d[j+2]=0;d[j+3]=a[i]*255;}x.putImageData(id,0,0);S.mask=true;}
function personUpdate(L){const P=S.person,v=i=>L&&L[i]&&(L[i].visibility||0)>.55,pt=i=>[L[i].x,L[i].y];
  const msg=(st,kind,t)=>{if(P.state!==st){P.state=st;setStatus(kind,t);}};
  if(!L||!v(11)||!v(12)){msg('none','warn','找不到人：請正面站在鏡頭前，離鏡頭約 2 公尺');return;}
  if(!v(23)||!v(24)){msg('hips','warn','請再後退一點，讓肩膀到臀部（最好到膝蓋）都入鏡');return;}
  const sw=Math.hypot(L[11].x-L[12].x,L[11].y-L[12].y),tl=Math.hypot((L[11].x+L[12].x-L[23].x-L[24].x)/2,(L[11].y+L[12].y-L[23].y-L[24].y)/2);
  if(tl>0&&sw/tl<.32){P.side=true;msg('side','warn','目前只支援正面試穿：請轉回正面面對鏡頭');return;}
  P.side=false;
  const n={s11:pt(11),s12:pt(12),h23:pt(23),h24:pt(24),e13:v(13)?pt(13):null,e14:v(14)?pt(14):null,w15:v(13)&&v(15)?pt(15):null,w16:v(14)&&v(16)?pt(16):null,k25:v(25)&&v(26)?pt(25):null,k26:v(25)&&v(26)?pt(26):null};
  const o=P.raw,jump=o&&Math.hypot(o.s11[0]-n.s11[0],o.s11[1]-n.s11[1])>.25;
  if(o&&!jump){const a=.45;for(const k in n){if(n[k]&&o[k])n[k]=[o[k][0]+(n[k][0]-o[k][0])*a,o[k][1]+(n[k][1]-o[k][1])*a];}}
  P.raw=n;P.seen=performance.now();msg('ok','ok','已定位：衣服會跟著你移動（AR 風格模擬穿搭，非精準 3D 試衣）');}

/* ---------- 圖層 ---------- */
function snapshot(){return JSON.stringify({layers:S.layers.map(({_hit,...r})=>r),sel:S.sel});}
const hist={u:[],r:[]};
function commit(){hist.u.push(snapshot());if(hist.u.length>60)hist.u.shift();hist.r.length=0;syncHistBtns();}
function restore(js){const o=JSON.parse(js);S.layers=o.layers;S.sel=o.sel;renderLayers();syncSel();S.dirty=true;}
function syncHistBtns(){$('btnUndo').disabled=hist.u.length<2;$('btnRedo').disabled=!hist.r.length;}
$('btnUndo').addEventListener('click',()=>{if(hist.u.length<2)return;hist.r.push(hist.u.pop());restore(hist.u[hist.u.length-1]);syncHistBtns();});
$('btnRedo').addEventListener('click',()=>{if(!hist.r.length)return;const s=hist.r.pop();hist.u.push(s);restore(s);syncHistBtns();});
const selL=()=>S.layers.find(l=>l.id===S.sel);
const hasSleeve=L=>L&&L.kind==='garment'&&!!G.G[L.type].sleeve;
function addLayer(kind,type,quiet){const def=kind==='garment'?G.G[type]:G.PR[type];const n=S.layers.filter(l=>l.type===type).length+1;
  const L={id:uid++,kind,type,name:def.name+(n>1?' '+n:''),fabric:S.fabric,colors:{...S.colors},fabScale:+$('fabScale').value,opacity:1,visible:true,dx:0,dy:0,scale:1,rot:0,fit:1};
  if(kind==='garment'&&def.sleeve)L.sleeve=def.sleeveDefault?{visible:true,fabric:'solid',colors:{...S.colors,...def.sleeveDefault}}:{visible:true,fabric:S.fabric,colors:{...S.colors}};
  const rank=x=>x.kind==='prop'?3:({full:0,bottom:1,top:2}[G.G[x.type].cat]??2),rk=rank(L);let at=S.layers.length;
  for(let i=0;i<S.layers.length;i++)if(rank(S.layers[i])>rk){at=i;break;}
  S.layers.splice(at,0,L);S.sel=L.id;S.part='all';renderLayers();syncSel();commit();S.dirty=true;
  const hasB=S.layers.some(l=>l.kind==='garment'&&G.G[l.type].cat==='bottom'),hasT=S.layers.some(l=>l.kind==='garment'&&G.G[l.type].cat==='top');
  if(!quiet&&!def.note&&kind==='garment'&&hasB&&hasT){setStatus('ok',`已穿上「${def.name}」。上下身搭配：可紮的上衣會自動紮進腰頭；按「✨ 一鍵協調配色」讓整套顏色更搭。`);return L;}
  if(!quiet)setStatus('ok',def.note?`已穿上「${def.name}」（${def.from}）：${def.note}`:`已穿上「${def.name}」。拖曳可調整位置，舞台下方按鈕可縮放、旋轉。`);
  return L;}
function renderLayers(){const ul=$('layers');$('stageHint').classList.toggle('gone',S.layers.length>0);
  if(!S.layers.length){ul.innerHTML='<li class="empty">還沒有圖層：從左側「搭造型」點一件開始。</li>';return;}
  ul.innerHTML='';[...S.layers].reverse().forEach(L=>{const li=document.createElement('li');li.className=L.id===S.sel?'on':'';
    const c=document.createElement('canvas');G.thumb(c,L);li.appendChild(c);
    const nm=document.createElement('button');nm.type='button';nm.className='nm';
    nm.innerHTML=`${L.name}<small>${(F.DEF[L.fabric]||F.DEF.solid).name+(L.kind==='garment'?(hasSleeve(L)?(L.sleeve.visible?'・含袖子':'・無袖'):'・單一圖層'):'・配件')}</small>`;
    nm.addEventListener('click',()=>{S.sel=L.id;S.part='all';renderLayers();syncSel();S.dirty=true;});li.appendChild(nm);
    const b=document.createElement('div');b.className='lybtns';
    const mk=(t,lab,fn,pressed)=>{const x=document.createElement('button');x.type='button';x.textContent=t;x.setAttribute('aria-label',lab+'：'+L.name);x.title=lab;if(pressed!==undefined)x.setAttribute('aria-pressed',String(pressed));x.addEventListener('click',fn);b.appendChild(x);};
    mk(L.visible?'◉':'○','顯示／隱藏',()=>{L.visible=!L.visible;commit();renderLayers();S.dirty=true;},L.visible);
    mk('↑','往前一層',()=>{const i=S.layers.indexOf(L);if(i<S.layers.length-1){S.layers.splice(i,1);S.layers.splice(i+1,0,L);commit();renderLayers();S.dirty=true;}});
    mk('↓','往後一層',()=>{const i=S.layers.indexOf(L);if(i>0){S.layers.splice(i,1);S.layers.splice(i-1,0,L);commit();renderLayers();S.dirty=true;}});
    mk('⧉','複製',()=>{const d=JSON.parse(JSON.stringify({...L,_hit:null}));d.id=uid++;d.name=L.name+' 副本';d.dx+=.15;d.dy+=.1;S.layers.splice(S.layers.indexOf(L)+1,0,d);S.sel=d.id;commit();renderLayers();syncSel();S.dirty=true;});
    mk('✕','刪除',()=>{S.layers=S.layers.filter(x=>x!==L);if(S.sel===L.id)S.sel=null;commit();renderLayers();syncSel();S.dirty=true;});
    li.appendChild(b);ul.appendChild(li);});}
/* 目前編輯部件的顏色與布料 */
function partSrc(L){return S.part==='sleeve'&&hasSleeve(L)?L.sleeve:L;}
function syncSel(){syncQuick();const L=selL();$('selCtl').classList.toggle('off',!L);$('selName').textContent=L?'已選取：'+L.name:'尚未選取圖層（點舞台上的衣服或列表）';
  const ws=$('wear'),isTop=L&&L.kind==='garment'&&G.G[L.type].cat==='top';ws.hidden=!isTop;
  if(isTop){const w=L.wear||'auto';ws.querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.wear===w)));$('wearNote').textContent=w==='auto'?(G.G[L.type].tuck?'有下身時會紮進去':'這件會穿在外面'):'';}
  const ps=$('parts');ps.hidden=!hasSleeve(L);
  if(hasSleeve(L)){ps.querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.part===S.part)));$('sleeveOn').checked=L.sleeve.visible!==false;}
  if(L){$('lyFit').value=L.fit||1;$('lyFit').disabled=L.kind!=='garment';$('lyScale').value=L.scale;$('lyRot').value=L.rot;$('lyOpacity').value=L.opacity;$('fabScale').value=L.fabScale;const src=partSrc(L);S.colors={...src.colors};S.fabric=src.fabric||'solid';$('stageHint').classList.add('gone');}
  outs();paintSlots();markFabric();refreshThumbs();}
function outs(){{const v=+$('lyFit').value;$('lyFitOut').textContent=v<.96?'修身':v>1.06?'寬鬆':'合身';}$('lyScaleOut').textContent=Math.round($('lyScale').value*100)+'%';$('lyRotOut').textContent=$('lyRot').value+'°';$('lyOpacityOut').textContent=Math.round($('lyOpacity').value*100)+'%';
  $('fabScaleOut').textContent=(+$('fabScale').value).toFixed(1)+'×';
  $('tSizeOut').textContent=Math.round(S.tadj.s*100)+'%';$('tYOut').textContent=(S.tadj.y>0?'+':'')+S.tadj.y.toFixed(2);$('tXOut').textContent=(S.tadj.x>0?'+':'')+S.tadj.x.toFixed(2);}
const bindRange=(id,key)=>{const el=$(id);el.addEventListener('input',()=>{const L=selL();if(L){L[key]=+el.value;if(key==='fabScale'&&L.sleeve)L.sleeve.fabScale=+el.value;S.dirty=true;}outs();});el.addEventListener('change',()=>{if(selL()){commit();renderLayers();}});};
bindRange('lyFit','fit');bindRange('lyScale','scale');bindRange('lyRot','rot');bindRange('lyOpacity','opacity');bindRange('fabScale','fabScale');
$('lyCenter').addEventListener('click',()=>{const L=selL();if(!L)return;Object.assign(L,{dx:0,dy:0,scale:1,rot:0,fit:1});syncSel();commit();S.dirty=true;});
$('parts').addEventListener('click',e=>{const b=e.target.closest('button[data-part]');if(!b)return;S.part=b.dataset.part;syncSel();
  setStatus('',{all:'現在改色、換布會套用到整件衣服',body:'現在改色、換布只套用到衣身',sleeve:'現在改色、換布只套用到袖子：可以做拼接設計'}[S.part]);});
$('wear').addEventListener('click',e=>{const b=e.target.closest('button[data-wear]'),L=selL();if(!b||!L)return;L.wear=b.dataset.wear;commit();syncSel();S.dirty=true;
  setStatus('',{auto:'穿法：自動（襯衫、T 恤這類有下身時紮進去；外套穿在外面）',tuck:'穿法：紮進去，露出下身腰頭，上下比例更清楚',out:'穿法：放外面'}[L.wear]);});
$('sleeveOn').addEventListener('change',e=>{const L=selL();if(!hasSleeve(L))return;L.sleeve.visible=e.target.checked;commit();renderLayers();S.dirty=true;});

/* ---------- 快速調整列 ---------- */
function syncQuick(){const L=selL();$('quick').classList.toggle('off',!L);$('qName').textContent=L?L.name:'點舞台上的衣服來選取';}
$('quick').addEventListener('click',e=>{const b=e.target.closest('.qb');const L=selL();if(!b||!L)return;const q=b.dataset.q,i=S.layers.indexOf(L);
  if(q==='smaller')L.scale=Math.max(.3,L.scale/1.08);else if(q==='bigger')L.scale=Math.min(2.5,L.scale*1.08);
  else if(q==='rotl')L.rot=Math.max(-90,L.rot-5);else if(q==='rotr')L.rot=Math.min(90,L.rot+5);
  else if(q==='front'){S.layers.splice(i,1);S.layers.push(L);}else if(q==='back'){S.layers.splice(i,1);S.layers.unshift(L);}
  else if(q==='del'){S.layers.splice(i,1);S.sel=null;}
  syncSel();commit();renderLayers();S.dirty=true;});

/* ---------- 一鍵協調整套配色：同一組色盤，上淺下深、點綴色一致 ---------- */
const lum=h=>{const n=parseInt(h.slice(1),16),c=[n>>16,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*c[0]+.7152*c[1]+.0722*c[2];};
const sat=h=>{const n=parseInt(h.slice(1),16),r=n>>16,g=n>>8&255,b=n&255,mx=Math.max(r,g,b),mn=Math.min(r,g,b);return mx?(mx-mn)/mx:0;};
const dist=(x,y)=>{const p=parseInt(x.slice(1),16),q=parseInt(y.slice(1),16);return Math.hypot((p>>16)-(q>>16),(p>>8&255)-(q>>8&255),(p&255)-(q&255));};
function harmonize(){if(!S.layers.length){setStatus('warn','先加入衣服，再按「一鍵協調配色」。');return;}
  const ref=(selL()||S.layers.find(l=>l.kind==='garment')||S.layers[0]).colors.main;
  let pal=PALETTES[0],best=1e9;for(const p of PALETTES)for(const c of p.c){const d=dist(c,ref);if(d<best){best=d;pal=p;}}
  const hue=h=>{const n=parseInt(h.slice(1),16),r=(n>>16)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(!d)return 0;let x=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return(x*60+360)%360;};
  const byL=[...pal.c].sort((x,y)=>lum(x)-lum(y)),darkest=byL[0];
  /* 點綴色：在中間亮度的顏色裡，挑和最深色色相差最多、又夠鮮豔的（例：海軍藍配金色） */
  const acc=byL.slice(1,-1).map(c=>{let dh=Math.abs(hue(c)-hue(darkest));dh=Math.min(dh,360-dh);return[c,(dh/180+.25)*sat(c)];}).sort((p,q)=>q[1]-p[1])[0][0];
  const rest=byL.filter(c=>c!==acc),dark=rest[0],dark2=rest[1]||rest[0],light=rest[rest.length-1],mid=rest[Math.floor(rest.length/2)];
  let nTop=0;
  for(const L of S.layers){const cat=L.kind==='prop'?'prop':G.G[L.type].cat,outer=L.kind==='garment'&&G.G[L.type].outer;let c;
    if(cat==='bottom')c={main:dark,sub:mid,accent:acc};
    else if(cat==='full')c={main:mid,sub:light,accent:acc};
    else if(cat==='top')c=outer?{main:dark2,sub:light,accent:acc}:{main:nTop++%2?mid:light,sub:dark,accent:acc};
    else c={main:acc,sub:dark,accent:light};
    L.colors={...c};if(L.sleeve)L.sleeve.colors={...c};}
  commit();renderLayers();syncSel();S.dirty=true;
  setStatus('ok',`已用「${pal.name}」協調整套：上身淺、下身深，點綴色統一，看起來更像一套。`);}
document.querySelectorAll('.harmony').forEach(b=>b.addEventListener('click',harmonize));

/* ---------- 色票、布料、款式 ---------- */
function paintSlots(){document.querySelectorAll('.slot').forEach(b=>{b.querySelector('i').style.setProperty('--c',S.colors[b.dataset.slot]);b.setAttribute('aria-checked',String(b.dataset.slot===S.slot));});
  document.querySelectorAll('.sw button').forEach(b=>b.classList.toggle('on',b.dataset.c.toLowerCase()===S.colors[S.slot].toLowerCase()));$('customColor').value=S.colors[S.slot];}
document.querySelectorAll('.slot').forEach(b=>b.addEventListener('click',()=>{S.slot=b.dataset.slot;paintSlots();}));
function applyColor(hex){S.colors[S.slot]=hex;const L=selL();
  if(L){if(S.part!=='sleeve')L.colors[S.slot]=hex;if(hasSleeve(L)&&S.part!=='body')L.sleeve.colors[S.slot]=hex;}
  paintSlots();refreshThumbs();S.dirty=true;}
$('palettes').innerHTML=PALETTES.map(p=>`<div class="pal"><h3>${p.name}<small>${p.note}</small></h3><div class="sw">${p.c.map(c=>`<button type="button" data-c="${c}" data-p="${p.name}" style="--c:${c}" aria-label="${p.name} 色票 ${c}"></button>`).join('')}</div></div>`).join('');
$('palettes').addEventListener('click',e=>{const b=e.target.closest('button[data-c]');if(!b)return;applyColor(b.dataset.c);if(selL()){commit();renderLayers();}
  $('colorHint').textContent=`已套用「${b.dataset.p}」的顏色到${{main:'主色',sub:'輔色',accent:'點綴'}[S.slot]}${selL()?'（'+selL().name+(S.part==='sleeve'?'的袖子':S.part==='body'?'的衣身':'')+'）':''}。這組顏色讓你想到哪裡？`;});
$('customColor').addEventListener('input',e=>applyColor(e.target.value));$('customColor').addEventListener('change',()=>{if(selL()){commit();renderLayers();}});
function refreshThumbs(){document.querySelectorAll('#fabrics canvas').forEach(c=>{const x=c.getContext('2d');x.fillStyle=x.createPattern(F.tile(c.dataset.k,S.colors),'repeat');x.fillRect(0,0,c.width,c.height);});
  document.querySelectorAll('#garments canvas').forEach(c=>G.thumb(c,{kind:c.dataset.kind,type:c.dataset.t,fabric:S.fabric,colors:S.colors}));}
$('fabrics').innerHTML=Object.entries(F.DEF).map(([k,d])=>`<button type="button" class="tile" data-k="${k}"><canvas width="64" height="64" data-k="${k}" aria-hidden="true"></canvas><span>${d.name}</span>${d.from?`<small>${d.from}</small>`:''}</button>`).join('');
function markFabric(){document.querySelectorAll('#fabrics .tile').forEach(t=>t.classList.toggle('on',t.dataset.k===S.fabric));}
$('fabrics').addEventListener('click',e=>{const b=e.target.closest('.tile');if(!b)return;S.fabric=b.dataset.k;const L=selL();
  if(L){if(S.part!=='sleeve')L.fabric=S.fabric;if(hasSleeve(L)&&S.part!=='body')L.sleeve.fabric=S.fabric;commit();renderLayers();}markFabric();refreshThumbs();S.dirty=true;});
function paintGrid(){const isP=S.cat==='prop';const items=isP?Object.entries(G.PR):Object.entries(G.G).filter(([,d])=>d.cat===S.cat);
  const g=$('garments');g.className=isP?'grid4':'grid3';
  g.innerHTML=items.map(([k,d])=>`<button type="button" class="tile" data-kind="${isP?'prop':'garment'}" data-t="${k}" aria-label="加入${d.name}"><canvas data-kind="${isP?'prop':'garment'}" data-t="${k}" aria-hidden="true"></canvas><span>${d.name}</span>${d.from?`<small>${d.from}</small>`:''}</button>`).join('');
  document.querySelectorAll('.cat').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.cat===S.cat)));refreshThumbs();}
document.querySelectorAll('.cat').forEach(b=>b.addEventListener('click',()=>{S.cat=b.dataset.cat;paintGrid();}));
$('garments').addEventListener('click',e=>{const b=e.target.closest('.tile');if(!b)return;addLayer(b.dataset.kind,b.dataset.t);b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop');});

/* ---------- 舞台互動（只在虛擬人台設計時可拖曳） ---------- */
const pts=new Map();let gest=null;
const local=e=>{const b=cv.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top};};
function hit(p){for(let i=S.layers.length-1;i>=0;i--){const L=S.layers[i],h=L._hit;if(!h||!L.visible)continue;const q=h.m.inverse().transformPoint(new DOMPoint(p.x,p.y));
  if(hitCtx.isPointInPath(h.path,q.x,q.y)||(h.extra||[]).some(pp=>hitCtx.isPointInPath(pp,q.x,q.y)))return L;}return null;}
const curFrame=()=>frameFor(cssW,cssH);
cv.addEventListener('pointerdown',e=>{if(S.view!=='design')return;const p=local(e);cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,p);
  if(pts.size===1){const L=hit(p);if(L){if(S.sel!==L.id)S.part='all';S.sel=L.id;renderLayers();syncSel();gest={type:'drag',L,start:p,dx:L.dx,dy:L.dy,moved:false};cv.classList.add('dragging');}else{S.sel=null;renderLayers();syncSel();gest=null;}S.dirty=true;}
  else if(pts.size===2&&selL()){const [a,b]=[...pts.values()],L=selL();gest={type:'pinch',L,d0:Math.hypot(b.x-a.x,b.y-a.y),a0:Math.atan2(b.y-a.y,b.x-a.x),s0:L.scale,r0:L.rot,moved:false};}});
cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,local(e));if(!gest)return;const f=curFrame();if(!f)return;
  if(gest.type==='drag'&&pts.size===1){const p=pts.get(e.pointerId);gest.L.dx=gest.dx+(p.x-gest.start.x)/f.halfW;gest.L.dy=gest.dy+(p.y-gest.start.y)/f.halfW;gest.moved=true;}
  else if(gest.type==='pinch'&&pts.size===2){const [a,b]=[...pts.values()];gest.L.scale=clamp(gest.s0*Math.hypot(b.x-a.x,b.y-a.y)/gest.d0,.3,2.5);gest.L.rot=gest.r0+(Math.atan2(b.y-a.y,b.x-a.x)-gest.a0)*180/Math.PI;gest.moved=true;syncSel();}
  S.dirty=true;});
const endPt=e=>{pts.delete(e.pointerId);if(!pts.size){if(gest&&gest.moved){commit();renderLayers();}gest=null;cv.classList.remove('dragging');}};
cv.addEventListener('pointerup',endPt);cv.addEventListener('pointercancel',endPt);
let wheelT=0;cv.addEventListener('wheel',e=>{const L=selL();if(!L||S.view!=='design')return;e.preventDefault();if(e.shiftKey)L.rot=clamp(L.rot+(e.deltaY>0?3:-3),-90,90);else L.scale=clamp(L.scale*(e.deltaY>0?.96:1.04),.3,2.5);syncSel();S.dirty=true;clearTimeout(wheelT);wheelT=setTimeout(()=>{commit();renderLayers();},400);},{passive:false});
cv.addEventListener('keydown',e=>{const L=selL();if(!L||S.view!=='design')return;const k=e.key,st=.03;let used=true;
  if(k==='ArrowLeft')L.dx-=st;else if(k==='ArrowRight')L.dx+=st;else if(k==='ArrowUp')L.dy-=st;else if(k==='ArrowDown')L.dy+=st;else if(k==='+'||k==='=')L.scale*=1.05;else if(k==='-')L.scale/=1.05;
  else if(k==='Delete'||k==='Backspace'){S.layers=S.layers.filter(x=>x!==L);S.sel=null;renderLayers();}else used=false;
  if(used){e.preventDefault();syncSel();commit();S.dirty=true;}});

/* ---------- 虛擬人台設定 ---------- */
$('bodySelect').addEventListener('change',e=>{S.body=e.target.value;S.dirty=true;
  setStatus('',S.body==='photo'?'實拍人台照片（已去背）只當正面參考；設計會保留，換回虛擬人台也不會改變。':'已切換人台體型：衣服依新的肩、腰、臀位置自動貼合，設計內容不變。');});
$('showGuides').addEventListener('change',e=>{S.guides=e.target.checked;S.dirty=true;});

/* ---------- 設計步驟分頁（平板與電腦：左欄一次只顯示一個步驟，人台永遠看得到） ---------- */
const shell=()=>window.matchMedia('(min-width:744px)').matches;
function setStep(st){document.body.dataset.step=st;document.querySelectorAll('.ttabs button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.step===st)));
  document.querySelectorAll('.flowbar a[data-step]').forEach(x=>x.classList.toggle('cur',x.dataset.step===st&&S.view==='design'));
  const t=document.querySelector('.tools.only-design');if(t)t.scrollTop=0;}
function toTools(){if(!shell()){const t=document.querySelector('.ttabs');const top=t.getBoundingClientRect().top+scrollY-document.querySelector('.stagecol').offsetHeight-8;window.scrollTo({top:Math.max(0,top),behavior:'smooth'});}}
document.querySelectorAll('.ttabs button').forEach(b=>b.addEventListener('click',()=>{setStep(b.dataset.step);toTools();}));
document.querySelectorAll('.nextstep').forEach(b=>b.addEventListener('click',()=>{const n=b.dataset.next;if(n==='tryon')$('btnToTryon').click();else{setStep(n);toTools();}}));

/* ---------- 視圖切換：設計 ↔ 真人試穿 ---------- */
function setView(v){if(v===S.view)return;S.view=v;document.body.classList.toggle('view-design',v==='design');document.body.classList.toggle('view-tryon',v==='tryon');
  if(v==='design'){if(window.Camera.isOn())stopCam(true);S.sel=S.sel;setStatus('','虛擬人台設計中：設計全程不使用鏡頭');}
  else{S.sel=null;renderLayers();syncSel();$('intro').hidden=false;setStatus('','完成設計！準備真人試穿：鏡頭要等你按「開始試穿」才會開啟');}
  setAspect();S.dirty=true;window.scrollTo({top:0,behavior:'smooth'});}
$('btnToTryon').addEventListener('click',()=>{if(!S.layers.some(l=>l.visible)){setStep('style');setStatus('warn','先在「1 搭造型」加入至少一件衣服，再去真人試穿。');return;}setView('tryon');});
$('btnBack').addEventListener('click',()=>setView('design'));
$('btnLater').addEventListener('click',()=>setView('design'));
$('btnToShare').addEventListener('click',()=>{setView('design');setTimeout(()=>$('secShare').scrollIntoView({behavior:'smooth',block:'start'}),250);});
document.querySelectorAll('.flowbar a').forEach(a=>a.addEventListener('click',e=>{const go=a.dataset.go;if(go==='tryon'){e.preventDefault();if(S.layers.some(l=>l.visible))setView('tryon');else setStatus('warn','先完成設計，再進入真人預覽。');}else{if(S.view!=='design')setView('design');if(a.dataset.step){setStep(a.dataset.step);e.preventDefault();toTools();}else if(shell()){e.preventDefault();$('secShare').scrollIntoView({behavior:'smooth',block:'start'});}}}));

/* ---------- 鏡頭（只在真人試穿頁、由參觀者按下才啟動） ---------- */
async function startCam(deviceId){if(S.view!=='tryon')return;const btns=[$('btnCam'),$('btnStart')];btns.forEach(b=>b.disabled=true);
  setStatus('wait','正在請求攝影機權限…請在瀏覽器跳出的視窗按「允許」');
  try{await window.Camera.start(video,deviceId);
    if(S.view!=='tryon'){window.Camera.stop(video);return;}
    $('intro').hidden=true;$('btnCam').textContent='關閉鏡頭';$('btnCam').classList.add('on');$('btnShot').disabled=false;
    const list=await window.Camera.list(),sel=$('camSelect'),cur=window.Camera.currentId();
    sel.innerHTML=list.map((d,i)=>`<option value="${d.deviceId}" ${d.deviceId===cur?'selected':''}>${d.label||'鏡頭 '+(i+1)}</option>`).join('')||'<option>預設鏡頭</option>';sel.disabled=list.length<2;
    S.person={raw:null,seen:0,alpha:0,state:'',side:false};S.mask=null;S.shape=null;S.lastVT=-1;setAspect();
    setStatus('ok','鏡頭已開啟。接著載入 AI 姿勢定位…');loadPose();
  }catch(e){setStatus('warn',(e&&e.message)||'攝影機無法啟動');$('intro').hidden=false;}
  finally{btns.forEach(b=>b.disabled=false);S.dirty=true;}}
async function loadPose(){const cfg=S.q==='quality'?{model:'full',seg:true}:{model:'lite',seg:true};S.poseFailed=false;S.poseLoading=true;
  setStatus('wait',`AI 定位載入中（${S.q==='quality'?'Full＋人物分割':'Lite'}，第一次需要網路，約 5–20 秒）…`);
  try{await window.Pose.load(cfg);if(!tryCam())return;S.person.state='';setStatus('wait','AI 定位就緒：請正面站好，讓肩膀到膝蓋入鏡');}
  catch(e){if(!tryCam())return;S.poseFailed=true;S.person.alpha=1;setStatus('warn','AI 定位無法載入（可能沒有網路或被學校網路擋住）。已改成手動對位：用左側「試穿微調」把衣服對到身上。');}
  finally{S.poseLoading=false;S.dirty=true;}}
function stopCam(silent){window.Camera.stop(video);const b=$('btnCam');b.textContent='開啟真人鏡頭';b.classList.remove('on');$('camSelect').disabled=true;$('btnShot').disabled=true;
  S.person={raw:null,seen:0,alpha:0,state:'',side:false};S.mask=null;setAspect();S.dirty=true;
  if(S.view==='tryon')$('intro').hidden=false;
  if(!silent)setStatus('','鏡頭已關閉並釋放，AI 推論已停止；你的設計都還在');}
$('btnStart').addEventListener('click',()=>startCam());
$('btnCam').addEventListener('click',()=>{window.Camera.isOn()?stopCam():startCam();});
$('camSelect').addEventListener('change',e=>startCam(e.target.value));
$('mirror').addEventListener('change',e=>{S.mirror=e.target.checked;S.dirty=true;});
$('autoFit').addEventListener('change',e=>{S.autoFit=e.target.checked;S.dirty=true;setStatus('',S.autoFit?'已開啟自動體型：站好約 2 秒就會量好':'已關閉自動體型：改用骨架估計的標準寬度');});
document.querySelectorAll('input[name=qmode]').forEach(r=>r.addEventListener('change',()=>{S.q=document.querySelector('input[name=qmode]:checked').value;S.mask=null;if(tryCam()&&!S.poseFailed)loadPose();else if(tryCam())loadPose();}));
const bindAdj=(id,key)=>$(id).addEventListener('input',e=>{S.tadj[key]=+e.target.value;outs();S.dirty=true;});
bindAdj('tSize','s');bindAdj('tY','y');bindAdj('tX','x');
$('tReset').addEventListener('click',()=>{S.tadj={s:1,x:0,y:0};$('tSize').value=1;$('tY').value=0;$('tX').value=0;outs();S.dirty=true;});
$('btnRelock').addEventListener('click',()=>{S.person.raw=null;S.person.state='';S.shape=null;setStatus('wait','重新定位中：請正面站好');});
document.addEventListener('visibilitychange',()=>{S.dirty=true;});
/* iPad Safari：擋掉整頁雙指縮放（雙擊放大已由 CSS touch-action 關閉；舞台上的雙指手勢仍可縮放衣服） */
['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
window.addEventListener('orientationchange',()=>setTimeout(()=>{resize();setAspect();},300));
window.addEventListener('pagehide',()=>window.Camera.stop(video));

/* 試穿照片：一定要參觀者明確同意才包含真人畫面 */
$('btnShot').addEventListener('click',()=>{try{$('shotDlg').showModal();}catch(e){$('shotDlg').setAttribute('open','');}});
$('shotCancel').addEventListener('click',()=>$('shotDlg').close());
$('shotWithMe').addEventListener('click',()=>{if(!tryCam()){$('shotDlg').close();return;}const d=window.devicePixelRatio||1,c=document.createElement('canvas');c.width=Math.round(cssW*d);c.height=Math.round(cssH*d);
  const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);render(x,cssW,cssH,{ui:false});const u=toURL(c);$('shotDlg').close();if(u){dl(u,'穿越布料_試穿_'+fname());setStatus('ok','試穿照片已交給這台裝置儲存（iPad 可選「儲存影像」存到照片）；網頁沒有另外保存。');}});
$('shotDesign').addEventListener('click',()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;render(c.getContext('2d'),900,1200,{design:true,backdrop:true});const u=toURL(c);$('shotDlg').close();if(u)dl(u,'穿越布料_設計_'+fname());});

/* ---------- 議題卡 ---------- */
function paintIssue(){const it=ISSUES[S.issue];$('issueCard').innerHTML=`<span class="q">${it.q}</span><h3>${it.h}</h3><p>${it.p}</p><span class="act">行動：${it.a}</span>`;
  $('issueDots').innerHTML=ISSUES.map((_,i)=>`<i class="${i===S.issue?'on':''}"></i>`).join('');}
$('issuePrev').addEventListener('click',()=>{S.issue=(S.issue+ISSUES.length-1)%ISSUES.length;paintIssue();});
$('issueNext').addEventListener('click',()=>{S.issue=(S.issue+1)%ISSUES.length;paintIssue();});

/* ---------- 完成作品（一律用虛擬人台輸出，不含任何鏡頭畫面） ---------- */
const info=()=>({title:$('fTitle').value.trim()||'未命名作品',idea:$('fIdea').value.trim(),why:$('fFabricWhy').value.trim(),source:$('fSource').value.trim(),culture:$('fCulture').value.trim(),choice:$('fChoice').value.trim(),origin:$('fOrigin').value,eco:[...document.querySelectorAll('input[name=eco]:checked')].map(i=>i.value)});
function wrapText(c,t,x,y,w,lh,max){const chars=[...t];let line='',n=0;for(const ch of chars){if(c.measureText(line+ch).width>w){c.fillText(line,x,y);y+=lh;line=ch;if(++n>=max-1){line=line+'…';break;}}else line+=ch;}if(line){c.fillText(line,x,y);y+=lh;}return y;}
function buildCard(withForm){const W=1600,H=1000,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  x.fillStyle='#FFF8EE';x.fillRect(0,0,W,H);
  const pic=document.createElement('canvas');pic.width=750;pic.height=1000;render(pic.getContext('2d'),750,1000,{design:true,backdrop:true,noForm:!withForm});x.drawImage(pic,0,0);
  const sg=x.createLinearGradient(0,0,0,H);sg.addColorStop(0,'#FF6B5B');sg.addColorStop(.5,'#D4F23A');sg.addColorStop(1,'#19C3B1');x.fillStyle=sg;x.fillRect(750,0,12,H);
  const I=info(),X=820,R=W-60;let y=90;
  x.fillStyle='#7A6F86';x.font='700 22px "IBM Plex Mono",monospace';x.fillText('穿越布料｜全球服裝設計實驗室',X,y);y+=70;
  x.fillStyle='#1F1B2E';x.font='900 60px "Noto Sans TC",sans-serif';y=wrapText(x,I.title,X,y,R-X,70,2);
  if(I.idea){x.fillStyle='#E0483A';x.font='700 30px "Noto Sans TC",sans-serif';y=wrapText(x,'「'+I.idea+'」',X,y+6,R-X,42,2);}y+=16;
  const vis=S.layers.filter(l=>l.visible),cols=[...new Set(vis.flatMap(l=>[l.colors.main,l.colors.sub,l.colors.accent,...(l.sleeve?[l.sleeve.colors.main]:[])]))].slice(0,10);
  x.font='700 22px "Noto Sans TC",sans-serif';x.fillStyle='#7A6F86';x.fillText('配色',X,y);y+=14;cols.forEach((cl,i)=>{x.fillStyle=cl;x.fillRect(X+i*68,y,56,56);x.strokeStyle='rgba(31,27,46,.3)';x.strokeRect(X+i*68,y,56,56);});y+=92;
  const gar=vis.filter(l=>l.kind==='garment'),fabs=[...new Set(gar.flatMap(l=>[l.fabric,...(l.sleeve&&l.sleeve.visible!==false?[l.sleeve.fabric]:[])]).map(k=>F.DEF[k].name))];
  const rows=[['布料',fabs.join('、')||'—'],['布料理由',I.why||'—'],['輪廓',gar.map(l=>l.name).join('、')||'—'],['配件',vis.filter(l=>l.kind==='prop').map(l=>l.name).join('、')||'—'],['靈感來源',I.source||'—'],['文化背景',I.culture||'—'],['設計選擇',I.choice||'—'],['布料來源推測',I.origin||'—'],['永續想法',I.eco.join('、')||'—']];
  for(const[k,v]of rows){x.fillStyle='#7A6F86';x.font='700 22px "Noto Sans TC",sans-serif';x.fillText(k,X,y);x.fillStyle='#1F1B2E';x.font='400 24px "Noto Sans TC",sans-serif';y=wrapText(x,v,X+170,y,R-X-170,32,2)+10;if(y>H-80)break;}
  x.fillStyle='#0E8F82';x.font='700 20px "IBM Plex Mono",monospace';x.fillText('CYSH · 世界的服裝：從配色到設計',X,H-50);
  return c;}
function toURL(c){try{return c.toDataURL('image/png');}catch(e){setStatus('warn','瀏覽器不允許從本機檔案輸出圖片。請用「啟動展場.bat」以 http://localhost 開啟後再下載。');return null;}}
let cardBg=null,cardDesign=null,designOnly=null;
$('btnFinish').addEventListener('click',()=>{if(!S.layers.length){setStatus('warn','先從「搭造型」加入至少一件衣服，再完成作品。');return;}
  cardBg=toURL(buildCard(true));cardDesign=toURL(buildCard(false));if(!cardBg)return;
  const d=document.createElement('canvas');d.width=600;d.height=800;render(d.getContext('2d'),600,800,{design:true,backdrop:true,noForm:true});designOnly=toURL(d);
  $('cardImg').src=cardBg;$('wallConsent').checked=false;$('btnWall').disabled=true;
  try{$('doneDlg').showModal();}catch(e){$('doneDlg').setAttribute('open','');}});
function urlToFile(url,name){const [h,b64]=url.split(',');const bin=atob(b64),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);return new File([u8],name,{type:(h.match(/data:([^;]+)/)||[])[1]||'image/png'});}
/* iPad／平板：用分享面板（可選「儲存影像」存到照片）；電腦：直接下載 */
const dl=(url,name)=>{if(!url)return;
  if(navigator.maxTouchPoints>1&&navigator.share&&navigator.canShare){try{const f=urlToFile(url,name);if(navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).catch(e=>{if(e&&e.name!=='AbortError')plainDl(url,name);});return;}}catch(e){}}
  plainDl(url,name);};
function plainDl(url,name){const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();}
const fname=()=>(info().title.replace(/[\\/:*?"<>|]/g,'')||'作品')+'.png';
$('dlWithBg').addEventListener('click',()=>dl(cardBg,'穿越布料_'+fname()));
$('dlDesign').addEventListener('click',()=>dl(cardDesign,'穿越布料_設計_'+fname()));
$('btnPrint').addEventListener('click',()=>{$('printImg').src=cardBg;setTimeout(()=>window.print(),200);});
$('dlgClose').addEventListener('click',()=>$('doneDlg').close());
$('btnRedesign').addEventListener('click',()=>{$('doneDlg').close();setStep('style');toTools();});
$('wallConsent').addEventListener('change',e=>{$('btnWall').disabled=!e.target.checked;});
$('btnWall').addEventListener('click',()=>{if(!designOnly||!$('wallConsent').checked)return;const im=document.createElement('img');im.src=designOnly;im.alt='展示牆作品：'+info().title;
  const tr=$('wallTrack');tr.prepend(im);while(tr.children.length>12)tr.lastChild.remove();$('wall').hidden=false;$('btnWall').disabled=true;$('btnWall').textContent='已加入展示牆';setTimeout(()=>$('btnWall').textContent='加入展示牆',1500);});

/* ---------- 示範穿搭、重設與下一位 ---------- */
function defaultDesign(){S.layers=[];S.sel=null;S.part='all';S.fabric='woven';S.colors={main:'#328CC1',sub:'#F3E9D2',accent:'#D9B44A'};renderLayers();syncSel();S.dirty=true;}
$('btnReset').addEventListener('click',()=>{S.layers=[];S.sel=null;renderLayers();syncSel();commit();S.dirty=true;setStatus('','設計已清空：從左側選一件款式重新開始（可按「復原」找回）');});
$('btnNext').addEventListener('click',()=>{
  if(window.Camera.isOn())stopCam(true);setView('design');
  ['fTitle','fIdea','fFabricWhy','fSource','fCulture','fChoice'].forEach(id=>$(id).value='');$('fOrigin').value='';document.querySelectorAll('input[name=eco]').forEach(i=>i.checked=false);
  cardBg=cardDesign=designOnly=null;$('cardImg').removeAttribute('src');$('printImg').removeAttribute('src');if($('doneDlg').open)$('doneDlg').close();
  S.tadj={s:1,x:0,y:0};$('tSize').value=1;$('tY').value=0;$('tX').value=0;S.body='std';$('bodySelect').value='std';
  hist.u.length=0;hist.r.length=0;setStep('style');defaultDesign();commit();S.issue=0;paintIssue();$('stageHint').classList.remove('gone');
  window.scrollTo({top:0,behavior:'smooth'});setStatus('','已為下一位參觀者重設：上一位的文字與作品圖都已清除，鏡頭已關閉');});

/* ---------- 啟動（不碰鏡頭） ---------- */
defaultDesign();commit();paintIssue();paintGrid();outs();setAspect();setStep('style');
setStatus('','虛擬人台設計中：先搭造型，再選布、配色。設計全程不使用鏡頭。');
})();
