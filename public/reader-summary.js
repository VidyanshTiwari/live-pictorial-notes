const summaryButton=document.querySelector('#summarize-note');
const summaryDialog=document.querySelector('#summary-dialog');
const summaryText=document.querySelector('#reader-summary-text');
summaryButton.addEventListener('click',()=>{
  const passages=(session?.scenes||[]).map(s=>s.explanation).filter(Boolean);
  summaryText.value=passages.length?passages.map(t=>LectureMaterials.summarize(t)).join('\n\n'):LectureMaterials.summarize(session?.transcript||'');
  document.querySelector('#summary-status').textContent='';summaryDialog.showModal();
});
document.querySelector('#cancel-summary').addEventListener('click',()=>summaryDialog.close());
document.querySelector('#summary-form').addEventListener('submit',async e=>{
  e.preventDefault();const text=summaryText.value.trim();if(!text||!session)return;
  const button=e.target.querySelector('[type=submit]');button.disabled=true;
  try{
    let scenes=LectureVisuals.build(text,[],{}).scenes;
    scenes=await LectureMaterials.enrich(session,scenes);
    const copy={id:crypto.randomUUID(),title:session.title.replace(/ · (Final|Full notes|Summary)$/,'')+' · Summary',
      created:new Date().toISOString(),updated:new Date().toISOString(),isFinalNote:true,mode:'local',transcript:text,scenes,
      personal:'',materials:session.materials||[],youtubeReferences:session.youtubeReferences||[],formulaReferences:session.formulaReferences||[],
      reviewSegments:[{id:crypto.randomUUID(),text,role:'teacher'}]};
    const all=readSessions();all.unshift(copy);localStorage.setItem('lpn-sessions',JSON.stringify(all));
    location.href='/notes.html?session='+encodeURIComponent(copy.id);
  }catch(err){document.querySelector('#summary-status').textContent='Could not save summary: '+err.message;button.disabled=false}
});
