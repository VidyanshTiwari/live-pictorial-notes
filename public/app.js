const icons = {
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  book:'<path d="M3 5c4-1 7 0 9 3 2-3 5-4 9-3v14c-4-1-7 0-9 2-2-2-5-3-9-2zM12 8v13"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h2M3 12h2M3 18h2"/>',
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
  spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m4 17 5-5 3 3 4-6 5 7"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  file:'<path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h7"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  settings:'<path d="m10 3-.6 2.3-2 .9-2.1-1.1-2 3.5 1.8 1.6v2.4l-1.8 1.6 2 3.5 2.1-1.1 2 .9L10 21h4l.6-2.5 2-.9 2.1 1.1 2-3.5-1.8-1.6v-2.4l1.8-1.6-2-3.5-2.1 1.1-2-.9L14 3z"/><circle cx="12" cy="12" r="3"/>',
  folder:'<path d="M3 6h7l2 3h9v11H3z"/>',
  moon:'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>'
};
function icon(name){return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||'')+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
let sessions=read('lpn-sessions',[]), page='home', current=null, configured=false;
let folders=read('lpn-folders-v1',[]), folderFilter='all', editingFolder=null, libraryView='all', movingNote=null, coloringNote=null, draggedNote=null, pointerDrag=null, suppressDragClick=false;
if(!Array.isArray(folders))folders=[];
const paletteNames={amber:'Amber',coral:'Coral',mint:'Mint',sky:'Sky blue',lavender:'Lavender',rose:'Rose'};
const validColor=c=>Object.hasOwn(paletteNames,c)?c:'amber';
const noteColor=s=>validColor(s?.color||folders.find(f=>f.id===s?.folderId)?.color);
function paletteOptions(inherit=false){return (inherit?'<option value="">Inherit folder color</option>':'')+Object.entries(paletteNames).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}
let recorder=null, stream=null, listening=false, queue=Promise.resolve(), segmentDone=Promise.resolve(), timer=null, busy=false, toastTimer;
let browserRec=null, speechFailed=false;
let localSpeech=null, localStarting=false;
let diarizationAvailable=typeof Worker!=='undefined'&&typeof BrowserSpeaker!=='undefined';
let installedSpeakerModels=[];
const speechPreferences=read('lpn-speech-preferences', {speechModel:'base',onDeviceSpeakers:true});
const notesChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('lpn-live'):null;
if(notesChannel)notesChannel.onmessage=e=>{
  const m=e.data;
  if(m.type==='review-group-choice'&&reviewEnabled(current)&&current.id===m.sessionId&&Array.isArray(m.ids)){
    if(LectureReview.decide(current.reviewSegments,m.ids,m.role))applyReview(current);return;
  }
  if(m.type!=='review-choice'||!reviewEnabled(current)||current.id!==m.sessionId||!['teacher','student'].includes(m.role))return;
  const s=current.reviewSegments.find(s=>s.id===m.id&&s.role==='pending');if(!s)return;
  s.role=m.role;applyReview(current);
};
let failedClips=[];
let lastError='';
let lookupResults=[];
function referenceHtml(session){
  const refs=session?.formulaReferences||[];
  return refs.length?'<h3>Added references</h3>'+refs.map((r,i)=>'<p><b>'+esc(r.title)+' · '+esc(r.formula)+'</b> <a href="https://pubchem.ncbi.nlm.nih.gov/compound/'+Number(r.cid)+'" target="_blank" rel="noopener">PubChem</a> <button type="button" class="text-button" data-remove-reference="'+i+'">Remove</button></p>').join(''):'';
}
document.addEventListener('submit',async e=>{
  if(e.target.id!=='formula-search')return;
  e.preventDefault();
  const session=current,name=$('#compound-name').value.trim(), box=$('#formula-results');
  if(!session||!name)return;
  box.textContent='Looking up in PubChem…';lookupResults=[];
  try{
    const url='https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/'+encodeURIComponent(name)+'/property/Title,MolecularFormula/JSON';
    const res=await fetch(url,{signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error(res.status===404?'No matching compound found.':'PubChem returned '+res.status+'.');
    const data=await res.json();
    lookupResults=(data.PropertyTable?.Properties||[]).slice(0,10).filter(r=>Number.isInteger(r.CID)&&r.MolecularFormula);
    box.innerHTML=lookupResults.length?lookupResults.map((r,i)=>'<p><b>'+esc(r.Title||name)+' · '+esc(r.MolecularFormula)+'</b> <button type="button" class="secondary" data-add-reference="'+i+'">Add to notes</button></p>').join(''):'No matching compound found.';
  }catch(err){box.textContent='Lookup failed. '+err.message+' You can retry or enter the formula in your notes.'}
});
document.addEventListener('click',e=>{
  const add=e.target.closest('[data-add-reference]'), remove=e.target.closest('[data-remove-reference]');
  if(!current||(!add&&!remove))return;
  current.formulaReferences||=[];
  if(add){
    const r=lookupResults[Number(add.dataset.addReference)];if(!r)return;
    if(!current.formulaReferences.some(x=>x.cid===r.CID))current.formulaReferences.push({cid:r.CID,title:r.Title||$('#compound-name').value.trim(),formula:r.MolecularFormula});
    add.disabled=true;add.textContent='Added';
  }else current.formulaReferences.splice(Number(remove.dataset.removeReference),1);
  save();if($('#formula-saved'))$('#formula-saved').innerHTML=referenceHtml(current);
});
function showError(message){lastError=message;const box=$('#workspace-error');if(box){box.textContent=message;box.hidden=!message}}
function toast(message){const t=$('#toast');t.textContent=message;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',4000)}
function persist(){try{localStorage.setItem('lpn-sessions',JSON.stringify(sessions));$('#count').textContent=sessions.length;return true}catch{toast('Storage is full. Export your notes before closing.');return false}}
function save(session=current){if(!session)return;session.updated=new Date().toISOString();const i=sessions.findIndex(s=>s.id===session.id);if(i<0)sessions.unshift(session);else sessions[i]=session;persist()}
function newSession(){return {id:crypto.randomUUID(),title:'Untitled lecture',created:new Date().toISOString(),updated:new Date().toISOString(),transcript:'',scenes:[],personal:'',sample:false,mode:'local',language:'auto',source:'mic',speechModel:speechPreferences.speechModel||'base',diarization:speechPreferences.onDeviceSpeakers!==false,formulaReferences:[],reviewSegments:[],...(page==='notes'&&folders.some(f=>f.id===folderFilter)?{folderId:folderFilter}:{})}}
let reviewDraft=null,reviewGroupIndex=0,finalPage=0;
let finalReviewAll=false,finalReviewIds=[];
let summaryEnabled=false,summaryDraft='',summaryEdited=false,finalGenerating=false;
const groupChoices=new Map();
function reviewEnabled(session){return session?.role!=='teacher'&&Array.isArray(session?.reviewSegments)}
function ensureReview(session){
  if(!Array.isArray(session.reviewSegments)){
    session.reviewSegments=session.transcript.trim()?[LectureReview.segment(session.transcript)]:[];
  }
}
function applyReview(session){
  session.transcript=LectureReview.accepted(session.reviewSegments);
  if(session===current&&$('#transcript'))$('#transcript').value=session.transcript;
  save(session);scheduleNotes(session);refreshReviewPanel(true);
}
function suggestedRole(session,text,speaker,uncertain=false){
  if(uncertain)return 'pending';
  const role=session.speakerProfiles?.[speaker]?.role;
  if(role==='other')return 'student';
  return LectureReview.suggest(text);
}
function speakerPanel(){
  const ids=[...new Set((current.reviewSegments||[]).map(s=>s.speaker).filter(Number.isInteger))].sort((a,b)=>a-b);
  if(!ids.length)return '';
  return '<details class="review-details"><summary>Speaker names and roles</summary><p class="hint">Voice labels are estimates. Rename a speaker or mark their role for this session. Uncertain passages stay for review.</p>'+
    ids.map(id=>{const p=current.speakerProfiles?.[id]||{};return '<div class="toolbar"><label class="field">Speaker '+(id+1)+' name<input data-speaker-name="'+id+'" maxlength="40" value="'+esc(p.name||'')+'" placeholder="Speaker '+(id+1)+'"></label><label class="field">Role<select data-speaker-role="'+id+'">'+[['auto','Automatic suggestion'],['presenter','Presenter'],['other','Other / side talk']].map(([v,l])=>'<option value="'+v+'" '+((p.role||'auto')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label></div>'}).join('')+'</details>';
}
function receiveSpeech(session,text){
  if(!text?.trim())return;
  if(session.role==='teacher'||!reviewEnabled(session)){
    session.transcript+=(session.transcript?'\n':'')+text.trim();
    if(session===current&&$('#transcript'))$('#transcript').value=session.transcript;
    save(session);scheduleNotes(session);return;
  }
  const segment=LectureReview.segment(text);session.reviewSegments.push(segment);
  save(session);refreshReviewPanel();return segment;
}
function segmentControls(s){
  return '<p class="hint">Click inside the passage where the next speaker begins, then split it. Classify each half separately.</p><div class="toolbar"><button type="button" class="secondary" data-live-role="teacher" data-segment="'+esc(s.id)+'">Teacher explaining</button>'+
    '<button type="button" class="secondary" data-live-role="student" data-segment="'+esc(s.id)+'">Student doubt</button>'+
    '<button type="button" class="text-button" data-split-live="'+esc(s.id)+'">Split at cursor</button></div>';
}
function reviewPanel(){
  const segments=current.reviewSegments||[],groups=LectureReview.groups(segments,current.reviewWordLimit||180);
  reviewGroupIndex=Math.max(0,Math.min(reviewGroupIndex,groups.length-1));
  const group=groups[reviewGroupIndex]||[],ids=encodeURIComponent(JSON.stringify(group.map(s=>s.id)));
  return '<section class="science-tools" id="speech-review"><h2>Live speech review</h2><p class="hint">Clear statements are provisionally kept. Questions, mixed voices and uncertain matches need review. Check speaker roles below and exclude any side talk. You can change decisions before generating notes.</p>'+speakerPanel()+
    '<label class="field">Words per review group<select id="review-limit">'+[80,180,300].map(n=>'<option value="'+n+'" '+((current.reviewWordLimit||180)===n?'selected':'')+'>'+n+' words</option>').join('')+'</select></label>'+
    (group.length?'<div class="review-group-nav"><button class="secondary" data-review-nav="-1" '+(reviewGroupIndex===0?'disabled':'')+'>Previous group</button><span>Group '+(reviewGroupIndex+1)+' of '+groups.length+' · '+LectureReview.pending(segments)+' passages waiting</span><button class="secondary" data-review-nav="1" '+(reviewGroupIndex>=groups.length-1?'disabled':'')+'>Next group</button></div>'+
      '<div class="review-excerpt">'+esc(group.map(s=>s.text).join('\n'))+'</div><div class="toolbar"><button class="primary" data-group-role="teacher" data-group-ids="'+ids+'">Keep group as teacher</button><button class="secondary" data-group-role="student" data-group-ids="'+ids+'">Exclude group as student</button></div>'+
      '<details class="review-details"><summary>Review individual passages or split mixed speech</summary><p class="hint">Set choices for several passages, then apply them together. Leave uncertain passages pending.</p><div class="toolbar"><button class="secondary" data-group-fill="teacher">Set all choices to teacher</button><button class="secondary" data-group-fill="student">Set all choices to student</button></div>'+
      group.map((s,i)=>'<article class="review-item"><label class="field">Passage '+(i+1)+'<textarea data-live-text="'+esc(s.id)+'" rows="3">'+esc(s.text)+'</textarea></label>'+
        (s.speakerHints?'<p class="hint">'+esc(s.speakerModel||'Experimental speaker model')+' · '+esc(s.speakerHints.map(v=>'Voice '+(v.speaker+1)+' '+v.start.toFixed(1)+'–'+v.end.toFixed(1)+'s').join(' · '))+'. Labels restart each chunk.</p>':'')+
        '<label class="field">Choice<select data-group-selection="'+esc(s.id)+'">'+[['pending','Leave pending'],['teacher','Teacher explaining'],['student','Student doubt']].map(([v,l])=>'<option value="'+v+'" '+((groupChoices.get(s.id)||'pending')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+segmentControls(s)+'</article>').join('')+
      '<button class="primary" data-group-apply="'+ids+'">Apply selected choices</button></details>':'<p role="status">No passages waiting for classification.</p>')+
    '<details data-paste><summary>Add pasted text for review</summary><p class="hint">Paste an existing transcript or passage here. It waits for you to mark it as a teacher explanation or student doubt.</p><label class="field">Text<textarea id="review-input" rows="3"></textarea></label><button class="secondary" data-action="add-review-text">Add passage</button></details>'+
    '<p class="hint">Marked student passages remain available in final review.</p></section>';
}
function refreshReviewPanel(force=false){
  if(page==='workspace'&&reviewEnabled(current)&&$('#speech-review')){
    const active=document.activeElement;
    if(!force&&active?.matches?.('[data-live-text],#review-input,[data-group-selection]'))return;
    const input=$('#review-input')?.value||'',open=$('#speech-review [data-paste]')?.open,details=$('#speech-review .review-details')?.open;
    $('#speech-review').outerHTML=reviewPanel();
    if($('#review-input'))$('#review-input').value=input;
    if(open&&$('#speech-review [data-paste]'))$('#speech-review [data-paste]').open=true;
    if(details&&$('#speech-review .review-details'))$('#speech-review .review-details').open=true;
  }
}
function finalReviewHtml(){
  const pending=LectureReview.pending(reviewDraft);
  const suggested=reviewDraft.filter(s=>s.auto).length;
  const list=finalReviewAll?reviewDraft:reviewDraft.filter(s=>finalReviewIds.includes(s.id));
  const pageSize=5,total=Math.max(1,Math.ceil(list.length/pageSize));finalPage=Math.max(0,Math.min(finalPage,total-1));
  const visible=list.slice(finalPage*pageSize,(finalPage+1)*pageSize);
  return '<header class="final-review-header"><h2>Review before final notes</h2><p>Only uncertain passages need a decision. Suggestions can be wrong, so inspect all passages if needed.</p>'+
    '<p class="hint">'+suggested+' passages have provisional automatic decisions.</p>'+
    '<button type="button" class="secondary" data-final-filter>'+(finalReviewAll?'Show uncertain passages only':'Show all passages')+'</button>'+
    (total>1?'<div class="review-group-nav"><button class="secondary" data-final-nav="-1" '+(finalPage===0?'disabled':'')+'>Previous</button><span>Page '+(finalPage+1)+' of '+total+'</span><button class="secondary" data-final-nav="1" '+(finalPage===total-1?'disabled':'')+'>Next</button></div>':'')+'</header>'+
    '<div class="review-list final-review-list">'+(visible.length?'':'<p>No uncertain passages to review.</p>')+visible.map((s,i)=>'<article class="review-item final-passage" data-passage="'+esc(s.id)+'" data-role="'+esc(s.role)+'">'+
      '<div class="passage-heading"><strong>Passage '+(finalPage*pageSize+i+1)+(Number.isInteger(s.speaker)?' · '+esc(current.speakerProfiles?.[s.speaker]?.name||'Speaker '+(s.speaker+1)):'')+'</strong><span class="passage-status">'+({pending:'Needs review',teacher:'Kept',student:'Excluded'}[s.role]||'Needs review')+'</span></div>'+
      '<div class="passage-actions" aria-label="Passage decision">'+[['teacher','Keep in notes'],['student','Exclude from notes']].map(([role,label])=>
        '<button type="button" class="secondary" data-final-choice="'+role+'" data-passage-id="'+esc(s.id)+'" aria-pressed="'+(s.role===role)+'">'+label+'</button>').join('')+'</div>'+
      '<label class="field"><span>Passage text</span><textarea rows="3" data-final-text="'+esc(s.id)+'">'+esc(s.text)+'</textarea></label>'+
      '<div class="toolbar"><button type="button" class="secondary" data-exclude-selection="'+esc(s.id)+'">Exclude selected text</button><span class="hint">Highlight only the words to leave out.</span></div>'+
      '<details class="passage-split"><summary>Contains both speakers? Split passage</summary><p class="hint">Place the cursor where the second speaker starts in the text above, then split. Review both parts.</p>'+
      '<button type="button" class="secondary" data-split-final="'+esc(s.id)+'">Split at cursor</button></details></article>').join('')+'</div>'+
    '<footer class="final-review-footer"><p id="final-pending" role="status">'+pending+' passage(s) need a decision.</p>'+
    '<div class="toolbar"><button type="button" class="primary" data-action="confirm-final" '+(pending?'disabled':'')+'>Generate polished notes</button>'+
    '<button type="button" class="secondary" data-action="cancel-final">Cancel</button></div>'+
    '<section class="final-summary-option"><label class="summary-toggle"><input type="checkbox" id="include-summary" '+(summaryEnabled?'checked':'')+'> Also create a separate summary</label>'+
    '<p class="hint">Optional. Your full notes are always generated.</p>'+
    '<details id="summary-options" '+(summaryEnabled?'':'hidden')+'><summary>Edit summary (optional)</summary><label class="field">Summary text<textarea id="summary-draft" rows="3">'+esc(summaryDraft)+'</textarea></label>'+
    '<button class="secondary" type="button" data-action="refresh-summary">Refresh from kept passages</button></details></section></footer>';
}
function updateFinalPending(){
  if(!reviewDraft)return;
  const pending=LectureReview.pending(reviewDraft),hasTeacher=!!LectureReview.accepted(reviewDraft);
  const status=$('#final-pending'),button=$('#final-review [data-action="confirm-final"]');
  if(status)status.textContent=pending?pending+' passage(s) need a decision.':hasTeacher?'Ready to generate.':'Keep at least one teacher explanation.';
  if(button)button.disabled=finalGenerating||!!pending||!hasTeacher;
}
function refreshFinalSummary(){
  if(!summaryEnabled||summaryEdited||!reviewDraft)return;
  summaryDraft=LectureMaterials.summarize(LectureReview.accepted(reviewDraft));
  if($('#summary-draft'))$('#summary-draft').value=summaryDraft;
}
function openFinalReview(){
  if(listening||localSpeech||recorder||browserRec){toast('Stop capture before reviewing final notes.');return}
  ensureReview(current);reviewDraft=structuredClone(current.reviewSegments).flatMap(s=>{
    if(s.role!=='pending'||s.uncertain||s.awaitingSpeaker)return [s];
    const sentences=LectureCondense.sentences(s.text);
    return sentences.length>1?sentences.map(text=>({...s,id:crypto.randomUUID(),text})):[s];
  });finalPage=0;finalReviewAll=false;
  for(const s of reviewDraft)if(s.role==='pending'){
    const role=suggestedRole(current,s.text,s.speaker,!!s.uncertain);
    if(role!=='pending'){s.role=role;s.auto=true}
  }
  finalReviewIds=reviewDraft.filter(s=>s.role==='pending').map(s=>s.id);summaryEnabled=false;summaryEdited=false;summaryDraft='';
  if(!reviewDraft.length){toast('Add a passage first.');return}
  $('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();$('#final-review').showModal();
}
async function generateFinal(){
  if(finalGenerating||!reviewDraft||LectureReview.pending(reviewDraft))return;
  const transcript=LectureReview.accepted(reviewDraft);
  if(!transcript){toast('Keep at least one teacher explanation.');return}
  finalGenerating=true;
  const generateButton=$('#final-review [data-action="confirm-final"]');
  const reviewContent=$('#final-review-content');if(reviewContent)reviewContent.inert=true;
  if(generateButton){generateButton.disabled=true;generateButton.textContent='Generating…'}
  try{
  const built=LectureVisuals.build(transcript,current.scenes,current.flagDecisions||{});
  built.scenes=LectureCondense.scenes(transcript,current.scenes,reviewDraft);
  built.scenes=await LectureMaterials.enrich(current,built.scenes);
  let summaryResult=null;
  if(summaryEnabled){
    const text=summaryDraft.trim()||LectureMaterials.summarize(transcript);
    const scenes=LectureVisuals.build(text,[],{}).scenes;
    summaryResult={text,scenes:await LectureMaterials.enrich(current,scenes)};
  }
  current.reviewSegments=structuredClone(reviewDraft);
  current.transcript=transcript;current.scenes=built.scenes;current.flags=built.flags;
  current.finalSnapshot=structuredClone({title:current.title+' · Final',transcript,scenes:built.scenes,formulaReferences:current.formulaReferences||[],youtubeReferences:current.youtubeReferences||[],personal:current.personal});
  const full={...newSession(),isFinalNote:true,title:current.title+' · Full notes',transcript,scenes:structuredClone(built.scenes),speakerProfiles:structuredClone(current.speakerProfiles||{}),
    materials:structuredClone(current.materials||[]),youtubeReferences:structuredClone(current.youtubeReferences||[]),
    formulaReferences:structuredClone(current.formulaReferences||[]),reviewSegments:structuredClone(reviewDraft)};
  save(full);
  if(summaryResult){
    const {text,scenes}=summaryResult;
    const separate={...newSession(),isFinalNote:true,title:current.title+' · Summary',transcript:text,scenes,
      materials:structuredClone(current.materials||[]),youtubeReferences:structuredClone(current.youtubeReferences||[]),
      reviewSegments:[{id:crypto.randomUUID(),text,role:'teacher'}],sample:false};
    save(separate);
  }
  save();reviewDraft=null;$('#final-review').close();render();
  const url='/notes.html?session='+encodeURIComponent(current.id)+'&view=final';
  const win=window.open(url,'lpn-final-'+current.id,'popup,width=960,height=760');
  const link=$('#final-link');if(link){link.hidden=false;link.href=url}
  toast('Final notes generated.');
  }catch(err){toast('Could not generate notes: '+err.message)}
  finally{
    finalGenerating=false;if(reviewContent)reviewContent.inert=false;
    if(generateButton?.isConnected){generateButton.textContent='Generate polished notes';updateFinalPending()}
  }
}
function teacherStudio(){
  const list=sessions.filter(s=>s.role==='teacher');
  return '<div class="eyebrow">CLASSROOM TOOLS</div><h1 class="page-title">Teacher Studio</h1><p class="subtext">Prepare a local teaching board, capture a lecture and review student flags.</p>'+
    '<div class="toolbar"><button class="primary" data-action="new-teacher">Start teaching session</button></div>'+
    '<p class="notice">This prototype saves on this browser. Shared classroom codes and cross-device synchronization are not connected yet.</p>'+
    '<div class="note-grid">'+list.map(card).join('')+'</div><div class="toolbar">'+list.map(s=>'<button class="secondary" data-open="'+esc(s.id)+'">Open '+esc(s.title)+'</button>').join('')+'</div>';
}
function teacherBoard(){
  const board=current.board||[],questions=current.questions||[];
  const blocks=board.map((b,i)=>b.type==='table'
    ?'<div class="board-table"><table><tbody>'+Array.from({length:b.rows},(_,r)=>'<tr>'+Array.from({length:b.columns},(_,c)=>'<td><input aria-label="Table '+(i+1)+' row '+(r+1)+' column '+(c+1)+'" data-board-cell="'+i+','+r+','+c+'" value="'+esc(b.cells?.[r]?.[c]||'')+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div>'
    :'<label class="field">Board text<textarea data-board-text="'+i+'" rows="3">'+esc(b.text||'')+'</textarea></label>');
  return '<section class="panel science-tools" id="teacher-board"><h2>Teaching board</h2><p class="hint">Add text or a table. During capture, say “board command table 3 rows 4 columns” in a complete phrase.</p>'+
    '<div class="toolbar"><button class="secondary" data-action="board-text">Add text</button><label>Rows <input id="board-rows" type="number" min="1" max="12" value="3" style="width:60px"></label><label>Columns <input id="board-cols" type="number" min="1" max="12" value="3" style="width:60px"></label><button class="secondary" data-action="board-table">Add table</button></div>'+
    blocks.join('')+'<label class="field">Optional study material (.txt or .md)<input id="teacher-material" type="file" accept=".txt,.md,text/plain,text/markdown"></label>'+
    (current.material?'<details><summary>Study material · '+esc(current.material.name)+'</summary><p>'+esc(current.material.text)+'</p></details>':'')+
    '<p class="hint">Material is saved as a reference for the teacher. Review it alongside the live transcript.</p>'+
    '<div class="toolbar"><button class="primary" data-action="approve-board">Approve current notes</button><button class="secondary" data-action="student-preview">Open student preview</button><span class="tag">'+(current.approved?'Approved snapshot':'Draft')+'</span></div>'+
    '<h3>Student questions and flags</h3><p class="hint">Local review queue. Students can submit questions in the reader.</p>'+
    '<label class="field">Show<select id="question-filter">'+[['all','All'],['open','Open only'],['flag','Flags only'],['question','Questions only']].map(([v,l])=>'<option value="'+v+'" '+(v===questionFilter?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    questions.map((q,i)=>({q,i})).filter(({q})=>questionFilter==='all'||(questionFilter==='open'?q.status==='Open':q.type===questionFilter)).sort((a,b)=>Number(b.q.status==='Open')-Number(a.q.status==='Open')).map(({q,i})=>'<div class="notice"><strong>'+esc(q.type||'Question')+' · '+esc(q.status||'Open')+'</strong><p>'+esc(q.text)+'</p>'+(q.status==='Open'?'<button class="secondary" data-review-question="'+i+'">Mark reviewed</button>':'')+'</div>').join('')+'</section>';
}
let questionFilter='all';
function date(s){return new Date(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
function nav(target){if(!['home','notes','teacher','workspace','settings','info'].includes(target))return;if(recorder||browserRec||localSpeech||listening){toast('Stop audio capture before leaving the workspace.');return}page=target;render()}
function card(s){return '<button class="note-card" data-color="'+noteColor(s)+'" data-open="'+esc(s.id)+'"><span class="tag">'+(s.sample?'Example':'Lecture notes')+'</span><h3>'+esc(s.title)+'</h3><p>'+date(s.updated)+' · '+s.scenes.length+' scenes</p></button>'}
function home(){return '<section class="workspace-welcome"><div><div class="eyebrow">YOUR STUDY DESK</div><h1>Lecture workspace</h1><p>Listen, review, and turn lessons into illustrated notes.</p></div><button class="primary" data-action="new">Start a session</button></section>'+
  '<div class="section-head"><div><div class="eyebrow">THE WORKFLOW</div><h2>Your route from lecture to notes</h2><p>Follow the path from listening to revision.</p></div></div>'+
  '<section class="route-map" aria-label="Lecture workflow map"><svg class="route-line" viewBox="0 0 900 265" preserveAspectRatio="none" aria-hidden="true"><path d="M0 164C75 164 90 48 165 68S275 240 365 207 421 78 493 94 555 238 646 205 738 60 810 83 862 110 900 83" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="9 10" stroke-linecap="round"/></svg><div class="route-stops">'+
  ['Capture speech','Review the text','Read the story'].map((title,i)=>'<article class="route-stop route-stop-'+i+'"><h3>'+title+'</h3></article>').join('')+'</div></section>'+
  '<div class="section-head"><div><div class="eyebrow">YOUR LIBRARY</div><h2>Recent notes</h2></div><button class="text-button" data-nav="notes">View My Notes '+icon('arrow')+'</button></div>'+
  (sessions.length?'<div class="note-grid">'+sessions.slice(0,4).map(card).join('')+'</div>':'<div class="empty"><span class="empty-icon">'+icon('book')+'</span><div><h3>Your notes will appear here</h3><p>Start a lecture or explore an example visual story.</p></div><button class="secondary" data-action="example">Explore example</button></div>');
}
function library(){
  const activeFolder=folders.find(f=>f.id===folderFilter);
  const inFolder=folderFilter!=='all';
  const visible=sessions.filter(s=>(!inFolder||(s.folderId||'unfiled')===folderFilter)&&(libraryView!=='unfiled'||!s.folderId));
  const folderTile=(id,name,count)=>'<button class="library-folder" data-color="'+validColor(folders.find(f=>f.id===id)?.color)+'" data-folder-filter="'+esc(id)+'" data-drop-folder="'+esc(id)+'">'+icon('folder')+'<span><strong>'+esc(name)+'</strong><small>'+count+' notes</small></span></button>';
  const showFolders=!inFolder&&['all','folders'].includes(libraryView);
  const showNotes=inFolder||libraryView!=='folders';
  const noteRow=s=>'<article class="library-row" data-color="'+noteColor(s)+'" draggable="true" data-drag-note="'+esc(s.id)+'"><span class="drag-handle" title="Drag note to a folder" aria-hidden="true">⠿</span>'+
    '<button class="library-open" data-open="'+esc(s.id)+'">'+icon('file')+'<span><strong>'+esc(s.title)+'</strong><small>'+date(s.updated)+' · '+s.scenes.length+' scenes</small></span></button>'+
    '<span class="row-location">'+esc(folders.find(f=>f.id===s.folderId)?.name||'Unsorted')+'</span>'+
    '<details class="note-menu"><summary aria-label="Actions for '+esc(s.title)+'">⋯</summary><div class="note-menu-items">'+
    '<button data-move-note="'+esc(s.id)+'">Move to folder</button><button data-color-note="'+esc(s.id)+'">Change color</button><button data-rename="'+esc(s.id)+'">Rename</button><button data-delete="'+esc(s.id)+'">Delete</button></div></details></article>';
  return '<div class="row"><div><div class="eyebrow">YOUR LIBRARY</div><h1 class="page-title">My Notes</h1><p class="subtext">Organize your lecture notes and folders.</p></div><button class="primary" data-action="new">'+icon('plus')+' New session</button></div>'+
    '<div class="library-toolbar"><label>Show <select id="library-filter" '+(inFolder?'disabled':'')+'>'+
    [['all','Everything'],['folders','Folders'],['notes','Notes'],['unfiled','Unsorted notes']].map(([v,l])=>'<option value="'+v+'" '+(libraryView===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    '<div class="library-tools"><button class="secondary" data-folder-new>'+icon('plus')+' New folder</button></div></div>'+
    (inFolder?'<div class="folder-actions"><button class="text-button" data-folder-filter="all">← All files</button>'+
      (activeFolder?'<button class="text-button" data-folder-edit="'+esc(activeFolder.id)+'">Edit folder</button><button class="text-button" data-folder-remove="'+esc(activeFolder.id)+'">Remove folder</button>':'')+'</div>':'')+
    (showFolders?'<section class="library-section"><h2>Folders</h2><div class="library-folders">'+
      folderTile('unfiled','Unsorted',sessions.filter(s=>!s.folderId).length)+folders.map(f=>folderTile(f.id,f.name,sessions.filter(s=>s.folderId===f.id).length)).join('')+'</div></section>':'')+
    (showNotes?'<section class="library-section"><h2>'+(inFolder?esc(activeFolder?.name||'Unsorted'):libraryView==='unfiled'?'Unsorted notes':'Notes')+'</h2>'+
      (visible.length?'<div class="library-rows">'+visible.map(noteRow).join('')+'</div>':'<div class="empty"><div><h3>No notes here yet</h3><p>Start a session or move a saved note here.</p></div></div>')+'</section>':'')+
    '<p class="hint">Drag a note onto a folder, or use its ⋯ menu to move it. Files are saved in this browser on this device.</p>';
}
function settingsPage(){return '<div class="eyebrow">WORKSPACE PREFERENCES</div><h1 class="page-title">Settings</h1><p class="subtext">Make the study desk comfortable for you.</p><div class="settings-list">'+speechSettings()+LessonMotion.settings()+'<section class="panel"><h2>Appearance</h2><p>Switch between light and dark reading surfaces.</p><button class="secondary" data-theme-toggle>'+(document.documentElement?.dataset?.theme==='dark'?'Light mode':'Dark mode')+'</button></section><section class="panel"><h2>Note transitions</h2><p>Opening a note expands it into the workspace with a smooth color reveal.</p></section><section class="panel"><h2>Characters</h2><p>Choose narrator names, outfits and optional face photos.</p><button class="secondary" data-character-settings>Open character studio</button></section></div>'}
function infoPage(){return '<div class="eyebrow">USER MANUAL</div><h1 class="page-title">What is Pictorial Notes Making?</h1><div class="about-copy"><p>It is a study workspace that turns a spoken lecture into a transcript and illustrated notes.</p><p>Start a session, choose your microphone or a shared browser tab, and review the text as it appears. The notes reader offers flipbook and continuous views.</p><p>Use My Notes to organize saved sessions into folders. Your notes stay in this browser on this device. Scientific corrections need your review.</p></div>'+
  '<div class="manual-grid"><figure><img src="/manual-workspace.svg" alt="Example workspace with capture controls and a transcript"><figcaption>Lecture workspace</figcaption></figure>'+
  '<figure><img src="/manual-visual.svg" alt="Example pictorial note showing the water cycle"><figcaption>Pictorial note</figcaption></figure>'+
  '<figure><img src="/manual-library.svg" alt="Example library with colored folders and notes"><figcaption>Note library</figcaption></figure></div>'+
  '<p class="manual-credit">Visual storytelling inspired by <a href="https://www.youtube.com/@OverSimplified" target="_blank" rel="noopener">OverSimplified</a>.</p>'}
const glyphs={
  person:'<circle cx="0" cy="-15" r="10" fill="#f3c89e"/><path d="M0-5v24m0-17-15 9m15-9 15 9m-15 8-10 15m10-15 10 15" fill="none"/>',
  water:'<path d="M0-25C-7-13-17-4-17 8a17 17 0 0 0 34 0C17-4 7-13 0-25z" fill="#84c6e5"/><path d="M-10 8q0 9 8 11" fill="none" stroke="#fff"/>',
  sun:'<circle r="14" fill="#ffd577"/><path d="M0-25v6m0 38v6m-25-25h6m38 0h6m-43-18 5 5m26 26 5 5m0-36-5 5m-26 26-5 5" fill="none"/>',
  cloud:'<path d="M-20 14a10 10 0 0 1 1-20 15 15 0 0 1 28-5 12 12 0 0 1 10 25z" fill="#d0e5f1"/>',
  plant:'<path d="M0 25V-8m0 15q-22-2-21-18 19 0 21 18m0-6q20-4 20-20Q1-17 0 1" fill="#8bc9a3"/><path d="M-15 19h30l-4 10h-22z" fill="#dfa67c"/>',
  bulb:'<path d="M-10 10a18 18 0 1 1 20 0l-3 6H-7z" fill="#ffdb80"/><path d="M-7 20H7m-11 5h8" fill="none"/>',
  battery:'<rect x="-21" y="-13" width="39" height="26" rx="4" fill="#a8d8bb"/><path d="M18-6h5V6h-5M-15 0h9m9 0h10m-5-5v10" fill="none"/>',
  book:'<path d="M-22-17q12-3 22 5 10-8 22-5v33q-12-3-22 5-10-8-22-5z" fill="#c6b6f1"/><path d="M0-12v33" fill="none"/>',
  box:'<path d="m0-23 22 12v23L0 24l-22-12v-23z" fill="#d1c0f4"/><path d="M-22-11 0 1l22-12M0 1v23" fill="none"/>'
};
function sceneArt(s){
  const labels=(Array.isArray(s.labels)?s.labels:[]).slice(0,4).map(String);
  if(!labels.length)return '';
  const n=labels.length, width=340, gap=16, box=Math.min(142,(width-gap*(n-1))/n), start=(400-(box*n+gap*(n-1)))/2;
  let parts='';
  labels.forEach((label,i)=>{
    const x=start+i*(box+gap), cx=x+box/2, words=label.length>17?label.slice(0,16)+'…':label;
    parts+='<rect x="'+x+'" y="15" width="'+box+'" height="100" rx="12" fill="'+['#fff7df','#d9efe5','#ffe6db','#e3d9ff'][i]+'" stroke="#766497" stroke-width="1.5"/>';
    const glyph=glyphs[s.objects?.[i]]||glyphs.box;
    parts+='<g transform="translate('+cx+' 52) scale('+Math.min(1,box/65)+')" stroke="#514568" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'+glyph+'</g>';
    parts+='<text x="'+cx+'" y="103" font-size="'+(n>2?9:11)+'" text-anchor="middle" fill="#332a46">'+esc(words)+'</text>';
    if(i<n-1)parts+='<path d="M'+(x+box+2)+' 65h12m-5-4 5 4-5 4" stroke="#67548b" stroke-width="2" fill="none" stroke-linecap="round"/>';
  });
  return '<svg viewBox="0 0 400 130" role="img" aria-label="'+esc(labels.join(' then '))+'">'+parts+'</svg><p class="hint">'+esc(labels.join(' → '))+'</p>';
}
function scenesHtml(){
  const flags=(current.flags||[]).filter(f=>!f.resolved).map(f=>'<div class="notice"><strong>Possible side talk</strong><p>'+esc(f.text)+'</p><p class="hint">This was left out of the illustrated notes. Your transcript is unchanged.</p><div class="toolbar"><button class="secondary" data-flag="'+esc(f.id)+'" data-include="false">Remove from notes</button><button class="secondary" data-flag="'+esc(f.id)+'" data-include="true">Keep in notes</button></div></div>').join('');
  const cards=current.scenes.map((s,i)=>({s,i})).reverse().map(({s,i},position)=>{
    const visual=s.lines?s:LectureVisuals.build(s.explanation||'').scenes.find(v=>v.kind);
    const art=visual?LectureVisuals.draw(visual):'<div class="visual-review">This older note needs a new illustration. Generate notes to rebuild the storyboard.</div>';
    return '<article class="scene '+(position===0?'current-scene':'')+'"><span class="tag">'+(position===0?'Current scene':'Earlier scene '+(i+1))+'</span><h3>'+esc(s.heading)+'</h3>'+art+'<label class="field">Explanation<textarea class="scene-edit" data-scene="'+i+'" rows="3">'+esc(s.explanation)+'</textarea></label></article>';
  }).join('');
  return flags+(cards||'<p class="hint">A scene will appear as meaningful lecture content arrives. Add text or start the microphone.</p>');
}
function workspace(){return '<div class="row"><div><div class="eyebrow">NOTE-TAKING WORKSPACE</div><h1 class="page-title">Lecture session</h1></div><div class="toolbar"><button class="secondary" data-action="export">Export text</button><button class="secondary" data-action="save">'+icon('file')+' Save session</button></div></div>'+
  '<div class="toolbar capture-controls"><button class="primary" id="record" data-action="record">'+icon('mic')+' Start capture</button><button class="secondary" id="stop" data-action="stop" disabled>'+icon('stop')+' Stop</button></div>'+
  '<label class="field">Session title<input id="title" value="'+esc(current.title)+'"></label>'+
  '<div class="workspace-grid"><section class="panel"><h2>Live transcript</h2><div class="row"><span class="status" id="record-status">Not Started</span></div>'+
  '<label class="field">Note-taking mode<select id="mode"><option value="local" '+(current.mode==='local'?'selected':'')+'>On-device speech</option><option value="free" '+(!current.mode||current.mode==='free'?'selected':'')+'>Browser speech service</option><option value="openai" '+(current.mode==='openai'?'selected':'')+' '+(!configured?'disabled':'')+'>OpenAI API (paid)</option></select></label>'+
    (current.mode==='local'?'<label class="field">Audio source<select id="source"><option value="mic" '+(current.source!=='tab'?'selected':'')+'>Microphone / nearby speaker</option><option value="tab" '+(current.source==='tab'?'selected':'')+'>One shared browser tab (e.g. Meet)</option></select></label><p class="hint" id="source-help">'+(current.source==='tab'?'Click Start capture, then select the meeting tab in the browser dialog and check Share tab audio. This website cannot list or select tabs itself.':'Uses your microphone. To capture a meeting playing in another tab directly, choose One shared browser tab.')+'</p>':'')+
  (current.mode!=='openai'?'<label class="field">Speech language<select id="language"><option value="auto" '+(current.language==='auto'?'selected':'')+'>Auto detect / mixed</option><option value="en-IN" '+(current.language==='en-IN'?'selected':'')+'>English (India)</option><option value="hi-IN" '+(current.language==='hi-IN'?'selected':'')+'>Hindi (India)</option></select></label>'+
    (current.mode==='local'?'<p class="hint">The first start downloads a speech model. Audio is transcribed on this device. For a lecture playing on this computer, choose shared tab audio and enable Share tab audio. <a href="/speech-check.html" target="_blank" rel="noopener">Check speech engine</a>.</p>':'<p class="hint">Browser speech mode uses the microphone and may send audio to your browser’s speech service.</p>'):'')+
  '<p class="notice">Speech model and speaker hints can be changed in <button class="text-button" data-nav="settings">Settings</button>.</p>'+
  '<div class="notice" id="workspace-error" '+(lastError?'':'hidden')+'>'+esc(lastError)+'</div>'+
  '<p class="hint" id="capture-status" role="status"></p><label class="audio-meter" id="meter-label" hidden>Audio level <meter id="audio-level" min="0" max="1" value="0"></meter></label>'+
  (current.mode==='openai'?'<p class="hint">Speech is sent to OpenAI in short audio segments. API credits are required.</p>':'<p class="hint">Allow microphone access when prompted. You can also type or paste a transcript.</p>')+
  '<div id="clip-recovery">'+recoveryHtml()+'</div>'+
    (reviewEnabled(current)?reviewPanel():'')+
    '<p class="hint" id="interim" aria-live="polite"></p>' +
    '<button class="secondary" type="button" data-open-scientific>Subject vocabulary &amp; scientific review</button>'+
    '<details class="science-tools"><summary>Scientific formula lookup</summary><p class="hint">Search PubChem by compound name. Only the name you enter is sent to PubChem. Check the result against the lecture before adding it.</p><form id="formula-search"><label class="field">Compound name<input id="compound-name" maxlength="100" required placeholder="e.g. glucose"></label><button class="secondary" type="submit">Look up formula</button></form><div id="formula-results" aria-live="polite"></div><div id="formula-saved">'+referenceHtml(current)+'</div></details>'+
  '<div class="toolbar"><button class="primary" id="generate" data-action="generate">'+icon('spark')+(current.role==='teacher'?' Generate notes':' Review &amp; generate final notes')+'</button><a id="final-link" '+(current.finalSnapshot?'':'hidden')+' href="/notes.html?session='+encodeURIComponent(current.id)+'&amp;view=final" target="_blank" rel="noopener">Open final notes</a></div>'+
  '<label class="field">Personal notes<textarea id="personal" rows="5" placeholder="Add your own observations…">'+esc(current.personal)+'</textarea></label></section>'+
    '<section class="panel"><h2>Notes window</h2><p class="hint">Read the live storyboard in a separate window. Switch between flipbook and continuous views there.</p><div class="toolbar"><button class="primary" data-action="notes-window">'+icon('book')+' Open notes window</button><a href="/notes.html?session='+encodeURIComponent(current.id)+'&amp;live=1" target="_blank" rel="noopener">Open reader in a tab</a></div><p class="hint">Keep this lecture workspace open for the microphone. Notes update in the separate window as speech is recognized.</p><div id="live-preview"></div><label class="field">Accepted lecture notes<textarea id="transcript" class="accepted-notes" rows="12" '+(reviewEnabled(current)?'readonly':'')+' placeholder="Accepted teacher explanations appear here.">'+esc(current.transcript)+'</textarea></label><p class="hint">The box shows about 12 lines before scrolling.</p></section></div>'+
    MaterialsUI.workspace(current)+
    (current.role==='teacher'?teacherBoard():'');
}
function render(){
  const palette=page==='workspace'&&current?noteColor(current):page==='notes'?validColor(folders.find(f=>f.id===folderFilter)?.color):'amber';
  if(document.documentElement?.dataset)document.documentElement.dataset.palette=palette;
  $('#count').textContent=sessions.length;
  const names={home:'Overview',notes:'My Notes',teacher:'Teacher Studio',settings:'Settings',info:'User Manual',workspace:'Lecture session'};
  if($('#crumb'))$('#crumb').textContent=names[page];document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
  $('#content').innerHTML=page==='home'?home():page==='notes'?library():page==='teacher'?teacherStudio():page==='settings'?settingsPage():page==='info'?infoPage():workspace();
  if(page==='workspace')updateControls();
}
function updateControls(){
    if(!$('#record'))return;
  const engaged=!!(recorder||browserRec||localSpeech||listening);
  $('#record').innerHTML=icon('mic')+(localStarting?' Loading…':listening?' Pause':' '+(engaged?'Resume capture':'Start capture'));
  $('#record').disabled=localStarting;
  $('#record-status').textContent=localStarting?'Preparing':listening?'Listening':engaged?'Paused':'Not Started';
  $('#record-status').classList.toggle('listening',listening);$('#stop').disabled=!engaged||localStarting;
  for(const id of ['mode','language','source','speech-model','diarization'])if($('#'+id))$('#'+id).disabled=engaged||(id==='diarization'&&!diarizationAvailable);
  $('#generate').disabled=busy;
}
async function startMic(){
  if(current.role!=='teacher'&&!reviewEnabled(current)){
    ensureReview(current);current.previousDraft=structuredClone(current.scenes||[]);applyReview(current);render();
  }
  if(current.mode==='local'){await startLocal();return}
  if(current.mode!=='openai'){startBrowserSpeech();return}
  if(!configured){toast('OpenAI mode requires a configured local API key. Free local transcription is available.');return}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast('Microphone recording is unavailable in this browser. Use localhost in a current browser.');return}
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    listening=true;startSegment();updateControls();
  }catch(e){listening=false;toast('Microphone permission or device error: '+e.message);updateControls()}
}
function captureStatus(message){if($('#capture-status'))$('#capture-status').textContent=message}
async function startLocal(){
  if(localStarting)return;
  if(localSpeech){try{await localSpeech.resume();listening=true;updateControls()}catch(e){showError(e.message)}return}
  const session=current;localStarting=true;showError('');updateControls();
  const segmentsByChunk=new Map(),hintsByChunk=new Map();
  const attach=id=>{
    const segment=segmentsByChunk.get(id),result=hintsByChunk.get(id);if(!segment||!result)return;
    const index=session.reviewSegments?.findIndex(s=>s.id===segment.id)??-1;
    if(index>=0&&segment.awaitingSpeaker){
      const aligned=SpeakerClusters.align(segment.chunks,result.windows);
      const voices=[...new Set(result.windows.map(w=>w.speaker).filter(v=>v!==null))];
      const uncertain=!!result.error||result.windows.some(w=>w.uncertain)||!voices.length;
      const normalize=t=>String(t).toLowerCase().replace(/[\s\p{P}]/gu,'');
      const canSplit=aligned.length>1&&normalize(aligned.map(a=>a.text).join(''))===normalize(segment.text);
      const parts=(voices.length>1||uncertain)&&canSplit?aligned.map(a=>({text:a.text.trim(),speaker:a.speaker,uncertain:a.uncertain})).filter(a=>a.text):
        [{text:segment.text,speaker:voices.length===1?voices[0]:null,uncertain:uncertain||voices.length>1}];
      const replacement=parts.map(p=>({...LectureReview.segment(p.text),speaker:p.speaker,uncertain:p.uncertain,role:suggestedRole(session,p.text,p.speaker,p.uncertain),auto:true}));
      session.reviewSegments.splice(index,1,...replacement);applyReview(session);
    }
    segmentsByChunk.delete(id);hintsByChunk.delete(id);
  };
  const capture=new LocalSpeech({
    diarize:!!(session.diarization&&diarizationAvailable&&session.role!=='teacher'),
    onSpeaker:(id,hints,error,label)=>{
      if(error)captureStatus('Voice matching unavailable. Review unlabelled speech; transcription continues.');
      hintsByChunk.set(id,{windows:hints||[],error,label});attach(id);
    },
    onStatus:captureStatus,
    onLevel:level=>{if($('#audio-level'))$('#audio-level').value=Math.min(1,level*5)},
    onText:(text,id,chunks)=>{
      if(session.role==='teacher'){
        const command=TeacherTools.command(text);
        if(command){(session.board||=[]).push(command);session.approved=false;save(session);if(current===session&&$('#teacher-board'))$('#teacher-board').outerHTML=teacherBoard();return}
      }
      if(session.role==='teacher')session.approved=false;
      const segment=receiveSpeech(session,text);
      if(segment&&session.diarization&&diarizationAvailable){
        segment.awaitingSpeaker=true;segment.chunks=chunks||[];segmentsByChunk.set(id,segment);attach(id);
      }else if(segment){segment.role=suggestedRole(session,text,null);segment.auto=true;applyReview(session)}
    },
    onError:message=>showError(message),
    onEnded:()=>{if(localSpeech===capture)stopLocal()}
  });
  localSpeech=capture;
  try{
      await capture.start(session.source||'mic',session.language||'auto',session.speechModel||'base');
    listening=true;if($('#meter-label'))$('#meter-label').hidden=false;
  }catch(e){
    localSpeech=null;listening=false;
    showError(e.name==='NotAllowedError'?'Audio permission was denied or sharing was cancelled. Try Start capture again.':e.message);
    captureStatus('Capture did not start.');
  }finally{localStarting=false;updateControls()}
}
async function stopLocal(){
  const capture=localSpeech;if(!capture)return;
  listening=false;localStarting=true;updateControls();captureStatus('Finishing pending transcription…');
  await capture.stop();localSpeech=null;localStarting=false;
  if($('#meter-label'))$('#meter-label').hidden=true;
  captureStatus('Capture stopped. Notes are saved in this browser.');save();updateControls();
}
function startBrowserSpeech(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech){showError('Browser speech recognition is unavailable. Try a current Chrome or Edge browser, or type the transcript.');return}
  const session=current, r=new Speech();browserRec=r;speechFailed=false;
    r.lang=session.language==='hi-IN'?'hi-IN':'en-IN';r.continuous=true;r.interimResults=true;
  r.onresult=e=>{
    if(browserRec!==r)return;
    let interim='',finalText='';
    for(let i=e.resultIndex;i<e.results.length;i++){
      if(e.results[i].isFinal)finalText+=e.results[i][0].transcript+' ';
      else interim+=e.results[i][0].transcript;
    }
    r.pendingText=interim;
    if($('#interim'))$('#interim').textContent=!reviewEnabled(session)&&interim?'Hearing: '+interim:'';
    if(!reviewEnabled(session)&&$('#live-preview')){
      const preview=interim.trim()?LectureVisuals.build(session.transcript+' '+interim,[],session.flagDecisions||{}).scenes.at(-1):null;
      notesChannel?.postMessage({type:'preview',sessionId:session.id,scene:preview||null});
    }
    if(finalText.trim()){
      receiveSpeech(session,finalText);
    }
  };
  r.onerror=e=>{
    if(browserRec!==r||e.error==='aborted')return;
    if(e.error==='no-speech')return;
    speechFailed=true;listening=false;
    showError('Browser speech recognition: '+e.error+'. Check microphone permission and browser speech service availability.');
    updateControls();
  };
  r.onend=()=>{
    if(browserRec!==r)return;
    if(listening&&!speechFailed){
      try{r.start()}catch{listening=false;updateControls();showError('Speech recognition stopped. Press Resume microphone to try again.')}
    }
  };
  try{listening=true;showError('');r.start();updateControls()}
  catch(e){listening=false;browserRec=null;showError('Could not start speech recognition: '+e.message);updateControls()}
}
function startSegment(){
  if(!listening||!stream)return;
  const session=current;
  const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  const r=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);recorder=r;let chunks=[];
  let finishSegment;segmentDone=new Promise(resolve=>finishSegment=resolve);
  r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  r.onstop=()=>{
    const blob=new Blob(chunks,{type:r.mimeType||'audio/webm'});
    if(blob.size>1000)queue=queue.then(async()=>{
      const res=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':blob.type},body:blob});
      const data=await res.json();if(!res.ok)throw Error(data.error);
      showError('');
      if(data.text)receiveSpeech(session,data.text);
    }).catch(e=>{failedClips.push(blob);if($('#clip-recovery'))$('#clip-recovery').innerHTML=recoveryHtml();showError('Transcription failed: '+e.message);toast('Transcription failed. See the message in the workspace.')});
    finishSegment();if(listening&&stream)startSegment();
  };
  r.start();timer=setTimeout(()=>{if(r.state==='recording')r.stop()},10000);
}
function pauseMic(){listening=false;clearTimeout(timer);if(browserRec){const r=browserRec;browserRec=null;try{r.stop()}catch{}browserRec=r;if($('#interim'))$('#interim').textContent='';if($('#live-preview'))$('#live-preview').innerHTML='';notesChannel?.postMessage({type:'preview',sessionId:current.id,scene:null})}if(recorder?.state==='recording')recorder.stop();if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}updateControls()}
async function stopMic(){const session=current;pauseMic();if(browserRec?.pendingText?.trim())receiveSpeech(session,browserRec.pendingText);browserRec=null;recorder=null;updateControls();await segmentDone;await queue;save(session);toast('Recording stopped. Transcript saved.')}
let noteTimer;
function scheduleNotes(session){clearTimeout(noteTimer);noteTimer=setTimeout(()=>generate(session,true),450)}
function localScenes(transcript){
  const vocabulary=[
    ['evaporates','water'],['evaporation','water'],['vapor','cloud'],['vapour','cloud'],['cloud','cloud'],
    ['rain','water'],['water','water'],['sun','sun'],['plant','plant'],['leaf','plant'],
    ['light','sun'],['battery','battery'],['bulb','bulb'],['book','book'],['student','person'],['teacher','person'],
    ['पानी','water'],['जल','water'],['सूर्य','sun'],['पौधे','plant'],['बादल','cloud'],['बारिश','water']
  ];
  return transcript.split(/(?<=[.!?।])\s+|\n+/).map(x=>x.trim()).filter(Boolean).slice(0,12).map((line,i)=>{
    const lower=line.toLowerCase();
    let matches=vocabulary.filter(([word])=>lower.includes(word)).sort((a,b)=>lower.indexOf(a[0])-lower.indexOf(b[0])).slice(0,4);
    if(matches.length<2){
      const words=line.match(/[\p{L}\p{M}]{4,}/gu)||[];
      for(const word of words){if(!matches.some(([w])=>w.toLowerCase()===word.toLowerCase()))matches.push([word,'box']);if(matches.length>=2)break}
    }
    if(matches.length<2)matches.push(['Point '+(i+1),'box']);
    return {heading:matches[0][0].replace(/^./,c=>c.toUpperCase()),explanation:line,visualType:'flow',
      labels:matches.map(x=>x[0]),objects:matches.map(x=>x[1])};
  });
}
async function generate(session=current,auto=false){
  if(!session?.transcript.trim()){if(session&&session.mode!=='openai'){session.scenes=[];session.flags=[];save(session);if(session===current&&page==='workspace'&&$('#scenes'))$('#scenes').innerHTML=scenesHtml()}if(!auto)toast('Add a transcript first.');return}
  if(auto&&session.edited&&session.mode==='openai')return;
  if(busy){if(auto)scheduleNotes(session);return}
  if(!auto&&session.edited&&!confirm('Replace the edited illustrated notes with newly generated notes?'))return;
  busy=true;updateControls();
  try{
    let result;
    if(session.mode==='openai'&&configured){
      const res=await fetch('/api/notes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript:session.transcript})});
      result=await res.json();if(!res.ok)throw Error(result.error);
    }else{
      const built=LectureVisuals.build(session.transcript,session.scenes,session.flagDecisions||{});
      result={title:session.title,scenes:LectureCondense.scenes(session.transcript,session.scenes,session.reviewSegments||[]),flags:built.flags};
    }
    if(!Array.isArray(result.scenes))throw Error('Invalid notes response');
    if(auto&&session.edited&&session.mode==='openai')return;
    session.scenes=session.mode==='openai'?result.scenes.slice(0,8):result.scenes;
    session.flags=result.flags||[];if(session.mode==='openai')session.edited=false;
    if(session.title==='Untitled lecture'&&result.title)session.title=result.title;
    if(session===current&&page==='workspace'){
      if($('#scenes')&&!document.activeElement?.matches?.('.scene-edit'))$('#scenes').innerHTML=scenesHtml();
      if($('#title'))$('#title').value=session.title
    }
    save(session);if(!auto)toast(session.mode==='openai'?'Illustrated notes generated.':'Free local notes generated.');
  }catch(e){showError('Notes generation failed: '+e.message);toast('Notes generation failed. See the message in the workspace.')}finally{busy=false;updateControls()}
}
const demo={
  title:'The water cycle',sample:true,
  transcript:'The sun warms water in lakes and oceans. Water evaporates into vapor and rises. As vapor cools it condenses into clouds. When droplets grow heavy, precipitation falls. Water collects in rivers and returns to the ocean.',
  scenes:[
    {heading:'Evaporation',explanation:'The sun warms surface water. Water changes into vapor and rises.',labels:['Sun','Surface water','Vapor'],objects:['sun','water','cloud']},
    {heading:'Condensation',explanation:'As water vapor cools, it condenses into droplets that form clouds.',labels:['Water vapor','Clouds'],objects:['water','cloud']},
    {heading:'Precipitation and collection',explanation:'Heavy droplets fall as precipitation. Water collects in rivers and returns to the ocean.',labels:['Rain','Rivers','Ocean'],objects:['water','water','water']}
  ]
};
function openSession(session,trigger){
  if(recorder||browserRec||localSpeech||listening){toast('Stop audio capture first.');return}
  const open=()=>{
    lastError='';current=session;page='workspace';render();
    if(!session.isFinalNote&&session.mode!=='openai'&&!session.edited&&session.transcript&&!session.scenes.some(s=>s.conceptKey))generate(session,true);
  };
  if(globalThis.NoteTransitions)NoteTransitions.open(open,trigger);else open();
}
function exportSession(){
  const s=current;
  const review=read('lpn-formula-review-'+s.id,{});
  const confirmed=Object.entries(review).filter(([,v])=>v==='confirmed').map(([k])=>{try{return JSON.parse(decodeURIComponent(k))[1]}catch{return ''}}).filter(Boolean);
  const refs=(s.formulaReferences||[]).map(r=>r.title+' · '+r.formula+' https://pubchem.ncbi.nlm.nih.gov/compound/'+r.cid);
  const text='# '+s.title+'\n\n## Transcript\n\n'+s.transcript+'\n\n## Illustrated notes\n\n'+s.scenes.map(x=>'### '+x.heading+'\n\n'+x.explanation+'\n\n'+(x.labels||[]).join(' → ')).join('\n\n')+
    (confirmed.length?'\n\n## Confirmed formula suggestions\n\n'+confirmed.join('\n'):'')+(refs.length?'\n\n## Scientific references\n\n'+refs.join('\n'):'')+'\n\n## Personal notes\n\n'+s.personal;
  const url=URL.createObjectURL(new Blob([text],{type:'text/markdown'}));
  const a=document.createElement('a');a.href=url;a.download=(s.title.replace(/[^a-z0-9_-]+/gi,'-')||'lecture')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function recoveryHtml(){return failedClips.length?'<div class="notice">'+failedClips.length+' audio segment(s) could not be transcribed. Keep this tab open until downloaded. <button class="secondary" data-action="recover">Download audio</button></div>':''}
function downloadClips(){
  for(const [i,blob] of failedClips.entries()){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='lecture-segment-'+(i+1)+(blob.type.includes('mp4')?'.m4a':'.webm');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  failedClips=[];if($('#clip-recovery'))$('#clip-recovery').innerHTML='';
}
function moveLibraryNote(id,destination){
  const note=sessions.find(s=>s.id===id);
  if(!note||(destination!=='unfiled'&&!folders.some(f=>f.id===destination)))return false;
  const previous=note.folderId;
  if(destination==='unfiled')delete note.folderId;else note.folderId=destination;
  if(!persist()){if(previous)note.folderId=previous;else delete note.folderId;return false}
  toast('Moved to '+(folders.find(f=>f.id===destination)?.name||'Unsorted')+'.');
  render();return true;
}
document.addEventListener('click',async e=>{
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.folderFilter){folderFilter=el.dataset.folderFilter;libraryView='all';render();return}
  if(el.dataset.moveNote){
    const note=sessions.find(s=>s.id===el.dataset.moveNote);if(!note)return;
    movingNote=note.id;$('#move-title').textContent=note.title;
    $('#move-destination').innerHTML='<option value="unfiled">Unsorted</option>'+folders.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('');
    $('#move-destination').value=note.folderId||'unfiled';
    $('#move-dialog').showModal();return;
  }
  if(el.dataset.colorNote){
    const note=sessions.find(s=>s.id===el.dataset.colorNote);if(!note)return;
    coloringNote=note.id;$('#note-color').innerHTML=paletteOptions(true);
    $('#note-color').value=note.color||'';$('#color-dialog').showModal();return;
  }
  if(el.id==='color-cancel'){$('#color-dialog').close();coloringNote=null;return}
  if(el.id==='move-cancel'){$('#move-dialog').close();movingNote=null;return}
  if(el.hasAttribute('data-folder-new')||el.dataset.folderEdit){
    editingFolder=el.dataset.folderEdit||null;
    const folder=folders.find(f=>f.id===editingFolder);
    $('#folder-title').textContent=folder?'Edit folder':'New folder';
    $('#folder-name').value=folder?.name||'';$('#folder-error').textContent='';
    $('#folder-color').innerHTML=paletteOptions();$('#folder-color').value=validColor(folder?.color);
    $('#folder-dialog').showModal();return;
  }
  if(el.id==='folder-cancel'){$('#folder-dialog').close();return}
  if(el.dataset.folderRemove){
    const id=el.dataset.folderRemove;
    if(!confirm('Remove this folder? Its notes will remain in Unfiled.'))return;
    const previous=folders,affected=sessions.filter(s=>s.folderId===id);
    affected.forEach(s=>delete s.folderId);
    if(!persist()){affected.forEach(s=>s.folderId=id);return}
    folders=folders.filter(f=>f.id!==id);
    try{localStorage.setItem('lpn-folders-v1',JSON.stringify(folders))}
    catch{folders=previous;affected.forEach(s=>s.folderId=id);persist();toast('Could not remove the folder.');return}
    folderFilter='all';render();return;
  }
  if(el.dataset.groupFill&&reviewEnabled(current)){
    for(const select of el.closest('.review-details').querySelectorAll('[data-group-selection]'))groupChoices.set(select.dataset.groupSelection,el.dataset.groupFill);
    refreshReviewPanel(true);return;
  }
  if(el.dataset.groupApply&&reviewEnabled(current)){
    let ids=[];try{ids=JSON.parse(decodeURIComponent(el.dataset.groupApply))}catch{}
    let changed=0;
    for(const role of ['teacher','student']){
      const selected=ids.filter(id=>groupChoices.get(id)===role);
      changed+=LectureReview.decide(current.reviewSegments,selected,role);
      selected.forEach(id=>groupChoices.delete(id));
    }
    if(changed)applyReview(current);else toast('Choose at least one passage first.');return;
  }
  if(el.dataset.groupRole&&reviewEnabled(current)){
    let ids=[];try{ids=JSON.parse(decodeURIComponent(el.dataset.groupIds))}catch{}
    if(LectureReview.decide(current.reviewSegments,ids,el.dataset.groupRole))applyReview(current);return;
  }
  if(el.dataset.reviewNav!==undefined&&reviewEnabled(current)){
    reviewGroupIndex+=Number(el.dataset.reviewNav);refreshReviewPanel(true);return;
  }
  if(el.dataset.finalNav!==undefined&&reviewDraft){
    finalPage+=Number(el.dataset.finalNav);$('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();return;
  }
  if(el.hasAttribute('data-final-filter')&&reviewDraft){
    finalReviewAll=!finalReviewAll;finalPage=0;$('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();return;
  }
  if(el.dataset.finalChoice&&reviewDraft){
    const s=reviewDraft.find(s=>s.id===el.dataset.passageId);
    if(!s||!['teacher','student'].includes(el.dataset.finalChoice))return;
    s.role=el.dataset.finalChoice;s.auto=false;
    const card=el.closest('.final-passage');
    if(card){
      card.dataset.role=s.role;
      card.querySelector('.passage-status').textContent=s.role==='teacher'?'Kept':'Excluded';
      card.querySelectorAll('[data-final-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.finalChoice===s.role)));
    }
    refreshFinalSummary();updateFinalPending();return;
  }
  if(el.dataset.finalBulk&&reviewDraft&&['teacher','student'].includes(el.dataset.finalBulk)){
    const visible=reviewDraft.slice(finalPage*15,(finalPage+1)*15);
    LectureReview.decide(visible,visible.map(s=>s.id),el.dataset.finalBulk);
    $('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();return;
  }
  if(el.dataset.liveRole&&reviewEnabled(current)){
    const s=current.reviewSegments.find(s=>s.id===el.dataset.segment);if(!s)return;
    s.role=el.dataset.liveRole;s.auto=false;applyReview(current);return;
  }
  if(el.dataset.splitLive&&reviewEnabled(current)){
    const i=current.reviewSegments.findIndex(s=>s.id===el.dataset.splitLive);
    const area=el.closest('.review-item')?.querySelector('textarea');
    if(i<0||!area)return;
    const parts=LectureReview.split(current.reviewSegments[i],area.selectionStart);
    if(!parts){toast('Place the cursor between two parts of the passage.');return}
    current.reviewSegments.splice(i,1,...parts);save();refreshReviewPanel(true);return;
  }
  if(el.dataset.splitFinal&&reviewDraft){
    const i=reviewDraft.findIndex(s=>s.id===el.dataset.splitFinal),area=el.closest('.review-item')?.querySelector('textarea');
    if(i<0||!area)return;
    const parts=LectureReview.split(reviewDraft[i],area.selectionStart);
    if(!parts){toast('Place the cursor between two parts of the passage.');return}
    reviewDraft.splice(i,1,...parts);finalReviewIds.push(...parts.map(p=>p.id));refreshFinalSummary();$('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();return;
  }
  if(el.dataset.excludeSelection&&reviewDraft){
    const i=reviewDraft.findIndex(s=>s.id===el.dataset.excludeSelection),area=el.closest('.review-item')?.querySelector('textarea');
    if(i<0||!area)return;
    const parts=LectureReview.excludeSelection(reviewDraft[i],area.selectionStart,area.selectionEnd);
    if(!parts){toast('Highlight the words to exclude first.');return}
    reviewDraft.splice(i,1,...parts);finalReviewIds.push(...parts.map(p=>p.id));refreshFinalSummary();$('#final-review-content').innerHTML=finalReviewHtml();updateFinalPending();return;
  }
  if(el.dataset.reviewQuestion!==undefined&&current?.role==='teacher'){
    current.questions[Number(el.dataset.reviewQuestion)].status='Reviewed';save();$('#teacher-board').outerHTML=teacherBoard();return;
  }
  if(el.dataset.nav){nav(el.dataset.nav);return}
  if(el.dataset.flag){
    current.flagDecisions??={};current.flagDecisions[el.dataset.flag]=el.dataset.include==='true';
    await generate(current,true);return;
  }
  if(el.dataset.open){const s=sessions.find(x=>x.id===el.dataset.open);if(s)openSession(s,el);return}
  if(el.dataset.rename){
    const s=sessions.find(x=>x.id===el.dataset.rename);if(!s)return;
    const name=prompt('Session title',s.title);if(name?.trim()){s.title=name.trim();save(s);render()}return;
  }
  if(el.dataset.delete){
    const s=sessions.find(x=>x.id===el.dataset.delete);if(s&&confirm('Permanently delete "'+s.title+'"?')){sessions=sessions.filter(x=>x.id!==s.id);persist();render()}return;
  }
  switch(el.dataset.action){
    case 'new-teacher':current={...newSession(),role:'teacher',board:[],questions:[]};page='workspace';save();render();break;
    case 'board-text':(current.board||=[]).push({type:'text',text:''});current.approved=false;save();$('#teacher-board').outerHTML=teacherBoard();break;
    case 'board-table':{
      const rows=Number($('#board-rows').value),columns=Number($('#board-cols').value);
      if(!Number.isInteger(rows)||!Number.isInteger(columns)||rows<1||columns<1||rows>12||columns>12){toast('Use 1 to 12 rows and columns.');break}
      (current.board||=[]).push({type:'table',rows,columns});current.approved=false;save();$('#teacher-board').outerHTML=teacherBoard();break;
    }
    case 'approve-board':
      current.approved=true;current.approvedAt=new Date().toISOString();
      current.approvedSnapshot=structuredClone({title:current.title,scenes:current.scenes,board:current.board||[],formulaReferences:current.formulaReferences||[]});
      save();$('#teacher-board').outerHTML=teacherBoard();toast('Local notes approved for student preview.');break;
    case 'student-preview':{
      save();window.open('/notes.html?session='+encodeURIComponent(current.id)+'&view=student','lpn-student-'+current.id,'popup,width=960,height=760');break;
    }
    case 'new':if(recorder||browserRec||localSpeech||listening)return;lastError='';current=newSession();page='workspace';render();break;
    case 'example':current={...newSession(),...structuredClone(demo)};delete current.reviewSegments;page='workspace';await generate(current,true);save();render();break;
    case 'save':save();toast('Session saved on this browser.');break;
    case 'export':exportSession();break;
    case 'notes-window':{
      save();const url='/notes.html?session='+encodeURIComponent(current.id)+'&live=1'+(current.role==='teacher'?'&view=teacher':'');
      const win=window.open(url,'lpn-notes-'+current.id,'popup,width=960,height=760');
      if(!win){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.textContent='Open notes in a new tab';$('#live-preview').replaceChildren(link);toast('Popup blocked. Use the new-tab link.')}
      break;
    }
    case 'recover':downloadClips();break;
    case 'record':
      if(localSpeech&&listening){listening=false;await localSpeech.pause();updateControls()}
      else if(listening)pauseMic();else await startMic();break;
    case 'stop':if(localSpeech)await stopLocal();else await stopMic();break;
    case 'add-review-text':{
      const text=$('#review-input').value.trim();if(!text)return;
      current.reviewSegments.push(LectureReview.segment(text));save();$('#review-input').value='';refreshReviewPanel(true);break;
    }
    case 'confirm-final':generateFinal();break;
    case 'refresh-summary':
      if(summaryEdited&&!confirm('Replace your edited summary with a new one from the kept passages?'))break;
      summaryEdited=false;refreshFinalSummary();break;
    case 'cancel-final':if(!finalGenerating){reviewDraft=null;$('#final-review').close()}break;
    case 'generate':if(current.role==='teacher')await generate();else openFinalReview();break;
  }
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.finalText&&reviewDraft){
    const s=reviewDraft.find(s=>s.id===el.dataset.finalText);if(s)s.text=el.value;refreshFinalSummary();updateFinalPending();return;
  }
  if(el.dataset.liveText&&reviewEnabled(current)){
    const s=current.reviewSegments.find(s=>s.id===el.dataset.liveText);if(s){s.text=el.value;save()}return;
  }
  if(page==='workspace'&&current?.role==='teacher'&&el.dataset.boardText!==undefined){current.board[Number(el.dataset.boardText)].text=el.value;current.approved=false;save();return}
  if(page==='workspace'&&current?.role==='teacher'&&el.dataset.boardCell!==undefined){
    const [i,r,c]=el.dataset.boardCell.split(',').map(Number),b=current.board[i];b.cells||=[];b.cells[r]||=[];b.cells[r][c]=el.value;current.approved=false;save();return;
  }
  if(page==='workspace'&&current){
    if(el.id==='title')current.title=el.value||'Untitled lecture';
    else if(el.id==='transcript'){current.transcript=el.value;if(current.mode!=='openai')scheduleNotes(current)}
    else if(el.id==='personal')current.personal=el.value;
    else if(el.dataset.scene!==undefined){const s=current.scenes[Number(el.dataset.scene)];s.explanation=el.value;s.edited=true;current.edited=true}
    else return;
    save();
  }
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='library-filter'){libraryView=['all','folders','notes','unfiled'].includes(el.value)?el.value:'all';folderFilter='all';render();return}
  if(el.dataset.noteFolder){
    const s=sessions.find(x=>x.id===el.dataset.noteFolder);if(!s)return;
    const previous=s.folderId;
    if(el.value==='unfiled')delete s.folderId;
    else if(folders.some(f=>f.id===el.value))s.folderId=el.value;
    else return;
    if(!persist()){if(previous)s.folderId=previous;else delete s.folderId;return}
    render();return;
  }
  if(el.dataset.groupSelection){groupChoices.set(el.dataset.groupSelection,el.value);return}
  if(el.id==='review-limit'&&reviewEnabled(current)){
    current.reviewWordLimit=[80,180,300].includes(Number(el.value))?Number(el.value):180;reviewGroupIndex=0;save();refreshReviewPanel(true);return;
  }
  if(el.dataset.finalRole&&reviewDraft){
    const s=reviewDraft.find(s=>s.id===el.dataset.finalRole);if(s)s.role=el.value;updateFinalPending();return;
  }
  if(el.id==='question-filter'&&current?.role==='teacher'){questionFilter=el.value;$('#teacher-board').outerHTML=teacherBoard();return}
  if(el.id==='teacher-material'&&current?.role==='teacher'){
    const file=el.files[0],session=current;if(!file)return;
    if(file.size>100000){toast('Choose a text file under 100 KB.');return}
    file.text().then(text=>{session.material={name:file.name,text};save(session);if(current===session&&$('#teacher-board'))$('#teacher-board').outerHTML=teacherBoard()}).catch(()=>toast('Could not read the file.'));return;
  }
  if(page==='workspace'&&current&&el.id==='mode'&&!recorder&&!browserRec&&!localSpeech&&!listening){
    current.mode=el.value;if(current.mode==='local')current.language='auto';showError('');save();render();return;
  }
  if(page==='workspace'&&current&&el.id==='source'&&!recorder&&!browserRec&&!localSpeech&&!listening){current.source=el.value;save();if($('#source-help'))$('#source-help').textContent=el.value==='tab'?'Click Start capture, then select the meeting tab in the browser dialog and check Share tab audio. This website cannot list or select tabs itself.':'Uses your microphone. To capture a meeting playing in another tab directly, choose One shared browser tab.';return}
  if(page==='workspace'&&current&&el.id==='diarization'&&!localSpeech&&!listening){current.diarization=el.checked&&diarizationAvailable;save();return}
    if(page==='workspace'&&current&&el.id==='speech-model'&&!recorder&&!browserRec&&!localSpeech&&!listening){current.speechModel=el.value;save();return}
  if(page==='workspace'&&current&&el.id==='language'&&!recorder&&!browserRec&&!localSpeech&&!listening){
    current.language=el.value;save();return;
  }
});
document.addEventListener('submit',e=>{
  if(e.target.id==='color-form'){
    e.preventDefault();const note=sessions.find(s=>s.id===coloringNote);if(!note)return;
    const previous=note.color,value=$('#note-color').value;
    if(value)note.color=validColor(value);else delete note.color;
    if(!persist()){if(previous)note.color=previous;else delete note.color;return}
    $('#color-dialog').close();coloringNote=null;render();return;
  }
  if(e.target.id==='move-form'){
    e.preventDefault();if(moveLibraryNote(movingNote,$('#move-destination').value)){$('#move-dialog').close();movingNote=null}return;
  }
  if(e.target.id!=='folder-form')return;
  e.preventDefault();const name=$('#folder-name').value.trim();
  if(!name||folders.some(f=>f.id!==editingFolder&&f.name.toLowerCase()===name.toLowerCase())){
    $('#folder-error').textContent='Enter a unique folder name.';return;
  }
  const color=validColor($('#folder-color').value);
  const next=editingFolder?folders.map(f=>f.id===editingFolder?{...f,name,color}:f):[...folders,{id:crypto.randomUUID(),name,color}];
  try{localStorage.setItem('lpn-folders-v1',JSON.stringify(next))}
  catch{$('#folder-error').textContent='Storage is full. Folder was not saved.';return}
  folders=next;if(!editingFolder){folderFilter='all';libraryView='all'}
  $('#folder-dialog').close();render();
});
document.addEventListener('click',e=>{
  const selected=e.target.closest('.note-menu');
  document.querySelectorAll('.note-menu[open]').forEach(menu=>{if(menu!==selected)menu.open=false});
},true);
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  document.querySelectorAll('.note-menu[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary')?.focus()});
});
document.addEventListener('dragstart',e=>{
  const row=e.target.closest('[data-drag-note]');if(!row)return;
  if(pointerDrag){
    pointerDrag.ghost?.remove();pointerDrag.target?.classList.remove('drop-ready');
    pointerDrag.row.classList.remove('dragging');pointerDrag=null;
  }
  draggedNote=row.dataset.dragNote;e.dataTransfer.effectAllowed='move';
  e.dataTransfer.setData('text/plain',draggedNote);row.classList.add('dragging');
});
document.addEventListener('dragover',e=>{
  const target=e.target.closest('[data-drop-folder]');if(!target||!draggedNote)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';target.classList.add('drop-ready');
});
document.addEventListener('dragleave',e=>{
  const target=e.target.closest('[data-drop-folder]');
  if(target&&!target.contains(e.relatedTarget))target.classList.remove('drop-ready');
});
document.addEventListener('drop',e=>{
  const target=e.target.closest('[data-drop-folder]');if(!target||!draggedNote)return;
  e.preventDefault();target.classList.remove('drop-ready');
  const id=draggedNote;draggedNote=null;moveLibraryNote(id,target.dataset.dropFolder);
});
document.addEventListener('dragend',()=>{
  draggedNote=null;document.querySelectorAll('.dragging,.drop-ready').forEach(el=>el.classList.remove('dragging','drop-ready'));
});
// Pointer dragging also supports touch and browsers that do not start HTML drag events.
document.addEventListener('pointerdown',e=>{
  const row=e.target.closest('[data-drag-note]');
  if(!row||e.button!==0||e.target.closest('.note-menu'))return;
  if(e.pointerType==='touch'&&!e.target.closest('.drag-handle'))return;
  pointerDrag={row,id:row.dataset.dragNote,pointer:e.pointerId,x:e.clientX,y:e.clientY,ghost:null,target:null};
});
document.addEventListener('pointermove',e=>{
  const d=pointerDrag;if(!d||e.pointerId!==d.pointer)return;
  if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<7)return;
  if(!d.ghost){
    d.ghost=document.createElement('div');d.ghost.className='drag-ghost';
    d.ghost.textContent=sessions.find(s=>s.id===d.id)?.title||'Note';
    document.body.append(d.ghost);d.row.classList.add('dragging');
    d.row.setPointerCapture?.(e.pointerId);
  }
  e.preventDefault();d.ghost.style.left=e.clientX+14+'px';d.ghost.style.top=e.clientY+14+'px';
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop-folder]')||null;
  if(target!==d.target){d.target?.classList.remove('drop-ready');target?.classList.add('drop-ready');d.target=target}
},{passive:false});
function finishPointerDrag(e,cancel=false){
  const d=pointerDrag;if(!d||e.pointerId!==d.pointer)return;
  pointerDrag=null;
  if(!d.ghost)return;
  const destination=d.target?.dataset.dropFolder;
  d.ghost.remove();d.row.classList.remove('dragging');d.target?.classList.remove('drop-ready');
  if(d.row.hasPointerCapture?.(e.pointerId))d.row.releasePointerCapture(e.pointerId);
  suppressDragClick=true;setTimeout(()=>{suppressDragClick=false},0);
  if(!cancel&&destination)moveLibraryNote(d.id,destination);
}
document.addEventListener('pointerup',e=>finishPointerDrag(e));
document.addEventListener('pointercancel',e=>finishPointerDrag(e,true));
document.addEventListener('click',e=>{
  if(suppressDragClick){e.preventDefault();e.stopImmediatePropagation();suppressDragClick=false}
},true);
window.addEventListener('beforeunload',e=>{if(listening||localSpeech||busy){e.preventDefault();e.returnValue=''}});
document.addEventListener('close',e=>{if(e.target.id==='final-review')reviewDraft=null},true);
document.addEventListener('cancel',e=>{if(e.target.id==='final-review'&&finalGenerating)e.preventDefault()},true);
document.addEventListener('focusout',e=>{
  if(e.target.matches?.('[data-live-text],#review-input,[data-group-selection]')&&!e.relatedTarget?.closest?.('#speech-review'))setTimeout(()=>refreshReviewPanel(),0);
});
window.addEventListener('storage',e=>{
  if(e.key==='lpn-folders-v1'){folders=read('lpn-folders-v1',[]);if(!Array.isArray(folders))folders=[];if(page==='notes')render();return}
  if(e.key==='lpn-sessions'&&page==='notes'){sessions=read('lpn-sessions',[]);render();return}
  if(e.key!=='lpn-sessions'||!current)return;
  const incoming=read('lpn-sessions',[]).find(s=>s.id===current.id);
  if(!incoming)return;
  current.deletedPageKeys=incoming.deletedPageKeys||[];
  current.customPages=incoming.customPages||[];
  current.pageImages=incoming.pageImages||{};
  if(incoming.finalSnapshot)current.finalSnapshot=incoming.finalSnapshot;
  if(current.role==='teacher'){
    current.questions=incoming.questions||[];
    if($('#teacher-board')&&!document.activeElement?.matches?.('[data-board-text],[data-board-cell],input,select,textarea'))$('#teacher-board').outerHTML=teacherBoard();
  }
  for(const [i,scene] of current.scenes.entries()){
    const edited=incoming.scenes.find(s=>s.id&&s.id===scene.id&&s.edited)||(!scene.id&&incoming.scenes[i]?.edited?incoming.scenes[i]:null);
    if(edited){scene.explanation=edited.explanation;scene.edited=true;current.edited=true}
  }
});
render();
document.addEventListener('change',e=>{
  const name=e.target.dataset.speakerName,role=e.target.dataset.speakerRole;
  if(current&&(name!==undefined||role!==undefined)){
    const id=Number(name??role);current.speakerProfiles||={};const p=current.speakerProfiles[id]||={};
    if(name!==undefined)p.name=e.target.value.trim();else p.role=e.target.value;
    if(role!==undefined){for(const s of current.reviewSegments||[])if(s.speaker===id&&s.auto)s.role=suggestedRole(current,s.text,id,s.uncertain);applyReview(current)}
    else save(current);
  }
  if(e.target.id!=='include-summary')return;
  summaryEnabled=e.target.checked;
  if(summaryEnabled)refreshFinalSummary();
  if($('#summary-options'))$('#summary-options').hidden=!summaryEnabled;
});
document.addEventListener('input',e=>{if(e.target.id==='summary-draft'){summaryDraft=e.target.value;summaryEdited=true}});
fetch('/api/status').then(r=>r.json()).then(data=>{
  configured=!!data.configured;
  installedSpeakerModels=Array.isArray(data.speakerModels)?data.speakerModels:[];
  if(page==='workspace'&&!recorder&&!browserRec&&!localSpeech&&!listening)render();
}).catch(()=>{});
