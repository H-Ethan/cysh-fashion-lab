/* 攝影機：只在使用者按下按鈕後才啟動；關閉時停止所有 tracks */
(function(){
  'use strict';
  let stream=null;
  function explain(err){
    const n=err&&err.name;
    if(n==='NotAllowedError'||n==='SecurityError')return'攝影機權限被拒絕。請點網址列左側的鎖頭圖示，把「攝影機」改成允許，再按一次「開啟攝影機」。';
    if(n==='NotFoundError'||n==='OverconstrainedError')return'找不到可用的攝影機。請確認外接鏡頭已插好，或改用展示照片模式。';
    if(n==='NotReadableError'||n==='TrackStartError')return'攝影機正被其他程式使用（例如 Teams、LINE、相機 App）。請關閉那些程式後再試。';
    if(n==='AbortError')return'攝影機啟動被中斷，請再試一次。';
    return'攝影機無法啟動（'+(n||'未知錯誤')+'）。可改用展示照片模式繼續設計。';
  }
  function supportIssue(){
    if(!window.isSecureContext)return'這個網頁不是從安全來源開啟（例如直接點兩下 HTML 檔）。請用「啟動展場.bat」開啟 http://localhost 網址，攝影機才能使用。';
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return'這個瀏覽器不支援攝影機功能，請改用最新版 Chrome 或 Edge。';
    return null;
  }
  async function start(video,deviceId){
    const issue=supportIssue();if(issue)throw{name:'Unsupported',message:issue};
    stop(video);
    const constraints={audio:false,video:deviceId?{deviceId:{exact:deviceId},width:{ideal:1280},height:{ideal:960}}:{facingMode:'user',width:{ideal:1280},height:{ideal:960}}};
    try{stream=await navigator.mediaDevices.getUserMedia(constraints);}
    catch(e){throw{name:e.name,message:explain(e)};}
    video.srcObject=stream;video.muted=true;video.setAttribute('playsinline','');
    try{await video.play();}catch(e){}
    await new Promise(r=>{if(video.videoWidth)r();else video.onloadedmetadata=()=>r();setTimeout(r,2500);});
    return stream;
  }
  function stop(video){
    if(stream){stream.getTracks().forEach(t=>{try{t.stop();}catch(e){}});stream=null;}
    if(video){try{video.pause();}catch(e){}video.srcObject=null;}
  }
  async function list(){try{const d=await navigator.mediaDevices.enumerateDevices();return d.filter(x=>x.kind==='videoinput');}catch(e){return[];}}
  function currentId(){const t=stream&&stream.getVideoTracks()[0];return t&&t.getSettings?t.getSettings().deviceId:'';}
  window.Camera={start,stop,list,currentId,isOn:()=>!!stream,supportIssue};
})();
