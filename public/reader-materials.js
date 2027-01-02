globalThis.ReaderMaterials=(()=>{
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let context,dialog,canvas,drawing=false;
  function studyBox(scene){
    const matches=scene.studyMatches||[];
    return (scene.important?'<p class="tag">Teacher marked important</p>':'')+
      matches.map(m=>'<details class="study-match"><summary>Study material · '+esc(m.name)+'</summary><p>'+esc(m.text)+'</p>'+
        '<details><summary>Short summary</summary><p>'+esc(LectureMaterials.summarize(m.text))+'</p></details></details>').join('');
  }
  function init(options){
    context=options;
    if(options.student)return;
    const tools=document.createElement('div');tools.className='reader-material-tools';
    tools.innerHTML='<button class="secondary" data-reader-page>Add a page</button>'+
      '<button class="secondary" data-reader-photo>Attach image</button>'+
      '<button class="secondary" data-reader-camera>Take photo</button>'+
      '<button class="secondary" data-reader-draw>Draw diagram</button>'+
      '<input hidden type="file" accept="image/*" id="reader-image-file">'+
      '<input hidden type="file" accept="image/*" capture="environment" id="reader-camera-file">';
    document.querySelector('.reader-tools').after(tools);
    dialog=document.createElement('dialog');dialog.className='review-dialog reader-material-dialog';document.body.append(dialog);
    tools.addEventListener('click',e=>{
      if(e.target.closest('[data-reader-photo]'))tools.querySelector('#reader-image-file').click();
      if(e.target.closest('[data-reader-camera]'))tools.querySelector('#reader-camera-file').click();
      if(e.target.closest('[data-reader-page]'))pageDialog();
      if(e.target.closest('[data-reader-draw]'))drawDialog();
    });
    tools.addEventListener('change',async e=>{
      if(!e.target.matches('input[type=file]'))return;
      const file=e.target.files[0];e.target.value='';if(file)await attach(file);
    });
  }
  function update(change){
    const all=context.read(),target=all.find(s=>s.id===context.id);
    if(!target)throw Error('Note not found.');
    const dest=context.final?target.finalSnapshot:target;
    if(!dest)throw Error('Final note not found.');
    change(dest);target.updated=new Date().toISOString();
    localStorage.setItem('lpn-sessions',JSON.stringify(all));context.refresh();
  }
  async function attach(file,drawn=false){
    const page=context.page();if(!page){alert('Add a page first.');return}
    if(file.size>25*1024*1024){alert('Choose an image under 25 MB.');return}
    try{
      const id=crypto.randomUUID();await LectureMaterials.put({id,blob:file});
      update(dest=>{dest.pageImages||={};(dest.pageImages[page.key]||=[]).push(id);
        if(drawn){dest.pageDrawings||={};dest.pageDrawings[id]=true}});
    }catch(err){alert('Could not attach image: '+err.message)}
  }
  function pageDialog(){
    dialog.innerHTML='<form><h2>Add a page</h2><label class="field">Page title<input name="title" required maxlength="100"></label>'+
      '<label class="field">Your notes<textarea name="text" rows="5"></textarea></label>'+
      '<div class="toolbar"><button class="primary">Add page</button><button type="button" class="secondary" data-close>Cancel</button></div></form>';
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();const form=new FormData(e.target);
      try{update(dest=>{(dest.customPages||=[]).push({id:crypto.randomUUID(),title:String(form.get('title')).trim(),text:String(form.get('text')).trim()})});
        dialog.close();context.latest();
      }catch(err){alert(err.message)}
    };
    dialog.showModal();
  }
  function drawDialog(){
    dialog.innerHTML='<h2>Draw a diagram</h2><p>Draw with your finger, mouse or stylus.</p>'+
      '<canvas class="diagram-canvas" width="800" height="480"></canvas>'+
      '<div class="toolbar"><button class="primary" data-save-drawing>Attach diagram</button><button class="secondary" data-clear>Clear</button><button class="secondary" data-close>Cancel</button></div>';
    canvas=dialog.querySelector('canvas');const pen=canvas.getContext('2d');
    function clear(){pen.fillStyle='#ffffff';pen.fillRect(0,0,canvas.width,canvas.height);pen.strokeStyle='#202b30';pen.lineWidth=4;pen.lineCap='round'}
    function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]}
    clear();
    canvas.onpointerdown=e=>{drawing=true;canvas.setPointerCapture(e.pointerId);pen.beginPath();pen.moveTo(...point(e))};
    canvas.onpointermove=e=>{if(drawing){pen.lineTo(...point(e));pen.stroke()}};
    canvas.onpointerup=canvas.onpointercancel=()=>{drawing=false};
    dialog.querySelector('[data-clear]').onclick=clear;
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.querySelector('[data-save-drawing]').onclick=()=>canvas.toBlob(async blob=>{if(blob){await attach(blob,true);dialog.close()}},'image/png');
    dialog.showModal();
  }
  let removed=null,undoBar=null;
  function remove(key,id,position,drawn){
    if(!confirm(drawn?'Delete this diagram from the note?':'Delete this image or diagram from the note?'))return;
    try{
      update(dest=>{const list=dest.pageImages?.[key];if(list)dest.pageImages[key]=list.filter(x=>x!==id)});
      removed={key,id,position,drawn};
      if(!undoBar){undoBar=document.createElement('div');undoBar.className='attachment-undo';undoBar.setAttribute('role','status');document.querySelector('.reader-material-tools').after(undoBar)}
      undoBar.innerHTML=esc(drawn?'Diagram removed.':'Attachment removed.')+' <button class="secondary" type="button">Undo</button>';
      undoBar.hidden=false;
      undoBar.querySelector('button').onclick=()=>{
        if(!removed)return;const r=removed;
        try{update(dest=>{dest.pageImages||={};const list=(dest.pageImages[r.key]||=[]);if(!list.includes(r.id))list.splice(Math.min(r.position,list.length),0,r.id)});
          removed=null;undoBar.hidden=true;
        }catch(err){alert(err.message)}
      };
    }catch(err){alert(err.message)}
  }
  function decorate(root,pages,images,drawings={}){
    root.querySelectorAll('.reader-card').forEach(card=>{
      const i=Number(card.id.replace('reader-page-','')),ids=images?.[pages[i]?.key]||[];
      for(const [position,id] of ids.entries()){
        const figure=document.createElement('figure');figure.className='note-attachment';card.append(figure);
        const img=document.createElement('img');img.className='attached-note-image';img.alt='Attached note image';
        figure.append(img);
        if(!context.student){
          const button=document.createElement('button');button.type='button';button.className='secondary';
          button.textContent=drawings[id]?'Delete diagram':'Delete image or diagram';
          button.onclick=()=>remove(pages[i].key,id,position,!!drawings[id]);figure.append(button);
        }
        LectureMaterials.get(id).then(file=>{
          if(!file?.blob){img.alt='Image unavailable on this device';return}
          const url=URL.createObjectURL(file.blob);
          img.onload=img.onerror=()=>URL.revokeObjectURL(url);img.src=url;
        }).catch(()=>{img.alt='Image unavailable on this device'});
      }
    });
  }
  return {init,decorate,studyBox};
})();
