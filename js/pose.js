/* 真人試穿用的姿勢定位與人物分割：MediaPipe Tasks Vision Pose Landmarker（瀏覽器本機推論）
   - 只在參觀者按下「開啟真人鏡頭」且畫面已出現後才延遲載入；失敗只停用自動定位
   - 兩種設定：lite（流暢優先，不分割）／full＋人物分割（畫質優先）
   - 固定版本：@mediapipe/tasks-vision 0.10.14；模型 pose_landmarker_lite / full (float16/1) */
(function(){
  'use strict';
  const VER='0.10.14';
  const BASE='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+VER;
  const MODELS={
    lite:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    full:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task'
  };
  let vision=null,fileset=null,lm=null,cfgKey='',loading=null,lastTs=-1,delegate='';
  async function create(cfg,dg){
    return vision.PoseLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:MODELS[cfg.model],delegate:dg},runningMode:'VIDEO',numPoses:1,
      minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5,outputSegmentationMasks:!!cfg.seg});
  }
  /* cfg：{model:'lite'|'full', seg:true|false} */
  function load(cfg){
    const key=cfg.model+(cfg.seg?'+seg':'');
    if(lm&&cfgKey===key)return Promise.resolve(lm);
    if(loading&&loading.key===key)return loading.p;
    const p=(async()=>{
      if(!vision){vision=await import(BASE+'/vision_bundle.mjs');fileset=await vision.FilesetResolver.forVisionTasks(BASE+'/wasm');}
      let next;try{next=await create(cfg,'GPU');delegate='GPU';}catch(e){next=await create(cfg,'CPU');delegate='CPU';}
      if(lm){try{lm.close();}catch(e){}}
      lm=next;cfgKey=key;lastTs=-1;return lm;
    })();
    loading={key,p};
    p.catch(()=>{}).finally(()=>{if(loading&&loading.p===p)loading=null;});
    return p;
  }
  /* 回傳 {lm:[33 點]|null, mask:{w,h,data}|null}；source 可以是 video 或 canvas */
  function detect(source,wantMask){
    if(!lm||!source)return null;
    let ts=performance.now();if(ts<=lastTs)ts=lastTs+1;lastTs=ts;
    let out=null;
    try{lm.detectForVideo(source,ts,r=>{
      out={lm:r&&r.landmarks&&r.landmarks[0]?r.landmarks[0].map(p=>({x:p.x,y:p.y,visibility:p.visibility??1})):null,mask:null};
      const m=wantMask&&r&&r.segmentationMasks&&r.segmentationMasks[0];
      if(m){try{out.mask={w:m.width,h:m.height,data:new Float32Array(m.getAsFloat32Array())};}catch(e){}}
    });}catch(e){return null;}
    return out;
  }
  function unload(){if(lm){try{lm.close();}catch(e){}}lm=null;cfgKey='';}
  window.Pose={load,detect,unload,ready:()=>!!lm,config:()=>cfgKey,delegate:()=>delegate,VER,MODELS};
})();
