// Per-session vocabulary and explicitly approved scientific edits.
(()=>{
  let session=null,passages=[],items=[],source='';
  const el=id=>document.getElementById(id);
  const option=(value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o};
  function settings(){return {subject:el('science-subject').value,extra:el('science-extra').value,aliases:el('science-aliases').value}}
  function passageText(){
    const id=el('science-passage').value;
    return id==='transcript'?session.transcript||'':session.reviewSegments?.find(s=>s.id===id)?.text||'';
  }
  function preview(){
    const raw=settings();source=passageText();
    items=ScientificReview.suggestions(source,ScientificReview.config(raw.subject,raw.extra,raw.aliases)).slice(0,100);
    el('science-source').textContent=source||'No text in this passage.';
    const checks=el('science-equations');checks.replaceChildren();
    if(settings().subject==='Chemistry'&&globalThis.ChemistryCheck){
      for(const line of source.split(/\n/)){
        const equation=line.includes(':')?line.slice(line.lastIndexOf(':')+1).trim():line.trim();
        const result=ChemistryCheck.equation(equation);
        if(!result)continue;
        const p=document.createElement('p');
        p.textContent=equation+' · '+(result.status==='balanced'?'Atoms and charge balance':result.status==='unbalanced'?'Check balance — '+result.differences.join(', '):'Needs review — '+result.differences.join(', '));
        checks.append(p);
      }
    }
    const list=el('science-suggestions');list.replaceChildren();
    for(const [i,s] of items.entries()){
      const label=document.createElement('label');label.className='science-choice';
      const check=document.createElement('input');check.type='checkbox';check.value=String(i);
      const text=document.createElement('span');text.textContent=s.original+' → '+s.replacement+' · '+s.kind;
      label.append(check,text);list.append(label);
    }
    if(!items.length)list.textContent='No suggestions found. Add an alias or edit the transcript manually.';
    el('science-status').textContent='';
    el('science-apply').disabled=!items.length;
    const id=el('science-passage').value;
    const edit=id==='transcript'?session.scienceEdit:session.reviewSegments?.find(s=>s.id===id)?.scienceEdit;
    el('science-undo').hidden=!edit||edit.after!==source;
  }
  function open(){
    if(!current)return;
    session=current;const saved=session.scienceSettings||{};
    el('science-subject').value=saved.subject||'Chemistry';
    el('science-extra').value=saved.extra||'';el('science-aliases').value=saved.aliases||'';
    passages=Array.isArray(session.reviewSegments)?session.reviewSegments:[];
    const select=el('science-passage');select.replaceChildren();
    if(passages.length)passages.forEach((s,i)=>select.append(option(s.id,'Passage '+(i+1)+' · '+s.role+' · '+s.text.slice(0,35))));
    else select.append(option('transcript','Transcript'));
    preview();el('scientific-dialog').showModal();
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const dialog=document.createElement('dialog');dialog.id='scientific-dialog';dialog.className='review-dialog';
    dialog.innerHTML='<h2>Subject vocabulary &amp; scientific review</h2><p>Suggestions run on this device. Check each change against the lecture before applying it.</p>'+
      '<label class="field">Subject<select id="science-subject"></select></label>'+
      '<label class="field">Additional terms<textarea id="science-extra" rows="2" placeholder="Separate terms with commas"></textarea></label>'+
      '<label class="field">Custom corrections<textarea id="science-aliases" rows="3" placeholder="new tons law => Newton’s law"></textarea></label>'+
      '<p class="hint">Enter one heard phrase =&gt; intended phrase per line. Similar spelling suggestions use the selected subject and additional terms.</p>'+
      '<button class="secondary" id="science-refresh">Save vocabulary &amp; refresh suggestions</button>'+
      '<label class="field">Passage<select id="science-passage"></select></label>'+
      '<details><summary>Original passage</summary><p class="review-excerpt" id="science-source"></p></details><div id="science-equations" class="formula-note" aria-live="polite"></div>'+
      '<h3>Suggested changes</h3><div id="science-suggestions" class="review-list"></div>'+
      '<p id="science-status" role="status"></p><div class="toolbar"><button class="primary" id="science-apply">Apply selected changes</button><button class="secondary" id="science-undo" hidden>Undo last scientific edit</button><button class="secondary" id="science-close">Close</button></div>';
    document.body.append(dialog);
    for(const subject of Object.keys(ScientificReview.subjects))el('science-subject').append(option(subject,subject));
    document.addEventListener('click',e=>{if(e.target.closest('[data-open-scientific]'))open()});
    el('science-refresh').onclick=()=>{session.scienceSettings=settings();save(session);preview()};
    el('science-passage').onchange=preview;
    el('science-close').onclick=()=>dialog.close();
    el('science-undo').onclick=()=>{
      const id=el('science-passage').value,edit=id==='transcript'?session.scienceEdit:session.reviewSegments?.find(s=>s.id===id)?.scienceEdit;
      if(!edit||current!==session||passageText()!==edit.after){preview();return}
      if(id==='transcript'){
        session.transcript=edit.before;delete session.scienceEdit;
        if(el('transcript'))el('transcript').value=edit.before;
        save(session);scheduleNotes(session);
      }else{
        const segment=session.reviewSegments.find(s=>s.id===id);
        segment.text=edit.before;delete segment.scienceEdit;applyReview(session);
      }
      preview();el('science-status').textContent='Last scientific edit undone.';
    };
    el('science-apply').onclick=()=>{
      try{
        if(current!==session||passageText()!==source)throw Error('The passage changed. Refresh suggestions first.');
        const chosen=[...el('science-suggestions').querySelectorAll('input:checked')].map(c=>items[Number(c.value)]);
        if(!chosen.length){el('science-status').textContent='Select at least one change.';return}
        const updated=ScientificReview.apply(source,chosen),id=el('science-passage').value;
        session.scienceSettings=settings();
        if(id==='transcript'){
          session.originalTranscript??=session.transcript;session.scienceEdit={before:source,after:updated};session.transcript=updated;
          if(el('transcript'))el('transcript').value=updated;
          save(session);scheduleNotes(session);
        }else{
          const segment=session.reviewSegments.find(s=>s.id===id);
          segment.originalText??=segment.text;segment.scienceEdit={before:source,after:updated};segment.text=updated;applyReview(session);
        }
        preview();el('science-status').textContent='Selected changes applied. Original text is retained in the session.';
      }catch(error){el('science-status').textContent=error.message}
    };
  });
})();
