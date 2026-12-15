// Common contextual glossary. Text nodes only; never change SVG, code, links or controls.
const entries=[
["равномерн\\p{L}* темперац\\p{L}*","Равномерная темперация","Способ распределить октаву на 12 равных по отношению частот шагов. На гитаре соседний лад повышает звук на один такой шаг."],
["ладов\\p{L}* порож\\p{L}*","Ладовый порожек","Металлическая поперечная планка грифа. Прижатая струна опирается на неё, а звучит участок до подставки."],
["основн\\p{L}* форм\\p{L}* колебани\\p{L}*","Основная форма колебания","Простейшая форма с неподвижными концами, без внутренних узлов. Середина движется сильнее всего; частота самая низкая."],
["основн\\p{L}* частот\\p{L}*","Основная частота","Самая низкая частота гармонического ряда струны. Обычно определяет высоту воспринимаемого звука."],
["стояч\\p{L}* волн\\p{L}*","Стоячая волна","Колебание, у которого места неподвижных точек и максимального размаха не перемещаются вдоль струны. Сама струна движется."],
["длин\\p{L}* волн\\p{L}*","Длина волны","Расстояние вдоль периодической волны от одной вершины до следующей такой же вершины. Для основной формы идеальной струны вдвое больше звучащей длины."],
["амплитуд\\p{L}*","Амплитуда","Наибольшее отклонение колеблющейся точки от положения покоя."],
["частот\\p{L}*","Частота","Число полных повторений колебания за секунду. Например, 110 Гц — 110 циклов за секунду."],
["герц\\p{L}*|Гц","Герц","Единица частоты: одно полное колебание за секунду."],
["период\\p{L}*","Период","Время одного полного повторения колебания."],
["колебани\\p{L}*","Колебание","Повторяющееся движение около положения покоя."],
["волн(?:а|ы|е|у|ой|ами|ах|ам)","Волна","Распространяющееся изменение: участки струны движутся поперёк, а возмущение передаётся вдоль неё."],
["гармоник\\p{L}*","Гармоника","Частотная составляющая сложного колебания с частотой, кратной основной. Не отдельный музыкальный голос."],
["уз(?:ел|ла|лы|лах|лов|лом|лу)","Узел","Точка отдельной стоячей волны, которая остаётся неподвижной."],
["спектр\\p{L}*","Спектр","Представление внутреннего состава звука: какие частотные составляющие есть и каковы их уровни."],
["затухани\\p{L}*","Затухание","Постепенное ослабление колебаний и звучания после щипка."],
["тембр\\p{L}*","Тембр","Характер звука — например, мягкий или резкий — при той же высоте и примерно той же громкости."],
["громкост\\p{L}*","Громкость","Воспринимаемая сила звучания. Не равна непосредственно физической амплитуде."],
["длительност\\p{L}*","Длительность","Промежуток между началом и окончанием звучания."],
["гриф\\p{L}*","Гриф","Длинная часть гитары со струнами и металлическими ладовыми порожками."],
["дек(?:а|и|е|у|ой)","Дека","Верхняя деревянная поверхность корпуса, передающая колебания воздуху."],
["подставк\\p{L}*","Подставка","Деталь на деке, на которой расположен нижний порожек."],
["открыт\\p{L}* струн\\p{L}*","Открытая струна","Струна, которую извлекают без прижатия пальцем к грифу."],
["высот\\p{L}*","Высота","Свойство звука, по которому он воспринимается как низкий или высокий. Не громкость."],
["октав\\p{L}*","Октава","Отношение двух родственных высот, при котором основная частота верхнего звука вдвое больше нижнего. На гитаре — 12 шагов между ладами."],
["полутон\\p{L}*","Полутон","Один шаг между соседними ладами современной гитары."],
["цел\\p{L}* тон\\p{L}*","Целый тон","Два полутона, то есть два перехода между соседними ладами."],
["диез\\p{L}*","Диез (♯)","Повышает названную ноту на полутон."],
["бемол\\p{L}*","Бемоль (♭)","Понижает названную ноту на полутон."],
["регистр\\p{L}*","Регистр","Область высот: более низкие или более высокие звуки."],
["терци\\p{L}*","Терция","Интервал, охватывающий три основных названия нот, например ля–си–до. Малая — 3 полутона, большая — 4."],
["квинт\\p{L}*","Квинта","Интервал с охватом пяти основных названий. Чистая квинта — семь полутонов."],
["интервал\\p{L}*","Интервал","Отношение высот двух звуков, звучащих по очереди или одновременно."],
["пульсаци\\p{L}*|пульс\\p{L}*","Пульс","Равномерный отсчёт, с которым можно согласовывать музыкальные действия."],
["дол(?:я|и|ю|ей|ям|ями|ях)","Доля","Одна единица музыкального отсчёта."],
["метроном\\p{L}*","Метроном","Устройство, подающее равномерные сигналы для отсчёта времени."],
["BPM","BPM","Число долей в минуту. 60 BPM — один сигнал в секунду."],
["темп\\p{L}*","Темп","Скорость музыкального пульса."],
["ритм\\p{L}*","Ритм","Организация начал, длительностей звуков и промежутков тишины во времени."],
["атак\\p{L}*","Атака","Момент возникновения звука, например новый щипок."],
["акцент\\p{L}*","Акцент","Выделение определённого момента звучания или отсчёта."],
["метр(?:а|у|ом|е)?","Метр","Организация более и менее опорных долей в повторяющиеся группы."],
["такт\\p{L}*","Такт","Одна группа долей между повторяющимися начальными опорами."],
["мелоди\\p{L}*","Мелодия","Связная музыкальная линия звуков, разворачивающаяся во времени."],
["многоголоси\\p{L}*","Многоголосие","Совместное звучание нескольких музыкальных голосов, то есть различимых звуковых линий."],
["голос\\p{L}*","Голос","В обычном смысле — пение человека; в музыкальной теории также отдельная линия звуков, в том числе инструментальная."],
["трезвучи\\p{L}*","Трезвучие","Аккорд из трёх разных названий нот, которые можно расположить по терциям."],
["аккорд\\p{L}*","Аккорд","Несколько высот, организованных как одно музыкальное сочетание."],
["аппликатур\\p{L}*","Аппликатура","Расположение и выбор пальцев для нужного звучания."],
["мажор\\p{L}*","Мажор","В мажорном трезвучии от основного тона до среднего четыре полутона, от среднего до верхнего три."],
["минор\\p{L}*","Минор","В минорном трезвучии от основного тона до среднего три полутона, от среднего до верхнего четыре."],
["перебор\\p{L}*","Перебор","Последовательное извлечение отдельных струн при сохранении выбранной постановки."],
["бо(?:й|я|ю|ем|е)","Бой","Ритмическое чередование проведений правой руки по струнам."],
["тональност\\p{L}*","Тональность","Организация высот и созвучий вокруг воспринимаемого устойчивого центра."],
["тоник\\p{L}*","Тоника","Звук или аккорд, выполняющий роль устойчивого центра тональности."],
["доминант\\p{L}*","Доминанта","В тональной гармонии функция, обычно создающая ожидание возвращения к тонике."]
];
const re=new RegExp("(?<![\\p{L}\\p{N}-])(?:"+entries.map(x=>"("+x[0]+")").join("|")+")(?![\\p{L}\\p{N}-])","giu");
let popup,active,closeTimer;
function closePopup(){if(active)active.setAttribute("aria-expanded","false");active=null;if(popup)popup.hidden=true;clearTimeout(closeTimer);}
function showPopup(button,entry){
 clearTimeout(closeTimer);if(active&&active!==button)active.setAttribute("aria-expanded","false");active=button;
 if(!popup){popup=document.createElement("div");popup.className="term-popup";popup.id="term-popup";popup.setAttribute("role","dialog");popup.setAttribute("aria-label","Объяснение термина");document.body.append(popup);popup.addEventListener("pointerenter",()=>clearTimeout(closeTimer));popup.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")closeTimer=setTimeout(closePopup,180);});}
 popup.replaceChildren();const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Закрыть определение");close.onclick=closePopup;
 const heading=document.createElement("strong");heading.textContent=entry[1];const body=document.createElement("div");body.textContent=entry[2];popup.append(close,heading,body);popup.hidden=false;button.setAttribute("aria-expanded","true");
 const r=button.getBoundingClientRect(),p=popup.getBoundingClientRect();popup.style.left=Math.max(12,Math.min(r.left,innerWidth-p.width-12))+"px";popup.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-p.height-8))+"px";
}
if(typeof document!=="undefined"){
 document.addEventListener("pointerdown",e=>{if(active&&!active.contains(e.target)&&!popup?.contains(e.target))closePopup();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closePopup();});
 window.addEventListener("scroll",closePopup,{passive:true});window.addEventListener("resize",closePopup);
}
export function enhanceReading(root){
 closePopup();
 for(const p of root.querySelectorAll("p")){if(/^(?:Источники?|Справочный источник|Справочник)(?:[ :]|$)/u.test(p.textContent.trim())){const d=document.createElement("details");d.className="source-fold";const s=document.createElement("summary");s.textContent="Источники и научное обоснование";p.before(d);d.append(s,p);}}
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(n){return n.parentElement?.closest("svg,code,pre,a,button,details,.math-inline,.math-display,.chapter-kicker,.chapter-revision,.model-mount")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}});
 const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
 for(const n of nodes){const str=n.nodeValue;re.lastIndex=0;const matches=[...str.matchAll(re)];if(!matches.length)continue;let cursor=0;const f=document.createDocumentFragment();for(const m of matches){const i=m.slice(1).findIndex(x=>x!==undefined);if(i<0)continue;f.append(document.createTextNode(str.slice(cursor,m.index)));const b=document.createElement("button");b.type="button";b.className="term-help";b.textContent=m[0];b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls","term-popup");b.addEventListener("click",()=>active===b?closePopup():showPopup(b,entries[i]));b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")showPopup(b,entries[i]);});b.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")closeTimer=setTimeout(closePopup,180);});f.append(b);cursor=m.index+m[0].length;}f.append(document.createTextNode(str.slice(cursor)));n.replaceWith(f);}
}
