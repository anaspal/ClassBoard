/* ClassBoard - الجولة التعريفية (ملف مستقل، كل أصنافه تبدأ بـ cbt-) */
(function(){
'use strict';
const KEY='classboard.tour.done', $=s=>document.querySelector(s);
const T='#toolbar [data-tool="', M='#more-tools [data-tool="';
// [الهدف، العنوان، الشرح، داخل قائمة المزيد]
const STEPS=[
 [null,'أهلًا بك في ClassBoard','جولة قصيرة تعرّفك على أدوات السبورة خطوة بخطوة. يمكنك تخطيها في أي وقت.'],
 [T+'auto"]','الوضع التلقائي','الوضع الافتراضي للعمل على السبورة (Ctrl+X).'],
 [[T+'pan"]',T+'select"]'],'التحريك والاختيار','اليد لتحريك السبورة، والاختيار لرسم حلقة حول العناصر وتحديدها (V).'],
 [[T+'pen"]',T+'highlighter"]'],'أدوات الكتابة','القلم للكتابة والرسم (P)، وقلم التحديد لإبراز المهم.'],
 [T+'eraser"]','الممحاة','امسح ما تريد من السبورة (Ctrl+S).'],
 [[T+'text"]',T+'sticky"]'],'النصوص والملاحظات','أضف نصًا مكتوبًا (T) أو ورقة ملاحظة.'],
 [T+'image"]','إدراج صورة','استورد صورة من جهازك إلى السبورة.'],
 ['#more-tools-btn','المزيد من الأدوات','هنا الأشكال والأدوات الهندسية والرياضية والملفات. سنفتحها لك.'],
 [['line','arrow','rect','circle','triangle','cube','cylinder','cone','pyramid','sphere'].map(n=>M+n+'"]'),'الأشكال','أشكال مسطحة ومجسمات ثلاثية الأبعاد.',1],
 [['ruler','protractor','compass'].map(n=>M+n+'"]'),'الأدوات الهندسية','المسطرة والمنقلة والفرجار.',1],
 [['#tool-symbols','#tool-calc','#tool-plot'],'الأدوات الرياضية','لوحة الرموز، والحاسبة العلمية، وراسم الدوال.',1],
 [[M+'laser"]','#tool-magic','#tool-voice'],'أدوات مساعدة','مؤشر الليزر، والقلم الذكي (M)، والإدخال الصوتي.',1],
 [['#tool-live','#tool-ai','#tool-rec','#tool-timer'],'أدوات الحصة','البث المباشر للطلاب، والربط بـ Ai، وتسجيل الدرس، ومؤقت الحصة.',1],
 ['#tool-pdf','استيراد الملفات','ارفع ملفًا (مثل PDF) واشرح فوقه.',1],
 [null,'جرّب: ارسم','اسحب إصبعك أو الفأرة على السبورة وارسم أي خط. هذه صفحة تدريب مؤقتة ولن تمس عملك.',0,{tool:'pen',check:b=>strokes()>b.n}],
 [null,'جرّب: امسح','مرر الممحاة فوق ما رسمته.',0,{tool:'eraser',check:b=>sig()!==b.sig}],
 [null,'جرّب: حرّك السبورة','اسحب السبورة بأداة اليد إلى أي اتجاه.',0,{tool:'pan',check:b=>Math.hypot(C().state.panX-b.x,C().state.panY-b.y)>40}],
 ['.zoom-controls','جرّب: كبّر أو صغّر','اضغط + أو −.',0,{allow:['.zoom-controls'],check:b=>C().state.zoom!==b.zoom}],
 ['#clear-btn','جرّب: احذف كل شيء','اضغط «مسح الصفحة» ثم أكّد. يمسح صفحة التدريب فقط.',0,{tab:'board',seed:1,allow:['#clear-btn','#dialog-backdrop'],check:()=>!C().currentPage().elements.length}],
 [['#undo-btn','#redo-btn'],'التراجع والإعادة','تراجع (Ctrl+Z) أو أعد (Ctrl+Y) آخر خطوة.'],
 ['#save-btn','الحفظ','احفظ سبورتك (Ctrl+Shift+S).'],
 ['#export-btn','التصدير','صدّر عملك لمشاركته أو الاحتفاظ به.'],
 ['#present-btn','وضع العرض','اعرض السبورة على كامل الشاشة أثناء الشرح (F).'],
 [['#pages-handle','#bottom-pages-toggle'],'الصفحات','تنقّل بين صفحات السبورة وأضف صفحات جديدة.'],
 ['#panel-toggle','الإعدادات','من هنا تتحكم بشكل القلم والسبورة. سنفتحها ونتعرف عليها.'],
 ['#swatches','جرّب: اختر لونك','اختر أي لون يعجبك للقلم والنص، أو حدد لونًا خاصًا من خانة «مخصص».',0,{tab:'style',allow:['#swatches','#color-custom'],check:b=>C().state.color!==b.color}],
 [['#width-range','#font-range'],'السماكة وحجم النص','حرّك الأول لتغيير سماكة القلم، والثاني لتكبير النص أو تصغيره.',0,{tab:'style',allow:['#width-range','#font-range']}],
 [['#pressure-toggle','#smooth-toggle'],'حساسية الضغط والتنعيم','الحساسية تغيّر سماكة الخط حسب ضغط القلم، والتنعيم يجعل خطك أكثر انسيابية.',0,{tab:'style'}],
 ['#bg-grid','جرّب: غيّر شكل السبورة','اختر خلفية أخرى، مثل الشبكية للرياضيات والرسم البياني أو المسطّرة للكتابة.',0,{tab:'board',allow:['#bg-grid'],check:b=>C().currentPage().background!==b.bg}],
 ['#theme-grid','مظهر السبورة','اختر المظهر المريح لعينيك، فاتحًا أو داكنًا.',0,{tab:'board',allow:['#theme-grid']}],
 ['#split-layout-btn','تقسيم الصفحة','قسّم الصفحة إلى قسم للحل وقسم للمسودة.',0,{tab:'board'}],
 ['#templates-grid','القوالب العلمية','قوالب جاهزة تضيفها إلى السبورة بضغطة.',0,{tab:'templates'}],
 ['#layers-list','الطبقات','قائمة بكل العناصر الموجودة على الصفحة.',0,{tab:'layers'}],
 [null,'أنت جاهز','أكملت الجولة التعريفية. يمكنك إعادتها متى شئت من الإعدادات. حصة موفقة!']
];
let root,hole,card,i=0,timer,poll,base,done=false,saved=null;
const C=()=>window.CBX;
const strokes=()=>C().currentPage().elements.filter(e=>e.kind==='stroke').length;
const sig=()=>C().currentPage().elements.map(e=>e.id+':'+(e.points?e.points.length:0)).join();
// صفحة تدريب مؤقتة حتى لا تتأثر صفحات المستخدم
function practice(){
  if(saved)return;const c=C(),st=c.state;
  saved={page:c.currentPage(),x:st.panX,y:st.panY,zoom:st.zoom};
  st.pages.push({id:'cbt-practice',background:saved.page.background,elements:[],layout:'normal'});
  st.currentPage=st.pages.length-1;st.selectedEl=null;c.setMultiSel(null);c.scheduleRender();
}
function cleanup(){
  const c=C(),st=c.state,had=st.pages.some(p=>p.id==='cbt-practice');
  if(had){
    const back=saved?st.pages.indexOf(saved.page):0;
    st.pages=st.pages.filter(p=>p.id!=='cbt-practice');st.currentPage=Math.max(0,back);
    if(saved){st.panX=saved.x;st.panY=saved.y;st.zoom=saved.zoom;}
    st.selectedEl=null;c.pushHistory();c.renderLayers();c.scheduleRender();
  }
  saved=null;
}
function panel(tab){
  const p=$('#panel'),open=!p.classList.contains('hidden');
  if(tab){if(!open)$('#panel-toggle').click();$(`.panel-tab[data-tab="${tab}"]`)?.click();}
  else if(open)$('#panel-close').click();
}

const css=`.cbt-root{position:fixed;inset:0;z-index:100000;direction:rtl}
.cbt-hole{position:fixed;border-radius:12px;box-shadow:0 0 0 2px var(--brand),0 0 0 200vmax rgba(0,0,0,.55);pointer-events:none}
.cbt-card{pointer-events:auto;position:fixed;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.cbt-card h2{margin:0 0 8px;font-size:17px}.cbt-card p{margin:0 0 12px;font-size:14px;line-height:1.7;color:var(--text-muted)}
.cbt-bar{height:5px;border-radius:5px;background:var(--surface-3);overflow:hidden;margin-bottom:6px}.cbt-bar i{display:block;height:100%;background:var(--brand)}
.cbt-count{font-size:12px;color:var(--text-muted);margin-bottom:12px}
.cbt-actions{display:flex;gap:8px;align-items:center}
.cbt-actions button{border:1px solid var(--border);background:var(--surface);color:var(--text);border-radius:10px;padding:8px 14px;min-height:40px;font-size:14px}
.cbt-actions .cbt-next{background:var(--brand);border-color:var(--brand);color:#fff}.cbt-actions .cbt-skip{margin-inline-end:auto;border-color:transparent;color:var(--text-muted)}`;

const moreOpen=()=>$('#more-tools')?.classList.contains('open');
function setMore(open){
  if(open&&!moreOpen()){$('#more-tools').hidden=false;$('#more-tools-btn').click();}
  else if(!open&&moreOpen())$('#more-tools-close').click();
}
const targets=s=>[].concat(s[0]||[]).map($).filter(e=>e&&e.getClientRects().length);

function place(){
  if(!root)return;
  const els=targets(STEPS[i]), W=innerWidth, H=innerHeight, g=14, c=card.getBoundingClientRect(), cw=c.width, ch=c.height;
  const clamp=(v,max)=>Math.max(12,Math.min(v,max-12));
  const d=STEPS[i][4];
  if(d&&!els.length){ // مهمة على السبورة: بلا تعتيم والبطاقة في الأعلى
    hole.style.display='none';card.style.left=(W-cw)/2+'px';card.style.top='70px';return;
  }
  hole.style.display='';
  if($('#dialog-backdrop')?.classList.contains('open')){ // نبعد البطاقة عن نافذة التأكيد
    hole.style.display='none';card.style.left='12px';card.style.top='12px';return;
  }
  if(!els.length){
    Object.assign(hole.style,{left:'50%',top:'50%',width:'0px',height:'0px'});
    card.style.left=(W-cw)/2+'px';card.style.top=(H-ch)/2+'px';return;
  }
  const r=els.map(e=>e.getBoundingClientRect());
  let x=Math.min(...r.map(a=>a.left))-4, y=Math.min(...r.map(a=>a.top))-4,
        x2=Math.max(...r.map(a=>a.right))+4, y2=Math.max(...r.map(a=>a.bottom))+4;
  if(STEPS[i][3]){const m=$('#more-tools').getBoundingClientRect();x=Math.max(x,m.left);y=Math.max(y,m.top);x2=Math.min(x2,m.right);y2=Math.min(y2,m.bottom,H);}
  x=Math.max(x,0);y=Math.max(y,0);x2=Math.min(x2,W);y2=Math.min(y2,H);
  Object.assign(hole.style,{left:x+'px',top:y+'px',width:x2-x+'px',height:y2-y+'px'});
  let left,top;
  if(x-g-cw>=12){left=x-g-cw;top=clamp(y,H-ch);}
  else if(x2+g+cw<=W-12){left=x2+g;top=clamp(y,H-ch);}
  else{left=clamp((x+x2-cw)/2,W-cw);top=y2+g+ch<=H-12?y2+g:y-g-ch>=12?y-g-ch:(y+y2>H?12:H-ch-12);}
  card.style.left=left+'px';card.style.top=top+'px';
}

function show(n){
  i=Math.max(0,Math.min(n,STEPS.length-1));
  const s=STEPS[i], first=i===0, last=i===STEPS.length-1, total=STEPS.length-2;
  const d=s[4];done=false;clearInterval(poll);
  setMore(!!s[3]);
  if(d||saved)practice();
  panel(d&&d.tab);
  if(d){
    if(d.tool)$(`#toolbar [data-tool="${d.tool}"]`).click();
    if(d.seed&&!C().currentPage().elements.length){C().currentPage().elements.push({kind:'text',id:C().uid(),x:960,y:480,content:'احذفني',fontSize:64,color:'#e11d48',align:'auto'});C().scheduleRender();}
    const st=C().state;base={n:strokes(),sig:sig(),x:st.panX,y:st.panY,zoom:st.zoom,color:st.color,bg:C().currentPage().background};
  }
  card.innerHTML=`<h2 id="cbt-title">${s[1]}</h2><p>${s[2]}</p>`+
    (first||last?'':`<div class="cbt-bar"><i style="width:${i/total*100}%"></i></div><div class="cbt-count">الخطوة ${i} من ${total}</div>`)+
    `<div class="cbt-actions">${last?'':'<button type="button" class="cbt-skip">تخطي</button>'}${first?'':'<button type="button" class="cbt-prev">السابق</button>'}<button type="button" class="cbt-next">${first?'ابدأ الجولة':last?'إنهاء':d&&d.check?'تخطي المهمة':'التالي'}</button></div>`;
  card.querySelector('.cbt-next').onclick=()=>last?end():show(i+1);
  card.querySelector('.cbt-prev')?.addEventListener('click',()=>show(i-1));
  card.querySelector('.cbt-skip')?.addEventListener('click',end);
  targets(s).reverse().forEach(e=>e.scrollIntoView({block:'nearest',inline:'nearest'}));
  if(d)poll=setInterval(()=>{
    place();
    if(!done&&d.check&&d.check(base)){done=true;card.querySelector('p').textContent=' أحسنت! اضغط «التالي».';card.querySelector('.cbt-next').textContent='التالي';}
  },300);
  place();clearTimeout(timer);timer=setTimeout(place,380); // بعد حركة فتح القائمة
  card.querySelector('.cbt-next').focus({preventScroll:true});
}

// تعطيل اختصارات السبورة واللصق والإفلات أثناء الجولة
function block(e){
  if(!root)return;
  if(e.type==='keydown'){
    if(e.key==='Tab'||((e.key==='Enter'||e.key===' ')&&root.contains(e.target))){e.stopImmediatePropagation();return;}
    if(e.key==='Escape')end();
    else if(e.key==='ArrowLeft')show(i+1);
    else if(e.key==='ArrowRight')show(i-1);
  }
  e.preventDefault();e.stopImmediatePropagation();
}
function guard(e){
  if(!root||!e.isTrusted||card.contains(e.target))return;
  const d=STEPS[i][4];
  const allow=d?(d.allow||(d.tool?['#canvas-wrap']:[])):[];
  if(allow.some(q=>e.target.closest?.(q)))return;
  e.preventDefault();e.stopImmediatePropagation();
}
const GE=['pointerdown','click','dblclick','contextmenu','wheel'];
const EV=['keydown','paste','dragenter','dragover','drop'];

function start(){
  if(root)return;
  $('#panel-close')&&!$('#panel').classList.contains('hidden')&&$('#panel-close').click();
  root=document.createElement('div');root.className='cbt-root';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','cbt-title');
  root.style.pointerEvents='none';
  root.innerHTML='<div class="cbt-hole"></div><div class="cbt-card"></div>';
  [hole,card]=root.children;
  // نقرات البطاقة لا تصل لباقي الصفحة (حتى لا تُغلق القوائم)
  ['click','pointerdown','wheel'].forEach(t=>root.addEventListener(t,e=>e.stopPropagation()));
  GE.forEach(t=>window.addEventListener(t,guard,{capture:true,passive:false}));
  cleanup();
  document.body.appendChild(root);
  EV.forEach(t=>window.addEventListener(t,block,true));
  addEventListener('resize',place);
  show(0);
}
function end(){
  if(!root)return;
  clearTimeout(timer);clearInterval(poll);setMore(false);panel(null);cleanup();
  GE.forEach(t=>window.removeEventListener(t,guard,{capture:true}));
  $('#toolbar [data-tool="auto"]')?.click();
  EV.forEach(t=>window.removeEventListener(t,block,true));
  removeEventListener('resize',place);
  root.remove();root=null;
  try{localStorage.setItem(KEY,'1');}catch(_){}
}

function boot(){
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  // زر الإعادة أسفل لوحة الإعدادات بنفس أصناف الأزرار الحالية
  const foot=$('#panel .panel-exit');
  if(foot){
    const btn=document.createElement('button');btn.type='button';btn.id='cbt-replay';btn.className='btn btn-ghost';
    btn.style.cssText='width:100%;justify-content:center;margin-top:8px';btn.textContent='إعادة الجولة التعريفية';
    btn.onclick=e=>{e.stopPropagation();start();};foot.appendChild(btn);
  }
  let done=true;try{done=localStorage.getItem(KEY)==='1';}catch(_){}
  const q=new URLSearchParams(location.search);
  if(!done&&!q.has('code')&&!q.has('live'))setTimeout(()=>{if(!document.body.classList.contains('view-only'))start();},900);
}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot):boot();
window.ClassBoardTour={start};
})();
