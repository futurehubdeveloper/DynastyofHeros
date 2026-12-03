// Zero-dependency headless Chrome capture of the actual bridge cutscene.
// Safe-gait branch preview, without changing live walking animations.
// Logs a small JPEG to GitHub Actions for human visual QA.
// Run after the profile-shin+shoe retarget to inspect the real camera view.
const {spawn}=require('node:child_process');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const port=9223,chrome=process.env.CHROME_BIN||'google-chrome';
const proc=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu',
  '--disable-dev-shm-usage','--hide-scrollbars','--window-size=1280,720',
  '--remote-debugging-port='+port,'--remote-allow-origins=*',
  '--user-data-dir=/tmp/doh-bridge-chrome-qa','about:blank'],
  {stdio:'ignore'});
let ws;
const fetchPage=async()=> {
  for(let attempt=0;attempt<80;attempt++){
    try {
      const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
      const p=pages.find(x=>x.type==='page');if(p)return p;
    } catch(_){}
    await sleep(250);
  }
  throw Error('Headless Chrome did not start');
};
async function main(){
  const target=await fetchPage();
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  let id=0;const pending=new Map();
  ws.addEventListener('message',e=>{
    const m=JSON.parse(e.data);
    if(!pending.has(m.id))return;
    const q=pending.get(m.id);pending.delete(m.id);
    m.error?q.reject(new Error(JSON.stringify(m.error))):q.resolve(m.result);
  });
  const cmd=(method,params={})=>new Promise((resolve,reject)=>{
    const seq=++id;pending.set(seq,{resolve,reject});
    ws.send(JSON.stringify({id:seq,method,params}));
  });
  await cmd('Page.enable');
  await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride',
    {width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await cmd('Page.navigate',{url:'http://127.0.0.1:8000/tests/village-visual-qa.html'});
  let ready=false,info;
  for(let i=0;i<100;i++){
    const response=await cmd('Runtime.evaluate',{
      expression:"JSON.stringify(window.__bridgeQA||null)",
      returnByValue:true
    });
    info=response.result?.value||'null';
    if(info.includes('"ready"')){ready=true;break;}
    if(info.includes('"finished"'))break;
    await sleep(250);
  }
  if(!ready)throw Error('Bridge did not initialize: '+info);
  // Capture mid-walk, with the source GLBs and their real skinning/shoes.
  await sleep(3000);
  const shot=await cmd('Page.captureScreenshot',{
    format:'jpeg',quality:60,
    clip:{x:0,y:170,width:740,height:510,scale:1},
    captureBeyondViewport:false
  });
  if(!shot.data||shot.data.length<300)throw Error('Screenshot was empty');
  console.log('VISUAL_QA_BRIDGE_JPEG='+shot.data);
  // Also inspect the soldier squad later in the very same 27-second bridge scene.
  await sleep(10000);
  const guards=await cmd('Page.captureScreenshot',{
    format:'jpeg',quality:60,
    clip:{x:0,y:130,width:740,height:540,scale:1},
    captureBeyondViewport:false
  });
  if(!guards.data||guards.data.length<300)throw Error('Royal Guard screenshot was empty');
  console.log('VISUAL_QA_GUARDS_JPEG='+guards.data);
  console.log('Visual capture complete. Both cast groups must retain natural full bodies.');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;}).finally(()=>{
  try{ws?.close()}catch(_){}
  proc.kill();
});
