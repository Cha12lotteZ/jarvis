import {createStudio} from './studio.js';
import {createAI} from './ai.js';
import {createAlarms,thaiNums} from './alarm.js';
{
const $=s=>document.querySelector(s);
const video=$('#cam'),cv=$('#fx'),ctx=cv.getContext('2d'),cursor=$('#cursor')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'cursor'}));
let W=0,H=0,DPR=1;
const resize=()=>{DPR=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0)};
addEventListener('resize',resize);resize();

/* ---------- state ---------- */
let lang=(()=>{try{return localStorage.getItem('jv-lang')||'th'}catch(e){return 'th'}})(),gr=null,stream=null,facing='user',mirror=true,lastT=-1,lastRes=null,frames=0,fpsT=performance.now();
let rec=null,recOn=false,wantListen=false,oneShot=false,speaking=false,awakeUntil=0;
let timerEnd=0,timerId=0,scanUntil=0,torchOn=false;
const holo={rx:.4,ry:0,s:1,grab:null,zoom:null};
const cur={x:-99,y:-99,pinch:false,hoverEl:null};
const gs={cand:'None',since:0,lastFire:0,lastName:''};
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const t=(th,en)=>lang==='th'?th:en;

/* ---------- log / speech out ---------- */
function log(who,text,link){
  const d=document.createElement('div');d.className='ln '+who;d.textContent=text;
  if(link){d.append(' ');const a=document.createElement('a');a.href=link.href;a.target='_blank';a.rel='noopener';a.textContent=link.label;d.append(a)}
  const L=$('#log');L.append(d);while(L.children.length>4)L.firstChild.remove();
}
function pickVoice(){
  const vs=speechSynthesis.getVoices(),want=lang==='th'?'th':'en';
  return vs.find(v=>v.lang.toLowerCase().startsWith(want)&&/male|daniel|google uk english male/i.test(v.name))||vs.find(v=>v.lang.toLowerCase().startsWith(want))||null;
}
let sayTok=0;
function say(text,link){
  log('j',text,link);
  if(!('speechSynthesis' in window))return Promise.resolve();
  speechSynthesis.cancel();
  const tok=++sayTok;
  const u=new SpeechSynthesisUtterance(text);
  u.lang=lang==='th'?'th-TH':'en-GB';const v=pickVoice();if(v)u.voice=v;u.rate=lang==='th'?1.05:1;u.pitch=.9;
  speaking=true;if(recOn)try{rec.abort()}catch(e){}
  return new Promise(res=>{
    const done=()=>{if(tok!==sayTok||!speaking){res();return}speaking=false;res();if(wantListen||oneShot)setTimeout(startRec,250)};
    u.onend=done;u.onerror=done;setTimeout(done,1500+text.length*110);
    speechSynthesis.speak(u);
  });
}

/* ---------- speech in ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function setVoiceChip(){
  const c=$('#voice');
  c.textContent=recOn?(oneShot&&!wantListen?'LISTENING':'MIC ON'):'MIC OFF';
  c.classList.toggle('live',recOn);$('#mic').classList.toggle('on',recOn||wantListen);
}
function startRec(){
  if(!SR||recOn||speaking)return;
  rec=new SR();rec.lang=lang==='th'?'th-TH':'en-US';rec.interimResults=true;rec.continuous=!isIOS&&wantListen;rec.maxAlternatives=1;
  rec.onresult=e=>{
    let fin='',tmp='';
    for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];if(r.isFinal)fin+=r[0].transcript;else tmp+=r[0].transcript}
    $('#heard').textContent=(fin||tmp)?'“'+(fin||tmp)+'”':'';
    if(fin){const req=wantListen&&!oneShot;oneShot=false;handle(fin,req,{voice:true})}
  };
  rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){wantListen=false;oneShot=false;say(t('ไม่ได้รับอนุญาตให้ใช้ไมค์ครับ','Microphone permission denied.'))}};
  rec.onend=()=>{recOn=false;setVoiceChip();setTimeout(()=>$('#heard').textContent='',1500);if(wantListen&&!speaking)setTimeout(startRec,300)};
  try{rec.start();recOn=true}catch(e){recOn=false}
  setVoiceChip();
}
function stopRec(){wantListen=false;oneShot=false;if(rec)try{rec.abort()}catch(e){};recOn=false;setVoiceChip()}
function listenOnce(silent){
  if(!SR){say(t('เบราว์เซอร์นี้ยังไม่รองรับสั่งเสียง ลองพิมพ์คำสั่งแทนครับ','Voice input is not supported here. Try typing.'));return}
  oneShot=true;if(recOn)try{rec.abort()}catch(e){};
  if(!silent)log('j',t('กำลังฟังครับ…','Listening…'));setTimeout(startRec,recOn?300:0);
}

/* ---------- commands ---------- */
const WAKE=/(จา(?:ร์)?วิ[สซดท]|จาร์วิส|jarvis)/i;
function handle(raw,requireWake,opts={}){
  let s=raw.toLowerCase().trim();
  if(!s)return;
  const woke=WAKE.test(s);
  if(requireWake&&!woke&&Date.now()>awakeUntil)return;
  if(!opts.fromAI)log('you',raw);
  s=s.replace(WAKE,'').replace(/^[\s,]+/,'').trim();
  awakeUntil=Date.now()+9000;
  if(!s){say(t('ครับ ว่าไงครับ','Yes, sir?'));if(opts.voice)setTimeout(()=>listenOnce(true),50);return}
  if(alarm.isRinging()){
    if(/เลื่อน|snooze|อีก ?\d/.test(s)){alarm.snooze();return}
    if(/ปิด|หยุด|ตื่นแล้ว|พอ|stop|off|ok|awake/.test(s)){alarm.stop();return}
  }
  const hit=studio.match(s);
  if(hit){studio.run(hit.cmd,hit.q);return}
  const sn=thaiNums(s);sNow=s;
  for(const [re,fn,num] of RULES){const m=(num?sn:s).match(re);if(m){fn(m);return}}
  if(!opts.fromAI&&ai.fallbackOn()){ai.ask(s,{voice:opts.voice});return}
  say(t(`ยังไม่รู้จักคำสั่ง "${raw}" ครับ ลองพูดว่า ช่วยด้วย เพื่อดูคำสั่งทั้งหมด${ai.configured()?'':' หรือตั้งค่า AI เพื่อคุยถามตอบ'}`,`I don't know "${raw}" yet. Say "help" for the list.`));
}
const RULES=[
  [/สร้างคำสั่ง|ตั้งค่าคำสั่ง|แก้คำสั่ง|คำสั่งของฉัน|command studio|my commands/,()=>ACT.studio()],
  [/ตั้งค่า ?ai|ตั้งค่าเอไอ|ai settings/,()=>ACT.ai()],
  [/^(?:ถาม|คุยเรื่อง|ask)\s*(.+)/,m=>ai.ask(m[1],{voice:true})],
  [/เริ่มคุยใหม่|ล้างความจำ|ลืมที่คุย|new chat|reset chat/,()=>ai.reset()],
  [/(?:ยกเลิก|ลบ)(?:การ)?ปลุก|cancel (?:all )?alarms?/,()=>alarm.cancelAll()],
  [/ปลุก(?:อะไร|กี่โมง)?บ้าง|ตั้งปลุกไว้|list alarms|my alarms/,()=>alarm.listSay()],
  [/นาฬิกาปลุก|หน้าปลุก|alarm clock$/,()=>ACT.alarms()],
  [/โหมดข้างเตียง|โหมดนอน|bedside|night mode/,()=>ACT.bedside()],
  [/(?:ปิด|หยุด)(?:เสียง)?ปลุก|stop (?:the )?alarm/,()=>{if(!alarm.stop())say(t('ตอนนี้ไม่มีปลุกที่ดังอยู่ครับ ถ้าจะยกเลิกปลุกที่ตั้งไว้ พูดว่า ยกเลิกปลุก','No alarm is ringing.'))}],
  [/(?<!ปิด|หยุด)(?:ตั้ง)?ปลุก|wake me|set (?:an )?alarm|alarm (?:at|for|in)/,()=>alarm.fromText(sNow)],
  [/ยกเลิกจับเวลา|หยุดจับเวลา|cancel timer|stop timer/,()=>{stopTimer();say(t('ยกเลิกจับเวลาแล้วครับ','Timer cancelled.'))}],
  [/(?:จับเวลา|ตั้งเวลา|timer(?: for)?)\s*(\d+)?\s*(ชั่วโมง|ชม|นาที|วินาที|hours?|minutes?|seconds?|min|sec)?/,m=>{
    const n=+(m[1]||1),u=m[2]||'นาที';const sec=/ชั่วโมง|ชม|hour/.test(u)?n*3600:/วินาที|sec/.test(u)?n:n*60;startTimer(sec)},true],
  [/(?<!เ)ปิดไมค์|เลิกฟัง|stop listening|mic off/,()=>{stopRec();say(t('ปิดการฟังแล้วครับ','Microphone off.'))}],
  [/กี่โมง|^(?:ตอนนี้)?เวลา(?:เท่าไหร่|อะไร)?(?:แล้ว)?(?:ครับ|ค่ะ)?$|what time|^time$/,()=>ACT.time()],
  [/วันนี้วันอะไร|วันนี้วันที่|^วันที่$|what day|what's the date|today's date/,()=>ACT.date()],
  [/ถ่ายรูป|ถ่ายภาพ|เซลฟี่|take a (?:photo|picture)|selfie/,()=>ACT.photo()],
  [/สลับกล้อง|กล้องหน้า|กล้องหลัง|switch camera|flip camera/,()=>ACT.camera()],
  [/(?<!เ)ปิดไฟฉาย|torch off|flashlight off/,()=>setTorch(false)],
  [/ไฟฉาย|torch|flashlight/,()=>setTorch(true)],
  [/แบต|battery/,()=>ACT.battery()],
  [/สภาพอากาศ|อากาศ(?:เป็น|วันนี้|ตอนนี้|ร้อน|หนาว|ดี)|ฝนจะตก|ฝนตกไหม|อุณหภูมิ|weather|temperature/,()=>ACT.weather()],
  [/^สแกน|^scan/,()=>ACT.scan()],
  [/(?<!เ)ปิดเมนู|close menu/,()=>menu(false)],
  [/^(?:เปิด)?เมนู$|^open menu$|^menu$/,()=>menu(true)],
  [/(?:ยูทู[บป]|youtube)\s*(.*)/,m=>openLink('https://www.youtube.com/'+(m[1]?'results?search_query='+encodeURIComponent(m[1]):''),'YouTube')],
  [/^(?:ค้นหา|หาข้อมูล|search(?: for)?|google)\s+(.+)/,m=>openLink('https://www.google.com/search?q='+encodeURIComponent(m[1]),t('ผลการค้นหา "'+m[1]+'"','Results for "'+m[1]+'"'))],
  [/^(?:เปิด)?แผนที่$|^นำทาง$|^maps?$/,()=>openLink('https://maps.google.com','Google Maps')],
  [/สถานะระบบ|^สถานะ$|รายงานสถานะ|status report|^status$/,()=>ACT.status()],
  [/^(?:หยุด|เงียบ|พอแล้ว|stop|quiet|cancel)/,()=>ACT.stop()],
  [/^(?:สวัสดี|หวัดดี|hello|hi|hey)(?:ครับ|ค่ะ|คะ|จ้า|จาวิส)?$/,()=>say(t('สวัสดีครับ จาวิสพร้อมรับคำสั่ง','Hello. Jarvis at your service.'))],
  [/^ขอบคุณ|^thank/,()=>say(t('ยินดีครับ','Always a pleasure.'))],
  [/^(?:ช่วยด้วย|ช่วยเหลือ)$|ทำอะไรได้บ้าง|คำสั่งทั้งหมด|มีคำสั่งอะไร|^help$|what can you do/,()=>ACT.help()]
];
let sNow='';
function openLink(href,label){
  say(t('เปิดให้แล้วครับ ถ้าหน้าใหม่ไม่ขึ้นแตะลิงก์นี้ได้เลย','Opening it. Tap the link if nothing appears.'),{href,label});
  try{window.open(href,'_blank','noopener')}catch(e){}
}
const pad=n=>String(n).padStart(2,'0');
const ACT={
  time(){const d=new Date();say(t(`ตอนนี้ ${d.getHours()} นาฬิกา ${d.getMinutes()} นาทีครับ`,`It's ${d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}.`))},
  date(){const d=new Date();say(t('วันนี้'+d.toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'ครับ','Today is '+d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'.'))},
  photo(){countdown(3,snap)},
  camera(){switchCam(facing==='user'?'environment':'user').then(()=>say(t(facing==='user'?'สลับเป็นกล้องหน้าแล้วครับ':'สลับเป็นกล้องหลังแล้วครับ',facing==='user'?'Front camera.':'Rear camera.')))},
  torch(){setTorch(!torchOn)},
  torchOn(){setTorch(true)},
  torchOff(){setTorch(false)},
  listen(){listenOnce()},
  studio(){menu(false);studio.open()},
  alarms(){menu(false);alarm.open()},
  bedside(){menu(false);alarm.bedside()},
  ai(){menu(false);ai.open()},
  alarmStop(){alarm.stop()},
  alarmSnooze(){alarm.snooze()},
  timer(){startTimer(60)},
  scan(){scanUntil=performance.now()+3200;say(t('กำลังสแกนพื้นที่ครับ','Scanning the area.'))},
  menu(){menu()},
  async battery(){
    if(!navigator.getBattery){say(t('เครื่องนี้ไม่ให้เว็บอ่านค่าแบตเตอรี่ครับ (iPhone ไม่รองรับ)','This browser does not expose battery info.'));return}
    const b=await navigator.getBattery();const p=Math.round(b.level*100);
    say(t(`แบตเตอรี่เหลือ ${p} เปอร์เซ็นต์${b.charging?' กำลังชาร์จอยู่':''}ครับ`,`Battery at ${p} percent${b.charging?', charging':''}.`));
  },
  weather(){
    if(!navigator.geolocation){say(t('อ่านตำแหน่งไม่ได้ครับ','Location unavailable.'));return}
    say(t('กำลังตรวจสภาพอากาศครับ','Checking the weather.'));
    navigator.geolocation.getCurrentPosition(async p=>{
      try{
        const u=`https://api.open-meteo.com/v1/forecast?latitude=${p.coords.latitude.toFixed(3)}&longitude=${p.coords.longitude.toFixed(3)}&current=temperature_2m,relative_humidity_2m,weather_code,precipitation_probability&timezone=auto`;
        const j=await (await fetch(u)).json();const c=j.current;
        say(t(`ตอนนี้ ${Math.round(c.temperature_2m)} องศา ความชื้น ${c.relative_humidity_2m} เปอร์เซ็นต์ ${wx(c.weather_code)}${c.precipitation_probability!=null?' โอกาสฝน '+c.precipitation_probability+' เปอร์เซ็นต์':''}ครับ`,
          `${Math.round(c.temperature_2m)} degrees, humidity ${c.relative_humidity_2m} percent, ${wx(c.weather_code)}.`));
      }catch(e){say(t('ดึงข้อมูลอากาศไม่สำเร็จครับ','Could not fetch the weather.'))}
    },()=>say(t('ต้องอนุญาตตำแหน่งก่อนครับ','I need location permission.')),{timeout:10000,maximumAge:600000});
  },
  status(){const d=new Date();say(t(`ระบบปกติครับ ตอนนี้ ${d.getHours()}:${pad(d.getMinutes())} ตรวจพบมือ ${lastRes?.landmarks?.length||0} ข้าง${timerEnd?' และมีจับเวลาทำงานอยู่':''}`,`All systems normal. ${d.getHours()}:${pad(d.getMinutes())}.`))},
  stop(){if(alarm.stop())return;studio.cancel();speechSynthesis.cancel();speaking=false;stopTimer();menu(false);scanUntil=0;log('j',t('หยุดทุกอย่างแล้วครับ','Standing down.'))},
  help(){menu(true);say(t('ลองพูดว่า จาวิส ตามด้วยคำสั่ง เช่น กี่โมงแล้ว, ถ่ายรูป, จับเวลา 5 นาที, อากาศเป็นไง, เปิดไฟฉาย, ค้นหาร้านกาแฟ, แบตเหลือเท่าไหร่ หรือใช้ท่ามือตามรายการในเมนู ถ้าอยากสร้างคำสั่งของตัวเอง พูดว่า สร้างคำสั่ง ได้เลยครับ',
    'Say Jarvis, then: what time is it, take a photo, timer 5 minutes, weather, torch, search coffee, battery. Gestures are listed in the menu.'))}
};
function wx(c){
  const th=lang==='th';
  if(c===0)return th?'ท้องฟ้าแจ่มใส':'clear sky';if(c<=3)return th?'มีเมฆบางส่วน':'partly cloudy';if(c<=48)return th?'มีหมอก':'foggy';
  if(c<=67||(c>=80&&c<=82))return th?'มีฝนตก':'rain';if(c<=77)return th?'มีหิมะ':'snow';return th?'มีพายุฝนฟ้าคะนอง':'thunderstorms';
}

/* ---------- timer / menu / photo ---------- */
function startTimer(sec){
  timerEnd=Date.now()+sec*1000;clearInterval(timerId);
  const m=Math.floor(sec/60),s=sec%60;
  say(t(`เริ่มจับเวลา ${m?m+' นาที':''}${s?' '+s+' วินาที':''}ครับ`,`Timer set for ${m?m+' min ':''}${s?s+' s':''}.`));
  const chip=$('#timerChip');chip.hidden=false;chip.classList.remove('alert');
  const tick=()=>{const left=Math.max(0,Math.round((timerEnd-Date.now())/1000));chip.textContent='⏱ '+pad(Math.floor(left/60))+':'+pad(left%60);
    if(!left){clearInterval(timerId);timerEnd=0;chip.classList.add('alert');alarm.chime();say(t('หมดเวลาแล้วครับ','Time is up.'));try{navigator.vibrate?.([300,150,300,150,300])}catch(e){};setTimeout(()=>chip.hidden=true,6000)}};
  tick();timerId=setInterval(tick,500);
}
function stopTimer(){clearInterval(timerId);timerEnd=0;$('#timerChip').hidden=true}
function menu(force){const o=$('#menu').classList.toggle('open',force);document.body.classList.toggle('mopen',o)}
const dockRO=new ResizeObserver(()=>document.documentElement.style.setProperty('--dockH',$('#dock').offsetHeight+'px'));dockRO.observe($('#dock'));
function countdown(n,fn){
  const c=$('#count');c.classList.add('on');c.textContent=n;
  const iv=setInterval(()=>{n--;if(n<=0){clearInterval(iv);c.classList.remove('on');fn()}else c.textContent=n},700);
}
function snap(){
  const vw=video.videoWidth,vh=video.videoHeight;if(!vw)return;
  const o=document.createElement('canvas');o.width=W*DPR;o.height=H*DPR;const g=o.getContext('2d');
  const s=Math.max(o.width/vw,o.height/vh),dw=vw*s,dh=vh*s;
  g.save();if(mirror){g.translate(o.width,0);g.scale(-1,1)}g.drawImage(video,(o.width-dw)/2,(o.height-dh)/2,dw,dh);g.restore();
  g.fillStyle='rgba(2,7,13,.25)';g.fillRect(0,0,o.width,o.height);g.drawImage(cv,0,0);
  g.fillStyle='#3ee6ff';g.font=`${14*DPR}px Orbitron, sans-serif`;g.fillText('J.A.R.V.I.S. // '+new Date().toLocaleString('th-TH'),16*DPR,o.height-20*DPR);
  const f=$('#flash');f.style.transition='none';f.style.opacity=.9;requestAnimationFrame(()=>{f.style.transition='opacity .5s';f.style.opacity=0});
  o.toBlob(b=>{const u=URL.createObjectURL(b);$('#shotImg').src=u;$('#shotDl').href=u;$('#shot').classList.add('on');
    say(t('ถ่ายเรียบร้อยครับ แตะ บันทึกรูป ที่มุมขวาบนเพื่อเก็บ','Captured. Tap save at the top right.'))},'image/jpeg',.9);
}

/* ---------- camera ---------- */
async function switchCam(f){
  if(stream)stream.getTracks().forEach(x=>x.stop());
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:f,width:{ideal:960},height:{ideal:720}},audio:false});
  facing=f;mirror=f==='user';torchOn=false;video.classList.toggle('mirror',mirror);
  video.srcObject=stream;await video.play();
}
async function setTorch(on){
  try{
    if(on&&facing!=='environment')await switchCam('environment');
    const tr=stream.getVideoTracks()[0],cap=tr.getCapabilities?.()||{};
    if(!cap.torch)throw 0;
    await tr.applyConstraints({advanced:[{torch:on}]});torchOn=on;
    say(t(on?'เปิดไฟฉายแล้วครับ':'ปิดไฟฉายแล้วครับ',on?'Torch on.':'Torch off.'));
  }catch(e){say(t('เครื่องหรือเบราว์เซอร์นี้ไม่ให้เว็บเปิดไฟฉายครับ (ใช้ได้บน Chrome Android)','This device does not allow torch control from the web.'))}
}

/* ---------- hand model ---------- */
async function loadModel(){
  const V='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const {FilesetResolver,GestureRecognizer}=await import(V+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(V+'/wasm');
  const opt=d=>({baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',delegate:d},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minHandPresenceConfidence:.5,minTrackingConfidence:.5});
  try{gr=await GestureRecognizer.createFromOptions(files,opt('GPU'))}catch(e){gr=await GestureRecognizer.createFromOptions(files,opt('CPU'))}
}
const LINKS=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

function toScreen(p){
  const vw=video.videoWidth||640,vh=video.videoHeight||480,s=Math.max(W/vw,H/vh),dw=vw*s,dh=vh*s;
  return {x:(W-dw)/2+(mirror?1-p.x:p.x)*dw,y:(H-dh)/2+p.y*dh};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function drawHand(P,label,pinch){
  ctx.lineWidth=2;ctx.strokeStyle='rgba(62,230,255,.85)';ctx.beginPath();
  for(const [a,b] of LINKS){ctx.moveTo(P[a].x,P[a].y);ctx.lineTo(P[b].x,P[b].y)}ctx.stroke();
  ctx.fillStyle='#dff9ff';for(const p of P){ctx.beginPath();ctx.arc(p.x,p.y,2.4,0,7);ctx.fill()}
  ctx.strokeStyle=pinch?'#ff4a3d':'#3ee6ff';for(const i of [4,8,12,16,20]){ctx.beginPath();ctx.arc(P[i].x,P[i].y,7,0,7);ctx.stroke()}
  const c=P[9],r=dist(P[0],P[9])*.55,a=performance.now()/700;
  ctx.strokeStyle='rgba(62,230,255,.6)';ctx.setLineDash([6,8]);ctx.beginPath();ctx.arc(c.x,c.y,r,a,a+5.2);ctx.stroke();ctx.setLineDash([]);
  if(label){ctx.font='600 12px Orbitron, sans-serif';const w=ctx.measureText(label).width+14,x=P[0].x-w/2,y=P[0].y+16;
    ctx.fillStyle='rgba(2,7,13,.75)';ctx.fillRect(x,y,w,22);ctx.strokeStyle='#3ee6ff';ctx.strokeRect(x,y,w,22);ctx.fillStyle='#dff9ff';ctx.fillText(label,x+7,y+15)}
}
function processHands(res,now){
  const L=res.landmarks||[];$('#hands').textContent=L.length;
  const pinchers=[];let primary=null;
  L.forEach((lm,i)=>{
    const P=lm.map(toScreen),size=dist(P[0],P[9])||1,g=res.gestures?.[i]?.[0];
    const name=g&&g.score>.6?g.categoryName:'None';
    const pd=dist(P[4],P[8])/size,pinch=pd<((i===0&&cur.pinch)? 0.45 : 0.33);
    if(pinch)pinchers.push({x:(P[4].x+P[8].x)/2,y:(P[4].y+P[8].y)/2});
    drawHand(P,studio.gestureLabel(name),pinch);
    if(i===0)primary={P,name,pinch};
  });
  if(!primary){cursor.classList.remove('on');setHover(null);gs.cand='None';holo.grab=null;holo.zoom=null;$('#gest').textContent='—';return}
  // cursor
  const tg=primary.pinch?{x:(primary.P[4].x+primary.P[8].x)/2,y:(primary.P[4].y+primary.P[8].y)/2}:primary.P[8];
  cur.x+=(tg.x-cur.x)*.55;cur.y+=(tg.y-cur.y)*.55;
  cursor.style.transform=`translate(${cur.x}px,${cur.y}px)`;cursor.classList.add('on');cursor.classList.toggle('pinch',primary.pinch);
  const el=document.elementFromPoint(cur.x,cur.y)?.closest('[data-act],[data-cmd]')||null;setHover(el);
  if(primary.pinch&&!cur.pinch&&pinchers.length<2&&el){el.click();try{navigator.vibrate?.(25)}catch(e){}}
  cur.pinch=primary.pinch;
  // two-hand zoom
  if(pinchers.length===2){const d=dist(pinchers[0],pinchers[1]);if(!holo.zoom)holo.zoom={d0:d,s0:holo.s};holo.s=Math.min(2.6,Math.max(.4,holo.zoom.s0*d/holo.zoom.d0))}else holo.zoom=null;
  // grab-rotate
  if(primary.name==='Closed_Fist'){const c=primary.P[9];if(holo.grab){holo.ry+=(c.x-holo.grab.x)*.012;holo.rx+=(c.y-holo.grab.y)*.012}holo.grab={x:c.x,y:c.y}}else holo.grab=null;
  // discrete gestures: hold 450ms, cooldown 1.6s
  $('#gest').textContent=studio.gestureLabel(primary.name)||'—';
  if(alarm.isRinging()&&now-gs.lastFire>1200&&(primary.name==='Thumb_Up'||primary.name==='Open_Palm')){
    if(primary.name!==gs.cand){gs.cand=primary.name;gs.since=now}
    else if(now-gs.since>500){gs.lastFire=now;gs.since=now+99999;primary.name==='Thumb_Up'?alarm.stop():alarm.snooze()}
    return}
  if(primary.name!==gs.cand){gs.cand=primary.name;gs.since=now}
  else if(!studio.isOpen()&&studio.gestureFn(gs.cand)&&now-gs.since>450&&(gs.cand!==gs.lastName||now-gs.lastFire>1600)&&now-gs.lastFire>900){
    gs.lastFire=now;gs.lastName=gs.cand;gs.since=now+99999;studio.gestureFn(gs.cand)();try{navigator.vibrate?.(40)}catch(e){}
  }
}
function setHover(el){if(cur.hoverEl===el)return;cur.hoverEl?.classList.remove('hover');el?.classList.add('hover');cur.hoverEl=el}

/* ---------- holo core ---------- */
const PHI=(1+Math.sqrt(5))/2,VERT=[];
for(const a of [-1,1])for(const b of [-1,1]){VERT.push([0,a,b*PHI],[a,b*PHI,0],[b*PHI,0,a])}
const EDGES=[];VERT.forEach((p,i)=>VERT.forEach((q,j)=>{if(j>i&&Math.abs(Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])-2)<.01)EDGES.push([i,j])}));
function drawHolo(now){
  if(!holo.grab){holo.ry+=.006;holo.rx+=(.4-holo.rx)*.004}
  const cx=W/2,cy=H*.38,R=Math.min(W,H)*.16*holo.s,listen=recOn||speaking||thinkingOn,pulse=listen?1+Math.sin(now/180)*.06:1;
  ctx.save();ctx.translate(cx,cy);
  ctx.strokeStyle=listen?'rgba(62,230,255,.9)':'rgba(62,230,255,.45)';
  [[1.55,now/2400,4.2,2],[1.32,-now/1700,2.6,3],[1.75,now/3600,1.2,1]].forEach(([k,a,len,w])=>{ctx.lineWidth=w;ctx.beginPath();ctx.arc(0,0,R*k*pulse,a,a+len);ctx.stroke();ctx.beginPath();ctx.arc(0,0,R*k*pulse,a+Math.PI,a+Math.PI+len*.4);ctx.stroke()});
  for(let i=0;i<48;i++){const a=i/48*Math.PI*2,r1=R*1.9,r2=r1+(i%4?4:10);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);ctx.stroke()}
  const cX=Math.cos(holo.rx),sX=Math.sin(holo.rx),cY=Math.cos(holo.ry),sY=Math.sin(holo.ry),k=R/1.902;
  const pts=VERT.map(([x,y,z])=>{const x1=x*cY+z*sY,z1=-x*sY+z*cY,y1=y*cX-z1*sX,z2=y*sX+z1*cX,f=3.6/(3.6+z2*.35);return [x1*k*f,y1*k*f,z2]});
  ctx.lineWidth=1.6;for(const [a,b] of EDGES){const z=(pts[a][2]+pts[b][2])/2;ctx.strokeStyle=`rgba(62,230,255,${.35+(1-z/2)*.3})`;ctx.beginPath();ctx.moveTo(pts[a][0],pts[a][1]);ctx.lineTo(pts[b][0],pts[b][1]);ctx.stroke()}
  const gl=ctx.createRadialGradient(0,0,0,0,0,R*.55);gl.addColorStop(0,listen?'rgba(255,255,255,.95)':'rgba(220,250,255,.7)');gl.addColorStop(.4,'rgba(62,230,255,.55)');gl.addColorStop(1,'rgba(62,230,255,0)');
  ctx.fillStyle=gl;ctx.beginPath();ctx.arc(0,0,R*.55*pulse,0,7);ctx.fill();
  ctx.restore();
}
function drawScan(now){
  if(now>scanUntil)return;
  const p=1-(scanUntil-now)/3200,y=(p*1.6%1)*H;
  const g=ctx.createLinearGradient(0,y-80,0,y);g.addColorStop(0,'rgba(62,230,255,0)');g.addColorStop(1,'rgba(62,230,255,.35)');
  ctx.fillStyle=g;ctx.fillRect(0,y-80,W,80);ctx.fillStyle='#3ee6ff';ctx.fillRect(0,y,W,2);
  ctx.font='700 13px Orbitron, sans-serif';ctx.fillText('SCANNING '+Math.round(p*100)+'%',14,y-8);
  ctx.strokeStyle='rgba(62,230,255,.7)';ctx.lineWidth=2;const m=28,s=36;
  [[m,m+60,1,1],[W-m,m+60,-1,1],[m,H-200,1,-1],[W-m,H-200,-1,-1]].forEach(([x,y2,dx,dy])=>{ctx.beginPath();ctx.moveTo(x,y2+s*dy);ctx.lineTo(x,y2);ctx.lineTo(x+s*dx,y2);ctx.stroke()});
}

/* ---------- hud toast ---------- */
let toastT=0;
function hud(text){const el=$('#toast');el.textContent=text;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),3200)}

/* ---------- command studio ---------- */
let thinkingOn=false,camPaused=false;
function closeSheets(){studio.close();ai.close();alarm.close();menu(false)}
const studio=createStudio({say,ACT,startTimer,openLink,log,hud,t,getLang:()=>lang,closeSheets:()=>closeSheets(),
  ask:q=>ai.ask(q),vibrate:p=>{try{navigator.vibrate?.(p)}catch(e){}},tiles:$('#customTiles')});
const ai=createAI({say,log,hud,t,closeSheets:()=>closeSheets(),
  thinking:on=>{thinkingOn=on},
  exec:c=>handle(c,false,{fromAI:true}),
  followUp:()=>listenOnce(true),
  customPhrases:()=>studio.phrases()});
const alarm=createAlarms({say,log,t,isIOS,closeSheets:()=>closeSheets(),
  pauseCam:()=>{camPaused=true;lastRes=null;if(stream)stream.getTracks().forEach(x=>x.stop());stream=null},
  resumeCam:()=>{if(!camPaused)return;camPaused=false;switchCam(facing).catch(()=>{})}});

/* ---------- loop ---------- */
function loop(){
  requestAnimationFrame(loop);
  const now=performance.now();
  if(gr&&video.readyState>=2&&video.currentTime!==lastT){lastT=video.currentTime;try{lastRes=gr.recognizeForVideo(video,now);frames++}catch(e){}}
  ctx.clearRect(0,0,W,H);
  drawHolo(now);
  if(lastRes)processHands(lastRes,now);
  drawScan(now);
  if(now-fpsT>1000){$('#fps').textContent=frames;frames=0;fpsT=now}
}

/* ---------- UI wiring ---------- */
document.addEventListener('click',e=>{
  const c=e.target.closest('[data-cmd]');if(c){menu(false);studio.runById(c.dataset.cmd);return}
  const b=e.target.closest('[data-act]');if(b&&ACT[b.dataset.act])ACT[b.dataset.act]()});
$('#form').addEventListener('submit',e=>{e.preventDefault();const v=$('#txt').value.trim();if(v){handle(v,false);$('#txt').value=''}});
$('#mic').addEventListener('click',()=>{
  if(!SR){say(t('เบราว์เซอร์นี้ไม่รองรับสั่งเสียง ใช้ Chrome บน Android หรือ Safari บน iPhone ครับ','Voice is not supported in this browser.'));return}
  if(wantListen){stopRec();log('j',t('ปิดไมค์แล้วครับ','Mic off.'))}
  else{wantListen=true;startRec();log('j',t('เปิดไมค์ตลอดแล้วครับ เรียก "จาวิส" ก่อนพูดคำสั่ง','Always listening. Say "Jarvis" before a command.'))}
});
$('#lang').textContent=lang.toUpperCase();
$('#lang').addEventListener('click',()=>{lang=lang==='th'?'en':'th';try{localStorage.setItem('jv-lang',lang)}catch(e){};$('#lang').textContent=lang.toUpperCase();if(recOn)try{rec.abort()}catch(e){};say(t('เปลี่ยนเป็นภาษาไทยแล้วครับ','Switched to English.'))});
speechSynthesis?.addEventListener?.('voiceschanged',()=>{});

$('#go').addEventListener('click',async()=>{
  const go=$('#go'),msg=$('#bootMsg');go.disabled=true;
  try{speechSynthesis.speak(new SpeechSynthesisUtterance(' '))}catch(e){}
  alarm.unlock();
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){msg.textContent='ต้องเปิดหน้านี้ผ่านลิงก์ https:// ถึงจะใช้กล้องได้';go.disabled=false;return}
  msg.textContent='กำลังเปิดกล้อง…';
  try{await switchCam('user')}catch(e){msg.textContent='เปิดกล้องไม่ได้ — กดอนุญาตกล้องในเบราว์เซอร์แล้วลองใหม่';go.disabled=false;return}
  msg.textContent='กำลังโหลดระบบจับมือ (ครั้งแรกอาจใช้ 5–15 วินาที)…';
  try{await Promise.race([loadModel(),new Promise((_,r)=>setTimeout(()=>r(0),25000))])}catch(e){log('j','โหลดระบบจับมือไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วรีเฟรช — สั่งเสียงยังใช้ได้')}
  $('#boot').classList.add('gone');loop();
  say(t('ระบบจาวิสพร้อมทำงานครับ ทำมือรูปเลิฟยูเพื่อสั่งด้วยเสียง หรือแบมือเพื่อเปิดเมนู','Jarvis online. Show the I-love-you sign to speak, open your palm for the menu.'));
});

/* ---------- install as app ---------- */
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let dismissed=false;try{dismissed=localStorage.getItem('jv-install-x')==='1'}catch(e){}
const inst=$('#install');let deferred=null;
if(!standalone&&!dismissed){
  if(isIOS){$('#installIOS').hidden=false;inst.classList.add('on')}
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('#installAnd').hidden=false;inst.classList.add('on')});
}
$('#installBtn').addEventListener('click',async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice;deferred=null;inst.classList.remove('on')});
$('#installX').addEventListener('click',()=>{inst.classList.remove('on');try{localStorage.setItem('jv-install-x','1')}catch(e){}});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
}
