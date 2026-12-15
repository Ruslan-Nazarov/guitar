export function detectPitch(samples,sampleRate,minHz=55,maxHz=420){
  if(!samples||samples.length<1024||!Number.isFinite(sampleRate))return null;
  const stride=sampleRate>=32000?2:1, rate=sampleRate/stride, n=Math.floor(samples.length/stride);
  const data=new Float32Array(n);
  let mean=0;for(let i=0;i<n;i++){let sum=0;for(let j=0;j<stride;j++)sum+=samples[i*stride+j];data[i]=sum/stride;mean+=data[i];}mean/=n;
  let power=0;for(let i=0;i<n;i++){data[i]-=mean;power+=data[i]*data[i];}
  const rms=Math.sqrt(power/n);if(rms<.0012)return null;
  const lo=Math.max(2,Math.floor(rate/maxHz)),hi=Math.min(Math.ceil(rate/minHz),Math.floor(n/2)-2);
  if(lo>=hi)return null;
  const span=n-hi-1, diff=new Float64Array(hi+1);
  let cumulative=0;diff[0]=1;
  for(let tau=1;tau<=hi;tau++){
    let sum=0;for(let i=0;i<span;i++){const delta=data[i]-data[i+tau];sum+=delta*delta;}
    cumulative+=sum;diff[tau]=cumulative>0?sum*tau/cumulative:1;
  }
  let lag=-1;
  for(let t=lo;t<hi;t++){
    if(diff[t]<.15){while(t+1<=hi&&diff[t+1]<diff[t])t++;lag=t;break;}
  }
  if(lag<0){for(let t=lo;t<=hi;t++)if(lag<0||diff[t]<diff[lag])lag=t;}
  if(lag<=lo||lag>=hi||diff[lag]>.22)return null;
  const a=diff[lag-1],b=diff[lag],c=diff[lag+1],den=a-2*b+c;
  const correction=Math.abs(den)>1e-12?Math.max(-.5,Math.min(.5,.5*(a-c)/den)):0;
  const frequency=rate/(lag+correction);
  return frequency>=minHz&&frequency<=maxHz?{frequency,confidence:1-b,rms}:null;
}

export function centsBetween(hz,target){return 1200*Math.log2(hz/target);}
export const strings=[{"number":6,"note":"E2","hz":82.4069},{"number":5,"note":"A2","hz":110},{"number":4,"note":"D3","hz":146.8324},{"number":3,"note":"G3","hz":195.9977},{"number":2,"note":"B3","hz":246.9417},{"number":1,"note":"E4","hz":329.6276}];
export const chords={"Am":{"frets":[-1,0,2,2,1,0],"fingers":[0,0,2,3,1,0],"notes":"A – C – E"},"E":{"frets":[0,2,2,1,0,0],"fingers":[0,2,3,1,0,0],"notes":"E – G♯ – B"},"Dm":{"frets":[-1,-1,0,2,3,1],"fingers":[0,0,0,2,3,1],"notes":"D – F – A"},"Em":{"frets":[0,2,2,0,0,0],"fingers":[0,2,3,0,0,0],"notes":"E – G – B"},"C":{"frets":[-1,3,2,0,1,0],"fingers":[0,3,2,0,1,0],"notes":"C – E – G"},"G":{"frets":[3,2,0,0,0,3],"fingers":[2,1,0,0,0,3],"notes":"G – B – D"},"D":{"frets":[-1,-1,0,2,3,2],"fingers":[0,0,0,1,3,2],"notes":"D – F♯ – A"},"A":{"frets":[-1,0,2,2,2,0],"fingers":[0,0,1,2,3,0],"notes":"A – C♯ – E"},"A7":{"frets":[-1,0,2,0,2,0],"fingers":[0,0,2,0,3,0],"notes":"A – C♯ – E – G"}};
export function chooseString(hz,selection="auto"){return selection==="auto"?strings.reduce((best,s)=>Math.abs(centsBetween(hz,s.hz))<Math.abs(centsBetween(hz,best.hz))?s:best,strings[0]):strings.find(s=>String(s.number)===String(selection))||strings[0];}

export function trainerPosition(tick,beats,count,length){
  if(tick<count)return {countIn:true,remaining:count-tick,index:0,beat:0,transitions:0};
  const elapsed=tick-count, switches=Math.floor(elapsed/beats);
  return {countIn:false,remaining:0,index:switches%length,beat:elapsed%beats+1,transitions:switches};
}


import {ensureAudio, playTone} from './audio.js';
const byId=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs,text=''){
  const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text)e.textContent=text;return e;
}
function drawChord(root,name){
  const c=chords[name];if(!c)return;
  const svg=svgEl('svg',{viewBox:'0 0 180 145',role:'img','aria-label':'Аппликатура '+name});
  for(let i=0;i<6;i++){
    const x=25+26*i,f=c.frets[i];
    svg.append(svgEl('line',{x1:x,y1:30,x2:x,y2:114,stroke:'currentColor',opacity:.65}));
    svg.append(svgEl('text',{x,y:142,'text-anchor':'middle','font-size':10,fill:'currentColor'},String(6-i)));
    if(f<0)svg.append(svgEl('text',{x,y:20,'text-anchor':'middle','font-size':16,fill:'currentColor'},'×'));
    else if(f===0)svg.append(svgEl('circle',{cx:x,cy:15,r:4.5,fill:'none',stroke:'currentColor'}));
  }
  for(let j=0;j<=4;j++)svg.append(svgEl('line',{x1:25,y1:30+21*j,x2:155,y2:30+21*j,stroke:'currentColor','stroke-width':j===0?3:1,opacity:.8}));
  for(let i=0;i<6;i++){
    const f=c.frets[i],x=25+26*i;if(f<=0)continue;
    const y=30+(f-.5)*21;
    svg.append(svgEl('circle',{cx:x,cy:y,r:9,fill:'var(--accent)'}),svgEl('text',{x,y:y+3.7,'text-anchor':'middle','font-size':11,fill:'white'},String(c.fingers[i])));
  }
  root.replaceChildren(svg);
}
export function initExtraPractice(){
  const tuner=byId('practice-tuner'), trainer=byId('practice-trainer');if(!tuner||!trainer)return;
  const tunerBtn=byId('tuner-start'), tuning=byId('tuner-string'), meter=byId('tuner-meter');
  let stream=null,micCtx=null,source=null,analyser=null,monitorGain=null,raf=0,micToken=0,requesting=false,lastFrame=0,history=[],lastString=null;
  function resetPitch(message){
    byId('tuner-frequency').textContent='— Гц';byId('tuner-cents').textContent='—';
    byId('tuner-note').textContent=tuning.value==='auto'?'—':chooseString(110,tuning.value).note;
    meter.style.setProperty('--needle','50%');meter.classList.remove('in-tune');byId('tuner-status').textContent=message;
  }
  function stopTuner(message='Микрофон выключен'){
    micToken++;requesting=false;if(raf)cancelAnimationFrame(raf);raf=0;
    if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
    if(source)try{source.disconnect();}catch{}source=null;if(analyser)try{analyser.disconnect();}catch{}analyser=null;if(monitorGain)try{monitorGain.disconnect();}catch{}monitorGain=null;
    byId('tuner-level').value=0;byId('practice-extra-button').classList.remove('tool-running');
    if(micCtx)micCtx.close().catch(()=>{});micCtx=null;
    history=[];lastString=null;tunerBtn.textContent='Включить микрофон';resetPitch(message);
  }
  function frame(t){
    if(!stream||!analyser||!micCtx)return;
    raf=requestAnimationFrame(frame);
    if(t-lastFrame<110)return;lastFrame=t;
    const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data);
    let energy=0;for(const sample of data)energy+=sample*sample;const rms=Math.sqrt(energy/data.length);
    byId('tuner-level').value=Math.min(1,rms*14);
    if(micCtx.state!=='running'){stopTuner('Обработка звука приостановлена. Включите микрофон снова.');return;}
    const result=detectPitch(data,micCtx.sampleRate);
    if(!result){history=[];lastString=null;resetPitch(rms<.0012?'Сигнал слабый или отсутствует. Поднесите устройство ближе к гитаре.':'Сигнал есть. Извлеките одну струну и приглушите остальные.');return;}
    const nearest=chooseString(result.frequency,tuning.value);
    const diff=centsBetween(result.frequency,nearest.hz);
    if(lastString!==nearest.number){history=[];lastString=nearest.number;}
    history.push(result.frequency);if(history.length>5)history.shift();
    const sorted=[...history].sort((a,b)=>a-b),hz=sorted[Math.floor(sorted.length/2)],cents=centsBetween(hz,nearest.hz);
    byId('tuner-note').textContent=nearest.note+' · '+nearest.number+'-я струна';
    byId('tuner-frequency').textContent=hz.toFixed(1)+' Гц';
    byId('tuner-target').textContent='Цель: '+nearest.hz.toFixed(2)+' Гц';
    byId('tuner-cents').textContent=(cents>0?'+':'')+Math.round(cents)+' центов';
    meter.style.setProperty('--needle',String(50+Math.max(-50,Math.min(50,cents)))+'%');
    const good=Math.abs(cents)<=5&&history.length>=3;
    meter.classList.toggle('in-tune',good);
    byId('tuner-status').textContent=good?'Настроено':Math.abs(diff)>250?'Проверьте выбранную струну и октаву. Не натягивайте резко.':history.length<3?'Уточняю высоту…':cents<0?'Ниже цели — осторожно повысьте высоту.':'Выше цели — немного ослабьте струну.';
  }
  async function startTuner(){
    if(stream||requesting){stopTuner();return;}
    if(!navigator.mediaDevices?.getUserMedia){resetPitch('Микрофон недоступен. Откройте сайт по HTTPS в обычном браузере Safari или Chrome.');return;}
    document.dispatchEvent(new CustomEvent('guitar:audio-exclusive',{detail:'tuner'}));
    const token=++micToken;requesting=true;tunerBtn.textContent='Отмена';resetPitch('Запрашиваю доступ к микрофону…');
    try{
      const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)throw Error('Web Audio');
      // Create and resume inside the user gesture, before awaiting permission on iPad.
      const ctx=new AudioCtx();micCtx=ctx;const resumed=ctx.resume().catch(()=>{});
      let incoming;try{incoming=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});}catch(error){if(error.name!=='OverconstrainedError'&&error.name!=='TypeError')throw error;if(token!==micToken)return;incoming=await navigator.mediaDevices.getUserMedia({audio:true,video:false});}
      if(token!==micToken){incoming.getTracks().forEach(t=>t.stop());try{await ctx.close();}catch{}return;}
      stream=incoming;await resumed;if(token!==micToken)return;
      if(ctx.state!=='running')await ctx.resume();if(token!==micToken)return;
      if(ctx.state!=='running')throw Error('AudioContext suspended');
      source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=4096;source.connect(analyser);
      // Keep the Web Audio graph actively pulled on WebKit; mute the output to avoid feedback.
      monitorGain=ctx.createGain();monitorGain.gain.value=0;analyser.connect(monitorGain);monitorGain.connect(ctx.destination);
      byId('practice-extra-button').classList.add('tool-running');
      requesting=false;tunerBtn.textContent='Выключить микрофон';lastFrame=0;resetPitch('Извлеките одну открытую струну.');raf=requestAnimationFrame(frame);
      stream.getTracks().forEach(track=>track.addEventListener('ended',()=>{if(token===micToken)stopTuner('Доступ к микрофону завершён.');}));
    }catch(e){if(token===micToken)stopTuner(e.name==='NotAllowedError'?'Доступ запрещён. Разрешите микрофон в настройках сайта.':e.name==='NotFoundError'?'Микрофон не найден.':e.name==='NotReadableError'?'Микрофон занят или недоступен. Закройте другие приложения.':'Не удалось открыть микрофон. Откройте сайт в обычном браузере и повторите.');}
  }
  tunerBtn.addEventListener('click',startTuner);
  tuning.addEventListener('change',()=>{history=[];lastString=null;resetPitch(stream?'Извлеките выбранную открытую струну.':'Микрофон выключен');byId('tuner-target').textContent=tuning.value==='auto'?'Стандартный строй · A4 = 440 Гц':'Цель: '+chooseString(110,tuning.value).hz.toFixed(2)+' Гц';});
  byId('tuner-reference').addEventListener('click',()=>{
    if(stream||requesting)stopTuner();
    if(tuning.value==='auto'){resetPitch('Выберите конкретную струну для эталонного звука.');return;}
    document.dispatchEvent(new CustomEvent('guitar:audio-exclusive',{detail:'reference'}));
    playTone(chooseString(110,tuning.value).hz,1.2,'sine',0,.18);
  });

  const slots=[1,2,3,4].map(i=>byId('trainer-chord-'+i));
  const mode=byId('trainer-mode'), bpmInput=byId('trainer-bpm'), beatInput=byId('trainer-beats');
  const start=byId('trainer-start'), next=byId('trainer-next');
  const storeKey='guitar_chord_trainer_v1';
  let saved={};try{saved=JSON.parse(localStorage.getItem(storeKey))||{};}catch{}
  slots.forEach((s,i)=>{
    if(i>1)s.add(new Option('—',''));
    for(const name of Object.keys(chords))s.add(new Option(name,name));
    const desired=Array.isArray(saved.sequence)?saved.sequence[i]:undefined;
    s.value=desired&&chords[desired]?desired:desired===''&&i>1?'':['Am','E','',''][i];
  });
  if(saved.mode==='manual'||saved.mode==='timed')mode.value=saved.mode;
  if([2,4,8].includes(saved.beats))beatInput.value=String(saved.beats);
  if(Number.isFinite(saved.bpm))bpmInput.value=String(Math.min(180,Math.max(30,Math.round(saved.bpm))));
  let sequence=[],index=0,transitions=0,beat=0,countText='',running=false,pending=false,ctx=null,handle=null,nextAt=0,tick=0,token=0;
  const scheduled=new Set(),visuals=new Set();
  function getBpm(){const n=Number(bpmInput.value);return Number.isFinite(n)&&n>0?Math.min(180,Math.max(30,Math.round(n))):60;}
  function renderTrainer(){
    byId('trainer-current').textContent=sequence[index]||'—';
    byId('trainer-upcoming').textContent=sequence[(index+1)%sequence.length]||'—';
    drawChord(byId('trainer-diagram'),sequence[index]);
    drawChord(byId('trainer-next-diagram'),sequence[(index+1)%sequence.length]);
    byId('trainer-beat').textContent=countText||(running?'Доля '+beat+' / '+beatInput.value:mode.value==='manual'?'Свободный темп':'Готов к началу');
    byId('trainer-count').textContent='Подсказок к смене: '+transitions;
    start.textContent=running||pending?'Стоп':'Старт с отсчётом';
    start.hidden=mode.value==='manual';next.hidden=mode.value!=='manual';
    byId('trainer-speed-settings').hidden=mode.value==='manual';
    byId('practice-trainer-button').classList.toggle('tool-running',running);
    for(const e of [...slots,mode,bpmInput,beatInput])e.disabled=running||pending;
  }
  function stopTrainer(message=''){
    token++;running=false;pending=false;if(handle!==null)clearInterval(handle);handle=null;
    for(const id of visuals)clearTimeout(id);visuals.clear();
    for(const osc of scheduled)try{osc.stop();}catch{}scheduled.clear();
    countText=message;renderTrainer();
  }
  function resetTrainer(){
    stopTrainer();sequence=slots.map(s=>s.value).filter(x=>chords[x]);
    if(sequence.length<2)sequence=['Am','E'];
    index=0;transitions=0;beat=0;countText='';bpmInput.value=String(getBpm());
    try{localStorage.setItem(storeKey,JSON.stringify({sequence:slots.map(s=>s.value),mode:mode.value,bpm:getBpm(),beats:Number(beatInput.value)}));}catch{}
    renderTrainer();
  }
  function clickAt(at,accent){
    const osc=ctx.createOscillator(),g=ctx.createGain();
    osc.type='triangle';osc.frequency.setValueAtTime(accent?1100:700,at);
    g.gain.setValueAtTime(.15,at);g.gain.exponentialRampToValueAtTime(.001,at+.05);
    osc.connect(g);g.connect(ctx.destination);scheduled.add(osc);
    osc.onended=()=>{scheduled.delete(osc);osc.disconnect();g.disconnect();};osc.start(at);osc.stop(at+.055);
  }
  function schedule(){
    if(!running||!ctx)return;
    if(ctx.state!=='running'){stopTrainer('Звук остановлен');return;}
    const now=ctx.currentTime;
    if(nextAt<now-.15){stopTrainer('Отсчёт прерван. Запустите заново.');return;}
    while(nextAt<now+.10){
      const pos=trainerPosition(tick,Number(beatInput.value),4,sequence.length);
      const at=Math.max(now+.003,nextAt),idToken=token;
      clickAt(at,pos.countIn?pos.remaining===4:pos.beat===1);
      const id=setTimeout(()=>{
        visuals.delete(id);if(!running||token!==idToken)return;
        index=pos.index;beat=pos.beat;transitions=pos.transitions;
        countText=pos.countIn?'Приготовьтесь: '+pos.remaining:'';
        renderTrainer();
      },Math.max(0,(at-now)*1000));visuals.add(id);
      tick++;nextAt+=60/getBpm();
    }
  }
  async function startTrainer(){
    if(running||pending){stopTrainer();return;}
    document.dispatchEvent(new CustomEvent('guitar:audio-exclusive',{detail:'trainer'}));
    pending=true;const id=++token;renderTrainer();
    try{
      ctx=ensureAudio();if(!ctx)throw Error('Audio');
      if(ctx.state!=='running')await ctx.resume();
      if(id!==token)return;if(ctx.state!=='running')throw Error('Audio paused');
      pending=false;running=true;tick=0;index=0;transitions=0;countText='Приготовьтесь';nextAt=ctx.currentTime+.08;
      renderTrainer();schedule();if(running)handle=setInterval(schedule,25);
    }catch{if(id===token)stopTrainer('Не удалось включить звук.');}
  }
  [...slots,mode,bpmInput,beatInput].forEach(e=>e.addEventListener('change',resetTrainer));
  start.addEventListener('click',startTrainer);
  next.addEventListener('click',()=>{index=(index+1)%sequence.length;transitions++;renderTrainer();});
  byId('trainer-reset').addEventListener('click',resetTrainer);
  document.addEventListener('guitar:audio-exclusive',e=>{
    if(e.detail!=='tuner'&&(stream||requesting))stopTuner();
    if(e.detail!=='trainer'&&(running||pending))stopTrainer();
  });
  document.addEventListener('guitar:practice-panel',e=>{
    if(e.detail!=='tuner'&&(stream||requesting))stopTuner();
    if(e.detail!=='trainer'&&(running||pending))stopTrainer();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(stream||requesting)stopTuner();if(running||pending)stopTrainer();}});
  resetTrainer();
}
if(typeof document!=='undefined')initExtraPractice();
