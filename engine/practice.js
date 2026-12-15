export function elapsedMs(session, now=Date.now()){
  return Math.max(0, session.activeMs + (session.runningSince === null ? 0 : Math.max(0, now-session.runningSince)));
}

export function formatDuration(ms){
  const total=Math.max(0,Math.floor(ms/1000));
  const h=Math.floor(total/3600), m=Math.floor(total/60)%60, s=total%60;
  return (h?String(h).padStart(2,"0")+":":"")+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}

export function makeReport(session, now=Date.now()){
  if(session.startedAt===null)return "";
  const end=session.finishedAt??now;
  const active=elapsedMs(session,end);
  const total=Math.max(0,end-session.startedAt);
  const fmt=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
  return ["Занятие гитарой: "+fmt.format(new Date(session.startedAt))+" — "+fmt.format(new Date(end)),
    "Активная практика: "+formatDuration(active),
    "Перерывы: "+formatDuration(Math.max(0,total-active)),
    "Всего: "+formatDuration(total),
    session.finishedAt===null?"Статус: занятие не завершено":"Статус: завершено"].join("\n");
}

export function advanceSession(session, action, now=Date.now()){
  const next={...session};
  if(action==="start"){
    if(next.startedAt===null||next.finishedAt!==null)return {startedAt:now,runningSince:now,activeMs:0,finishedAt:null};
    if(next.runningSince===null)next.runningSince=now;
  }else if(action==="pause"||action==="finish"){
    if(next.startedAt===null||next.finishedAt!==null)return next;
    next.activeMs=elapsedMs(next,now);
    next.runningSince=null;
    if(action==="finish")next.finishedAt=now;
  }
  return next;
}

export function bounded(value,min,max,fallback){
  const n=Number(value);return Number.isFinite(n)&&String(value).trim()!==""?Math.min(max,Math.max(min,Math.round(n))):fallback;
}


import { ensureAudio } from './audio.js';

const byId = id => document.getElementById(id);
const KEY = 'guitar_practice_session_v1';
const SETTINGS_KEY = 'guitar_practice_metronome_v1';
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Local storage unavailable */ }
}
const empty = () => ({startedAt:null,runningSince:null,activeMs:0,finishedAt:null});

export function initPractice(){
  const panel = byId('practice-panel');
  if(!panel) return;
  const metroButton=byId('practice-metro-button'), timerButton=byId('practice-timer-button');
  const metroPanel=byId('practice-metro'), timerPanel=byId('practice-timer');
  const extraButton=byId('practice-extra-button'), trainerButton=byId('practice-trainer-button');
  const sections={metro:metroPanel,timer:timerPanel,tuner:byId('practice-tuner'),trainer:byId('practice-trainer')};
  let selected=null;
  function open(which, toggle=true){
    selected=toggle&&selected===which?null:which;
    panel.hidden=!selected;
    for(const [name,section] of Object.entries(sections))if(section)section.hidden=selected!==name;
    metroButton.setAttribute('aria-expanded',String(selected==='metro'));
    timerButton.setAttribute('aria-expanded',String(selected==='timer'));
    if(extraButton)extraButton.setAttribute('aria-expanded',String(selected==='tuner'));
    if(trainerButton)trainerButton.setAttribute('aria-expanded',String(selected==='trainer'));
    byId('practice-panel-title').textContent=({metro:'Метроном',timer:'Таймер занятия',tuner:'Тюнер',trainer:'Аккорды'})[selected]||'Практика';
    document.querySelectorAll('[data-practice-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.practiceTab===selected)));
    if(selected==='timer')renderClock(true);
    document.dispatchEvent(new CustomEvent('guitar:practice-panel',{detail:selected}));
  }
  metroButton.addEventListener('click',()=>open('metro'));
  timerButton.addEventListener('click',()=>open('timer'));
  if(extraButton)extraButton.addEventListener('click',()=>open('tuner'));
  if(trainerButton)trainerButton.addEventListener('click',()=>open('trainer'));
  document.querySelectorAll('[data-practice-tab]').forEach(button=>button.addEventListener('click',()=>open(button.dataset.practiceTab,false)));
  byId('practice-close').addEventListener('click',()=>{if(selected)open(selected);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selected)open(selected);});

  // Session timer: timestamp arithmetic, not a count of browser callbacks.
  let session=read(KEY,empty());
  if(!session||!Number.isFinite(session.activeMs)||
     ![session.startedAt,session.runningSince,session.finishedAt].every(x=>x===null||Number.isFinite(x)))session=empty();
  const timeOutput=byId('practice-time'), timerStart=byId('practice-timer-start');
  const timerFinish=byId('practice-timer-finish'), report=byId('practice-report');
  const reportCopy=byId('practice-report-copy'), copyStatus=byId('practice-copy-status');
  function renderClock(updateReport=false){
    const running=session.runningSince!==null, finished=session.finishedAt!==null;
    const display=formatDuration(elapsedMs(session));
    timeOutput.textContent=display;
    byId('practice-timer-label').textContent=display;
    timerButton.classList.toggle('tool-running',running);
    timerButton.setAttribute('aria-label','Таймер занятия, '+display+(running?', идёт':''));
    timerStart.textContent=running?'Пауза':finished?'Новое занятие':session.startedAt===null?'Начать занятие':'Продолжить';
    timerFinish.disabled=session.startedAt===null||finished;
    reportCopy.disabled=session.startedAt===null;
    byId('practice-timer-state').textContent=running?'Идёт занятие':finished?'Занятие завершено':session.startedAt===null?'Готов к началу':'На паузе';
    if(updateReport)report.value=makeReport(session);
  }
  function changeClock(action){
    session=advanceSession(session,action);
    save(KEY,session);copyStatus.textContent='';renderClock(true);
  }
  timerStart.addEventListener('click',()=>changeClock(session.runningSince!==null?'pause':'start'));
  timerFinish.addEventListener('click',()=>changeClock('finish'));
  reportCopy.addEventListener('click',async()=>{
    report.value=makeReport(session);
    try {
      if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(report.value);
      copyStatus.textContent='Скопировано. Вставьте в журнал ChatGPT.';
    }catch{
      report.focus();report.select();report.setSelectionRange(0,report.value.length);
      copyStatus.textContent='Текст выделен: скопируйте его вручную.';
    }
  });
  setInterval(()=>renderClock(false),250);
  renderClock(true);

  // Independent metronome: Web Audio scheduling; no dependency on the active chapter.
  const saved=read(SETTINGS_KEY,{});
  let bpm=bounded(saved.bpm,30,240,60), beats=bounded(saved.beats,1,6,4),
      subdiv=bounded(saved.subdiv,1,4,1), volume=bounded(saved.volume,0,100,50);
  if(![1,2,3,4,6].includes(beats))beats=4;
  if(![1,2,3,4].includes(subdiv))subdiv=1;
  const bpmInput=byId('practice-bpm'), beatInput=byId('practice-beats'), subInput=byId('practice-subdiv'), volumeInput=byId('practice-volume');
  const metroStart=byId('practice-metro-start'), metroQuick=byId('practice-metro-quick'), dots=byId('practice-beat-dots');
  let ctx=null, bus=null, running=false, pending=false, sequence=0, handle=null, nextAt=0, step=0, taps=[];
  const scheduled=new Set(), timers=new Set();
  function persistMetro(){save(SETTINGS_KEY,{bpm,beats,subdiv,volume});}
  function renderMetro(){
    bpmInput.value=String(bpm);beatInput.value=String(beats);subInput.value=String(subdiv);volumeInput.value=String(volume);
    byId('practice-bpm-label').textContent=String(bpm)+' BPM';
    byId('practice-volume-label').textContent=String(volume)+'%';
    metroStart.textContent=running||pending?'Стоп':'Старт';
    metroQuick.textContent=running||pending?'■':'▶';
    metroQuick.setAttribute('aria-label',running||pending?'Остановить метроном':'Запустить метроном');
    metroButton.classList.toggle('tool-running',running);
    metroQuick.classList.toggle('tool-running',running);
    if(dots.children.length!==beats){
      dots.replaceChildren(...Array.from({length:beats},(_,i)=>{
        const dot=document.createElement('span');dot.className='practice-beat'+(i===0?' first':'');dot.textContent=String(i+1);return dot;
      }));
    }
    if(!running)Array.from(dots.children).forEach(x=>x.classList.remove('current'));
    if(bus&&ctx)bus.gain.setTargetAtTime(volume/100,ctx.currentTime,0.02);
  }
  function clearScheduled(){
    for(const id of timers)clearTimeout(id);timers.clear();
    for(const osc of scheduled){try{osc.stop();}catch{}}
    scheduled.clear();
  }
  function stop(message=''){
    sequence++;running=false;pending=false;
    if(handle!==null)clearInterval(handle);handle=null;
    clearScheduled();renderMetro();byId('practice-metro-state').textContent=message||'Остановлен';
  }
  function scheduleTick(at,isBeat,accent,beat){
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type='triangle';
    osc.frequency.setValueAtTime(accent?1320:isBeat?880:660,at);
    osc.frequency.exponentialRampToValueAtTime(accent?520:340,at+.035);
    gain.gain.setValueAtTime(accent?.42:isBeat?.28:.14,at);
    gain.gain.exponentialRampToValueAtTime(.001,at+.045);
    osc.connect(gain);gain.connect(bus);
    scheduled.add(osc);
    osc.onended=()=>{scheduled.delete(osc);osc.disconnect();gain.disconnect();};
    osc.start(at);osc.stop(at+.05);
    if(isBeat){
      const token=sequence;
      const id=setTimeout(()=>{
        timers.delete(id);
        if(!running||token!==sequence)return;
        Array.from(dots.children).forEach((d,i)=>d.classList.toggle('current',i===beat));
      },Math.max(0,(at-ctx.currentTime)*1000));
      timers.add(id);
    }
  }
  function scheduler(){
    if(!running||!ctx)return;
    if(ctx.state!=='running'){stop('Звук приостановлен. Нажмите «Старт».');return;}
    const now=ctx.currentTime, period=60/bpm/subdiv;
    if(nextAt<now-.08){nextAt=now+.035;step=0;}
    while(nextAt<now+.10){
      const isBeat=step%subdiv===0, beat=Math.floor(step/subdiv);
      scheduleTick(Math.max(nextAt,now+.003),isBeat,isBeat&&beat===0&&beats>1,beat);
      step=(step+1)%(beats*subdiv);nextAt+=period;
    }
  }
  async function start(){
    if(running||pending){stop();return;}
    document.dispatchEvent(new CustomEvent('guitar:audio-exclusive',{detail:'metro'}));
    pending=true;const token=++sequence;renderMetro();
    try{
      ctx=ensureAudio();if(!ctx)throw Error('Web Audio unavailable');
      if(ctx.state!=='running')await ctx.resume();
      if(token!==sequence)return;
      if(ctx.state!=='running')throw Error('Audio suspended');
      if(!bus){bus=ctx.createGain();bus.connect(ctx.destination);}
      bus.gain.setValueAtTime(volume/100,ctx.currentTime);
      pending=false;running=true;step=0;nextAt=ctx.currentTime+.045;
      renderMetro();byId('practice-metro-state').textContent='Работает при чтении';
      scheduler();if(running)handle=setInterval(scheduler,25);
    }catch{if(token===sequence)stop('Не удалось включить звук. Повторите нажатие.');}
  }
  function applyMetro(){
    if(running&&ctx){sequence++;clearScheduled();step=0;nextAt=ctx.currentTime+.045;}
    persistMetro();renderMetro();
  }
  metroStart.addEventListener('click',start);metroQuick.addEventListener('click',start);
  bpmInput.addEventListener('change',()=>{bpm=bounded(bpmInput.value,30,240,bpm);applyMetro();});
  byId('practice-bpm-minus').addEventListener('click',()=>{bpm=Math.max(30,bpm-1);applyMetro();});
  byId('practice-bpm-plus').addEventListener('click',()=>{bpm=Math.min(240,bpm+1);applyMetro();});
  beatInput.addEventListener('change',()=>{beats=Number(beatInput.value);applyMetro();});
  subInput.addEventListener('change',()=>{subdiv=Number(subInput.value);applyMetro();});
  volumeInput.addEventListener('input',()=>{volume=bounded(volumeInput.value,0,100,volume);persistMetro();renderMetro();});
  byId('practice-tap').addEventListener('click',()=>{
    const now=performance.now();if(taps.length&&now-taps[taps.length-1]>2500)taps=[];
    taps.push(now);if(taps.length>5)taps.shift();
    if(taps.length>1){bpm=bounded(60000*(taps.length-1)/(taps[taps.length-1]-taps[0]),30,240,bpm);applyMetro();}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&(running||pending))stop('Остановлен при уходе со страницы.');
    if(!document.hidden)renderClock(true);
  });
  document.addEventListener('guitar:audio-exclusive',e=>{if(e.detail!=='metro'&&(running||pending))stop();});
  renderMetro();
}
if(typeof document!=='undefined')initPractice();
