globalThis.MaterialsUI=(()=>{
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function workspace(session){
    const files=(session.materials||[]).map(f=>'<li><strong>'+escape(f.name)+'</strong> '+
      '<button type="button" class="text-button" data-edit-material="'+escape(f.id)+'">Review extracted text</button> '+
      '<button type="button" class="text-button" data-remove-material="'+escape(f.id)+'">Remove</button><div data-material-editor="'+escape(f.id)+'"></div></li>').join('');
    const links=(session.youtubeReferences||[]).map((url,i)=>'<li><a href="'+escape(url)+'" target="_blank" rel="noopener">'+escape(url)+'</a> '+
      '<button type="button" class="text-button" data-remove-youtube="'+i+'">Remove</button></li>').join('');
    return '<section class="panel material-panel" id="materials-panel"><h2>Study materials</h2>'+
      '<p class="hint">Attach slides, documents or images. Text is read on this device and matched to lecture topics when you generate final notes. Image text recognition currently supports English.</p>'+
      '<label class="secondary file-pick">Attach study files<input type="file" id="material-files" multiple accept=".pdf,.pptx,.docx,.txt,.md,image/png,image/jpeg,image/webp,image/bmp"></label>'+
      '<p id="material-status" role="status"></p><ul>'+files+'</ul>'+
      '<label class="field">YouTube reference URL<input id="youtube-url" type="url" placeholder="https://youtube.com/watch?v=…"></label>'+
      '<button class="secondary" type="button" data-add-youtube>Add reference link</button><p class="hint">Links are saved as references. Video content is not downloaded or transcribed.</p><ul>'+links+'</ul></section>';
  }
  function refresh(session){const panel=document.querySelector('#materials-panel');if(panel)panel.outerHTML=workspace(session)}
  document.addEventListener('change',async e=>{
    if(e.target.id!=='material-files'||!current)return;
    const session=current,files=[...e.target.files],status=document.querySelector('#material-status');
    e.target.disabled=true;
    for(const file of files){
      try{
        if(file.size>25*1024*1024)throw Error('File exceeds the 25 MB limit.');
        if(status)status.textContent='Reading '+file.name+'…';
        const text=await LectureMaterials.extract(file,msg=>{if(status)status.textContent=file.name+' · '+msg});
        const id=crypto.randomUUID();
        await LectureMaterials.put({id,blob:file,text});
        (session.materials||=[]).push({id,name:file.name});save(session);
      }catch(err){refresh(session);const message=document.querySelector('#material-status');if(message)message.textContent=file.name+': '+err.message;toast('Could not attach '+file.name);return}
    }
    refresh(session);
  });
  document.addEventListener('click',async e=>{
    const el=e.target.closest('[data-add-youtube],[data-remove-youtube],[data-remove-material],[data-edit-material],[data-save-material]');
    if(!el||!current)return;
    const session=current;
    if(el.hasAttribute('data-add-youtube')){
      const input=document.querySelector('#youtube-url'),url=LectureMaterials.youtube(input.value);
      if(!url){toast('Enter a valid YouTube video link.');return}
      if(!(session.youtubeReferences||=[]).includes(url))session.youtubeReferences.push(url);
      save(session);refresh(session);return;
    }
    if(el.dataset.removeYoutube!==undefined){session.youtubeReferences.splice(Number(el.dataset.removeYoutube),1);save(session);refresh(session);return}
    if(el.dataset.removeMaterial){
      if(!confirm('Remove this study file from the note?'))return;
      session.materials=(session.materials||[]).filter(f=>f.id!==el.dataset.removeMaterial);
      save(session);refresh(session);return;
    }
    if(el.dataset.editMaterial){
      const id=el.dataset.editMaterial,file=await LectureMaterials.get(id);
      if(!file){toast('File is unavailable on this device.');return}
      const box=[...document.querySelectorAll('[data-material-editor]')].find(x=>x.dataset.materialEditor===id);
      if(box)box.innerHTML='<label class="field">Extracted text<textarea rows="6">'+escape(file.text)+'</textarea></label><button class="secondary" type="button" data-save-material="'+escape(id)+'">Save text</button>';
      return;
    }
    if(el.dataset.saveMaterial){
      const file=await LectureMaterials.get(el.dataset.saveMaterial);if(!file)return;
      file.text=el.previousElementSibling.querySelector('textarea').value;
      await LectureMaterials.put(file);toast('Extracted text saved.');refresh(session);
    }
  });
  return {workspace,escape};
})();
