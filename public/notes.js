const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sessionId=new URLSearchParams(location.search).get('session');
const studentView=new URLSearchParams(location.search).get('view')==='student';
const finalView=new URLSearchParams(location.search).get('view')==='final';
const liveReader=new URLSearchParams(location.search).get('live')==='1'&&!finalView;
let view='flip', pageIndex=0, narrate=true, shorten=false, jokes=true, preview=null, session=null, signature='';
let previousPages=null, unseenPages=0;
let lastCharacterIndex=null, characterChanges=0, dockTimer=null, observer=null;
const reviewKey='lpn-formula-review-'+sessionId;
let formulaReview={};
try{formulaReview=JSON.parse(localStorage.getItem(reviewKey)||'{}')}catch{}
try{view=localStorage.getItem('lpn-reader-view')||'flip'}catch{}
const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('lpn-live'):null;
function readSessions(){try{return JSON.parse(localStorage.getItem('lpn-sessions')||'[]')}catch{return []}}
function load(){
  session=readSessions().find(s=>s.id===sessionId)||null;
  if(finalView&&session?.finalSnapshot)session={...session,...session.finalSnapshot};
}
function pages(){
  const generated=ReaderPages.build(session?.scenes||[]);
  return ReaderPages.visible(generated.concat((session?.customPages||[]).map(p=>({type:'custom',key:'custom:'+p.id,scene:{heading:p.title,explanation:p.text}}))),session?.deletedPageKeys);
}
function liveReviewPrompt(){
  if(finalView||studentView||session?.role==='teacher'||!channel)return '';
  const pending=(session?.reviewSegments||[]).filter(s=>s.role==='pending'&&s.text.trim());
  const group=LectureReview.groups(session?.reviewSegments,session?.reviewWordLimit||180)[0];if(!group)return '';
  const ids=encodeURIComponent(JSON.stringify(group.map(s=>s.id)));
  return '<aside class="science-tools" aria-label="Speech classification"><strong>Review speech · '+pending.length+' waiting</strong>'+
    '<p>Review this group before adding it to the notes.</p><div class="review-excerpt">'+esc(group.map(s=>s.text).join('\n'))+'</div>'+
    '<div class="toolbar"><button class="secondary" data-review-choice="teacher" data-ids="'+ids+'">Keep group as teacher</button>'+
    '<button class="secondary" data-review-choice="student" data-ids="'+ids+'">Exclude group as student</button></div>'+
    '<p class="hint">For mixed passages or other groups, use the lecture workspace.</p></aside>';
}
function sceneVisual(s,i,body,key){
  const words=shorten?LectureStory.summary(body):body;
  const actor=LectureStory.profile(s,i);
  return (globalThis.ScienceNotes?.html(body,formulaReview)||'')+(narrate?LessonMotion.render(words,actor,key,s,liveReader&&!session?.isFinalNote)+'<div class="character-label">'+esc(actor.name)+'</div>':
    '<p class="reader-explanation">'+esc(words)+'</p>');
}
function speakerName(page){
  const name=narrate&&page?.type==='text'?LectureStory.profile(page.scene,page.sceneIndex).name:'';
  const label=name?'Speaking · '+name:'';
  $('#speaker-name').textContent=label;$('#continuous-speaker').textContent=label;
  $('#continuous-speaker').hidden=view!=='continuous'||!label;
}
function handoff(previous,next,index){
  if(!previous||!next)return '';
  const b=LectureStory.bridge(previous,next,index);if(!b)return '';
  return '<aside class="handoff"><p class="handoff-line">'+esc(b.speaker)+' hands over to '+esc(b.nextSpeaker)+' for '+esc(b.nextTitle)+'.</p></aside>';
}
function teacherExtras(){
  if(session?.role!=='teacher')return '';
  const board=(session.board||[]).map(b=>b.type==='table'
    ?'<div class="board-table"><table><tbody>'+Array.from({length:b.rows},(_,r)=>'<tr>'+Array.from({length:b.columns},(_,c)=>'<td>'+esc(b.cells?.[r]?.[c]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
    :'<p>'+esc(b.text)+'</p>').join('');
  return '<section class="science-tools"><h2>Teaching board</h2><span class="tag">'+(studentView?'Live draft':session.approved?'Approved snapshot':'Draft')+'</span>'+board+
    '<form id="student-question"><label class="field">Submit a question or flag<select id="question-type"><option value="question">Question</option><option value="flag">Flag an issue</option></select></label>'+
    '<label class="field">Message<textarea id="question-text" required maxlength="1000" rows="3"></textarea></label><button class="secondary">Submit for review</button><p id="question-status" role="status"></p></form></section>';
}
document.addEventListener('submit',e=>{
  if(e.target.id!=='student-question')return;
  e.preventDefault();const text=$('#question-text').value.trim();if(!text)return;
  const all=readSessions(),target=all.find(s=>s.id===sessionId);if(!target)return;
  (target.questions||=[]).push({id:crypto.randomUUID(),type:$('#question-type').value,text,status:'Open',created:new Date().toISOString()});
  try{localStorage.setItem('lpn-sessions',JSON.stringify(all));$('#question-text').value='';$('#question-status').textContent='Submitted to the local review queue.'}
  catch{$('#question-status').textContent='Could not save the question.'}
});
function hideComment(){clearTimeout(dockTimer);$('#character-dock').hidden=true}
function characterEntered(index,displayed){
  if(index===null||!displayed[index]||index===lastCharacterIndex)return;
  const previousIndex=lastCharacterIndex;lastCharacterIndex=index;hideComment();
  if(previousIndex===null||index<=previousIndex)return;
  const previous=displayed[index-1],next=displayed[index];
  if(!previous||LectureStory.profile(previous,index-1).name===LectureStory.profile(next,index).name)return;
  characterChanges++;
  // Speak at a minority of forward character changes.
  if(!jokes||characterChanges%3!==0)return;
  const bridge=LectureStory.bridge(previous,next,index-1);
  if(!bridge?.joke)return;
  const actor=LectureStory.profile(previous,index-1);
  $('#dock-content').innerHTML='<div class="dock-name">'+esc(actor.name)+'</div>'+LectureVisuals.speaker(bridge.joke,actor);
  $('#character-dock').hidden=false;dockTimer=setTimeout(hideComment,10000);
}
function slideAction(p){
  return studentView?'':'<div class="slide-actions"><button class="secondary" type="button" data-delete-slide="'+esc(p.key)+'">Delete slide</button></div>';
}
function card(p,i){
  if(p.type==='custom')return '<article class="reader-card" id="reader-page-'+i+'"><span class="tag">Your page</span><h2>'+esc(p.scene.heading)+'</h2><p class="reader-explanation">'+esc(p.scene.explanation)+'</p>'+slideAction(p)+'</article>';
  const s=p.scene,actorIndex=p.sceneIndex;
  const content=p.type==='visual'
    ?(s.kind?LectureVisuals.draw(s):'')+(globalThis.ScienceNotes?.html(s.explanation,formulaReview)||'')+
      (ReaderPages.hasFormula(s.explanation)?'<p class="reader-explanation">'+esc(s.explanation.match(/[^.!?।]*[=→][^.!?।]*/)?.[0]||'See the formula in the explanation.')+'</p>':'')
    :sceneVisual(s,actorIndex,p.text,p.key)+(shorten?'<details class="source-words"><summary>Full teacher’s words</summary><p>'+esc(p.text)+'</p></details>':'');
  const voices=[...new Set((s.sources||[]).map(src=>src.speaker).filter(Number.isInteger))];
  const labels=voices.map(n=>session?.speakerProfiles?.[n]?.name||'Speaker '+(n+1)).join(', ');
  return '<article class="reader-card" id="reader-page-'+i+'"><div class="row"><span class="tag">Page '+(i+1)+(p.type==='visual'?' · Diagram / formula':'')+'</span>'+(labels?'<span class="hint">'+esc(labels)+'</span>':'')+'</div>'+
    '<h2>'+esc(ReaderPages.title(s))+'</h2>'+content+(p.type==='text'&&p.key.endsWith(':text:0')?ReaderMaterials.studyBox(s):'')+
    (s.sources?.length?'<details class="source-words"><summary>Show original transcript passages</summary>'+s.sources.map(src=>'<p>'+
      (Number.isInteger(src.speaker)?'<strong>'+esc(session?.speakerProfiles?.[src.speaker]?.name||'Speaker '+(src.speaker+1))+'</strong> · ':'')+esc(src.text)+'</p>').join('')+'</details>':'')+
    (!studentView?'<details class="reader-edit"><summary>Edit subtopic explanation</summary><label class="field">Full subtopic<textarea rows="5" data-edit="'+actorIndex+'">'+esc(s.explanation)+'</textarea></label><button class="primary" data-save="'+actorIndex+'">Save explanation</button><span class="hint" data-message="'+actorIndex+'"></span></details>':'')+slideAction(p)+'</article>';
}
function render(force=false){
  if($('#summarize-note')){
    $('#summarize-note').hidden=studentView;
    if($('#reader-summary-callout'))$('#reader-summary-callout').hidden=studentView;
    $('#summarize-note').disabled=!session?.transcript?.trim()&&!session?.scenes?.length;
  }
  if(!force&&document.activeElement?.matches('textarea,input,select'))return;
  document.body.classList.toggle('flip-reader',view==='flip');
  lastDeletedSlide=session?.deletedPageKeys?.at(-1)||null;
  const slideStatus=$('#slide-status');slideStatus.hidden=!lastDeletedSlide||studentView;
  if(lastDeletedSlide)slideStatus.querySelector('span').textContent='Deleted slides are hidden. Undo the most recent deletion.';
  const displayed=pages(),displayCount=displayed.length;
  pageIndex=Math.max(0,Math.min(pageIndex,displayCount-1));
  $('#reader-title').textContent=session?.title||'Lecture notes';
  $('#reader-status').textContent=finalView?'Final notes':studentView&&session?.role==='teacher'?'Live draft':preview?'Listening · preview':'Live workspace';
  $('#flip').classList.toggle('chosen',view==='flip');$('#continuous').classList.toggle('chosen',view==='continuous');
  $('#reader-footer').hidden=view!=='flip';
  $('#prev').disabled=pageIndex<=0;$('#next').disabled=pageIndex>=displayCount-1;
  $('#page-number').textContent='Page '+(displayCount?pageIndex+1:0)+' of '+displayCount;
  speakerName(displayed[pageIndex]);
  const reader=$('#reader');
  if(!session){reader.innerHTML='<p class="notice">Session not found. Open this window from a lecture workspace.</p>';return}
  const oldScroll=window.scrollY;
  let html='';
  if(view==='continuous'){
    html=displayed.map((p,i)=>card(p,i)).join('');
  }else{
    const p=displayed[pageIndex];if(p)html=card(p,pageIndex);
  }
  if(!html)html='<p class="notice">'+(session.deletedPageKeys?.length?'No visible slides remain. Use Undo to restore the last deleted slide.':'Waiting for lecture content. Start the microphone in the lecture workspace or add a transcript.')+'</p>';
  const refs=(session.formulaReferences||[]).map(r=>'<p><b>'+esc(r.title)+' · '+esc(r.formula)+'</b> <a href="https://pubchem.ncbi.nlm.nih.gov/compound/'+Number(r.cid)+'" target="_blank" rel="noopener">PubChem</a></p>').join('');
  const videos=(session.youtubeReferences||[]).map(url=>LectureMaterials.youtube(url)).filter(Boolean).map(url=>'<p><a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(url)+'</a></p>').join('');
  reader.innerHTML=liveReviewPrompt()+html+(refs?'<details class="science-tools"><summary>Added scientific references</summary>'+refs+'</details>':'')+teacherExtras()+
    (videos?'<details class="science-tools"><summary>Video references</summary>'+videos+'</details>':'')+
    (studentView?'<section class="science-tools"><label class="field">My personal notes<textarea id="student-personal" rows="4"></textarea></label><button class="secondary" id="save-personal">Save personal notes</button><span id="personal-status" role="status"></span></section>':'');
  ReaderMaterials.decorate(reader,displayed,session.pageImages,session.pageDrawings);
  LessonMotion.mount(reader,liveReader&&!session?.isFinalNote);
  if(studentView){
    try{$('#student-personal').value=localStorage.getItem('lpn-personal-'+sessionId)||''}catch{}
    $('#save-personal').onclick=()=>{try{localStorage.setItem('lpn-personal-'+sessionId,$('#student-personal').value);$('#personal-status').textContent=' Saved separately.'}catch{$('#personal-status').textContent=' Could not save.'}};
  }
  if(observer){observer.disconnect();observer=null}
  if(view==='flip'&&displayed[pageIndex]?.type==='text')characterEntered(displayed[pageIndex].sceneIndex,session.scenes);
  window.scrollTo(0,oldScroll);
}
function refresh(){
  const old=pages(),key=old[pageIndex]?.key;
  load();
  const next=JSON.stringify([session?.scenes,session?.title,session?.formulaReferences,session?.board,session?.approved,session?.reviewSegments,session?.customPages,session?.pageImages,session?.deletedPageKeys]);
  if(next!==signature){
    signature=next;const updated=pages();
    const matched=updated.findIndex(p=>p.key===key);if(matched>=0)pageIndex=matched;
    if(updated.length>old.length){unseenPages+=updated.length-old.length;showNewPages()}
    render();
  }
}
function showNewPages(){
  $('#new-pages-message').textContent=unseenPages+' new '+(unseenPages===1?'page':'pages')+' generated.';
  $('#new-pages').hidden=!unseenPages;
}
// Keep the current reading location when changing views or turning a page.
function visiblePage(){
  const cards=[...document.querySelectorAll('.reader-card')];
  const line=Math.max(24,document.querySelector('.reader-tools')?.getBoundingClientRect().bottom||0)+12;
  const card=cards.find(c=>c.getBoundingClientRect().bottom>line)||cards.at(-1);
  return card?Number(card.id.replace('reader-page-','')):pageIndex;
}
function trackReadingPage(){
  if(view!=='continuous')return;
  pageIndex=visiblePage();const p=pages()[pageIndex];speakerName(p);
  if(p?.type==='text')characterEntered(p.sceneIndex,session?.scenes);
}
let scrollFrame=0;
window.addEventListener('scroll',()=>{
  if(view==='continuous'&&!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;trackReadingPage()});
},{passive:true});
function focusPage(){
  const card=document.getElementById('reader-page-'+pageIndex);
  if(card)card.scrollIntoView({block:'start',behavior:'instant'});
}
function switchView(next){
  if(view===next)return;
  if(view==='continuous')pageIndex=visiblePage();
  view=next;lastCharacterIndex=null;hideComment();localStorage.setItem('lpn-reader-view',view);
  render(true);focusPage();
}
$('#flip').addEventListener('click',()=>switchView('flip'));
$('#continuous').addEventListener('click',()=>switchView('continuous'));
$('#narrate').addEventListener('change',e=>{narrate=e.target.checked;render(true)});
$('#shorten').addEventListener('change',e=>{shorten=e.target.checked;render(true)});
$('#jokes').addEventListener('change',e=>{jokes=e.target.checked;if(!jokes)hideComment();render(true)});
$('#dismiss-comment').addEventListener('click',hideComment);
function turn(delta){pageIndex+=delta;render(true);focusPage()}
function latest(){pageIndex=Math.max(0,pages().length-1);unseenPages=0;showNewPages();render(true);if(view==='continuous')document.getElementById('reader-page-'+pageIndex)?.scrollIntoView({block:'start'});else window.scrollTo(0,0)}
$('#latest').addEventListener('click',latest);$('#jump-latest').addEventListener('click',latest);
$('#dismiss-pages').addEventListener('click',()=>{unseenPages=0;showNewPages()});
$('#prev').addEventListener('click',()=>turn(-1));$('#next').addEventListener('click',()=>turn(1));
document.addEventListener('keydown',e=>{if(view!=='flip'||e.target.matches('textarea,input,button'))return;if(e.key==='ArrowLeft')turn(-1);if(e.key==='ArrowRight')turn(1)});
let lastDeletedSlide=null;
function changeSlide(key,remove){
  const all=readSessions(),target=all.find(s=>s.id===sessionId);
  const dest=finalView?(target?.finalSnapshot||target):target;
  if(!dest)throw Error('Note not found.');
  dest.deletedPageKeys=ReaderPages.setDeleted(dest.deletedPageKeys,key,remove);
  target.updated=new Date().toISOString();
  localStorage.setItem('lpn-sessions',JSON.stringify(all));
  load();render(true);
}
document.addEventListener('click',e=>{
  const del=e.target.closest('[data-delete-slide]');
  if(del&&!studentView){
    const key=del.dataset.deleteSlide;
    if(!confirm('Delete this slide from the notes? The original transcript will remain.'))return;
    try{
      changeSlide(key,true);lastDeletedSlide=key;
      const status=$('#slide-status');status.hidden=false;
      status.querySelector('span').textContent='Slide deleted.';
      if(view==='flip'&&pages().length)focusPage();
    }catch{alert('Could not delete the slide. Check device storage.')}
    return;
  }
  if(e.target.closest('#undo-slide')&&lastDeletedSlide&&!studentView){
    try{changeSlide(lastDeletedSlide,false)}
    catch{alert('Could not restore the slide.')}
    return;
  }
});
document.addEventListener('click',e=>{
  const choice=e.target.closest('[data-review-choice]');
  if(choice&&channel){
    let ids=[];try{ids=JSON.parse(decodeURIComponent(choice.dataset.ids))}catch{}
    channel.postMessage({type:'review-group-choice',sessionId,ids,role:choice.dataset.reviewChoice});
    choice.disabled=true;return;
  }
  const formula=e.target.closest('[data-formula-decision]');
  if(formula){
    const id=formula.dataset.formulaKey,decision=formula.dataset.formulaDecision;
    if(decision==='reset')delete formulaReview[id];else formulaReview[id]=decision;
    try{localStorage.setItem(reviewKey,JSON.stringify(formulaReview))}catch{formulaReview={};return}
    formula.closest('.formula-controls').innerHTML=ScienceNotes.controls(id,formulaReview[id]);return;
  }
  const button=e.target.closest('[data-save]');if(!button)return;
  const i=Number(button.dataset.save), input=document.querySelector('[data-edit="'+i+'"]');
  const all=readSessions(), target=all.find(s=>s.id===sessionId);
  const scenes=finalView?target?.finalSnapshot?.scenes:target?.scenes;
  if(!scenes?.[i])return;
  const scene=scenes[i];
  scene.explanation=input.value;scene.edited=true;target.edited=true;target.updated=new Date().toISOString();
  try{localStorage.setItem('lpn-sessions',JSON.stringify(all));load();signature=JSON.stringify([session?.scenes,session?.title,session?.formulaReferences,session?.board,session?.approved]);
    document.querySelector('[data-message="'+i+'"]').textContent=' Saved';
  }catch{document.querySelector('[data-message="'+i+'"]').textContent=' Could not save.'}
});
window.addEventListener('storage',e=>{if(e.key==='lpn-sessions')refresh();if(e.key===CharacterSettings.key||e.key==='lpn-lesson-motion')render(true)});
window.addEventListener('lpn-characters-changed',()=>render(true));
if(channel)channel.onmessage=e=>{if(e.data.type==='preview'&&e.data.sessionId===sessionId){preview=e.data.scene;render()}};
ReaderMaterials.init({id:sessionId,student:studentView,final:finalView,read:readSessions,
  page:()=>pages()[pageIndex],refresh:()=>{load();render(true)},latest:()=>{load();latest()}});
load();signature=JSON.stringify(session?.scenes||[])+String(session?.title||'');render(true);
