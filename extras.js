/* إضافات: محوّل الوحدات + قراءة الخط اليدوي */
(function(){
const q=s=>document.querySelector(s);
// ===== محوّل الوحدات (معامل كل وحدة بالنسبة للوحدة الأساسية) =====
const U={'الطول':{'ملم':.001,'سم':.01,'م':1,'كم':1000,'إنش':.0254,'قدم':.3048,'ميل':1609.344},
'الكتلة':{'ملغ':1e-6,'غ':.001,'كغ':1,'طن':1000,'رطل':.45359237},
'الزمن':{'ثانية':1,'دقيقة':60,'ساعة':3600,'يوم':86400},
'المساحة':{'سم²':1e-4,'م²':1,'دونم':1000,'هكتار':1e4,'كم²':1e6},
'الحجم':{'مل':.001,'لتر':1,'م³':1000},
'السرعة':{'م/ث':1,'كم/س':1/3.6,'ميل/س':.44704},
'الحرارة':{'°C':0,'°F':0,'K':0}};
const calc=q('#sci-calc');
if(calc){
  const box=document.createElement('div');
  box.innerHTML='<style>#cv{margin-top:10px;border-top:1px solid var(--border);padding-top:8px;display:grid;grid-template-columns:1fr auto 1fr;gap:6px;font-size:13px}#cv>*{min-width:0;font:inherit;padding:7px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:var(--text)}#cv .w{grid-column:1/-1}#cv output{font-weight:700;text-align:center;direction:ltr}</style><div id="cv"><select class="w" aria-label="نوع التحويل"></select><input class="w" type="number" value="1" aria-label="القيمة"><select aria-label="من"></select><button type="button" aria-label="تبديل">⇄</button><select aria-label="إلى"></select><output class="w"></output></div>';
  calc.appendChild(box);
  const cv=box.querySelector('#cv'),[cat,val,from,sw,to,out]=cv.children;
  const fill=(s,a)=>s.innerHTML=a.map(x=>`<option>${x}</option>`).join('');
  function run(){
    const v=parseFloat(val.value),a=from.value,b=to.value;if(!isFinite(v)){out.value='—';return;}
    let r;
    if(cat.value==='الحرارة'){const c=a==='°F'?(v-32)/1.8:a==='K'?v-273.15:v;r=b==='°F'?c*1.8+32:b==='K'?c+273.15:c;}
    else r=v*U[cat.value][a]/U[cat.value][b];
    out.value=`${+r.toPrecision(10)} ${b}`;
  }
  const units=()=>{const a=Object.keys(U[cat.value]);fill(from,a);fill(to,a);to.selectedIndex=1;run();};
  fill(cat,Object.keys(U));cat.onchange=units;val.oninput=from.onchange=to.onchange=run;
  sw.onclick=()=>{[from.value,to.value]=[to.value,from.value];run();};units();
}
// ===== قراءة الخط اليدوي =====
const box=pts=>{const x=pts.map(p=>p.x),y=pts.map(p=>p.y);return{x:Math.min(...x),y:Math.min(...y),x2:Math.max(...x),y2:Math.max(...y)};};
function lines(strokes){
  const it=strokes.map(s=>({s,...box(s.points)}));
  const hs=it.map(i=>i.y2-i.y).sort((a,b)=>a-b),med=Math.max(20,hs[hs.length>>1]),out=[];
  it.sort((a,b)=>(b.y2-b.y)-(a.y2-a.y)).forEach(i=>{
    const c=(i.y+i.y2)/2,small=i.y2-i.y<med*.4;
    const L=out.find(l=>c>l.y-med*(small?.8:.2)&&c<l.y2+med*(small?.8:.2));
    if(L){L.items.push(i);L.x=Math.min(L.x,i.x);L.x2=Math.max(L.x2,i.x2);L.y=Math.min(L.y,i.y);L.y2=Math.max(L.y2,i.y2);}
    else out.push({items:[i],x:i.x,y:i.y,x2:i.x2,y2:i.y2});
  });
  return out.sort((a,b)=>a.y-b.y);
}
async function readLine(l,strokes,lang){
  let t=0;
  const ink=strokes.filter(s=>l.items.some(i=>i.s===s)).map(s=>[s.points.map(p=>Math.round(p.x-l.x)),s.points.map(p=>Math.round(p.y-l.y)),s.points.map(()=>t+=10)]);
  const res=await fetch(`https://inputtools.google.com/request?itc=${lang}-t-i0-handwrit&app=classboard`,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(12000),
    body:JSON.stringify({options:'enable_pre_space',requests:[{writing_guide:{writing_area_width:Math.round(l.x2-l.x)+20,writing_area_height:Math.round(l.y2-l.y)+20},ink,language:lang}]})});
  const d=await res.json();if(d[0]!=='SUCCESS')throw new Error(d[0]);
  return d[1][0][1][0];
}
let busy=false;
async function ocr(lang){
  const{state,currentPage,uid,toast,Dialog,setMultiSel,pushHistory,renderLayers,scheduleRender}=window.CBX;
  if(busy||state.viewOnly)return;
  q('#more-tools-close')?.click();
  const page=currentPage(),sel=state.multiSel||(state.selectedEl?[state.selectedEl]:[]);
  const strokes=page.elements.filter(e=>sel.includes(e)&&e.kind==='stroke'&&e.tool==='pen');
  if(!strokes.length){toast('حدد الكتابة أولًا بأداة الاختيار، ثم اضغط «قراءة الخط»');return;}
  if(!localStorage.getItem('classboard.ocr.ok')){
    if(!await Dialog.confirm('قراءة الخط','ستُرسل خطوط الكتابة المحددة إلى خدمة Google للتعرف على النص. هل توافق؟'))return;
    localStorage.setItem('classboard.ocr.ok','1');
  }
  busy=true;toast('جارٍ قراءة الخط…');
  try{
    const ls=lines(strokes),texts=await Promise.all(ls.map(l=>readLine(l,strokes,lang)));
    if(currentPage()!==page)return;
    page.elements=page.elements.filter(e=>!strokes.includes(e));
    ls.forEach((l,i)=>page.elements.push({kind:'text',id:uid(),x:/[\u0600-\u06FF]/.test(texts[i])?l.x2:l.x,y:l.y,content:texts[i],fontSize:Math.round(Math.max(18,Math.min(72,(l.y2-l.y)*.7))),color:strokes[0].color,bold:false,italic:false,underline:false,align:'auto'}));
    state.selectedEl=null;setMultiSel(null);pushHistory();renderLayers();scheduleRender();
    toast('تمت القراءة. للتراجع Ctrl+Z');
  }catch(e){console.warn(e);toast('تعذّرت قراءة الخط، تحقق من الإنترنت');}
  finally{busy=false;}
}
q('#tool-ocr-ar')?.addEventListener('click',()=>ocr('ar'));
q('#tool-ocr-en')?.addEventListener('click',()=>ocr('en'));
})();
