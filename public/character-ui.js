(()=>{
  let draft={},index=0,detector=null,working=false,cpuOnly=false,cpuReady=null;
  const $=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const colors=['#83b5a2','#a998d4','#7699ca','#d08b66','#83a7ad','#bc91ad'];
  function show(){
    const c=CharacterSettings.clean(draft[index]);
    $('#character-name').value=c.name;$('#character-name').placeholder=CharacterSettings.names[index];
    $('#character-outfit').value=c.outfit||['shirt','sweater','jacket','hoodie','shirt','sweater'][index];
    $('#character-color').value=c.outfitColor||colors[index];
    const img=$('#character-preview');img.hidden=!c.face;if(c.face)img.src=c.face;else img.removeAttribute('src');
    $('#character-photo').value='';$('#character-status').textContent='';
  }
  function remember(){
    draft[index]={...CharacterSettings.clean(draft[index]),name:$('#character-name').value,
      outfit:$('#character-outfit').value,outfitColor:$('#character-color').value};
  }
  async function getDetector(){
    if(!detector){
      const {FaceDetector,FilesetResolver}=await import('/vision/vision_bundle.mjs');
      const files=await FilesetResolver.forVisionTasks('/vision/wasm');
      detector=await FaceDetector.createFromOptions(files,{baseOptions:{modelAssetPath:'/vision/blaze_face_full_range.tflite',delegate:'CPU'},runningMode:'IMAGE',minDetectionConfidence:0.55});
    }
    return detector;
  }
  async function detectFaces(canvas){
    if(!cpuOnly)try{
      const result=await (await getDetector()).detect(canvas);
      return (result.detections||[]).map(d=>d.boundingBox).filter(Boolean);
    }catch{cpuOnly=true;try{detector?.close()}catch{}detector=null}
    if(!cpuReady)cpuReady=(async()=>{
      if(!globalThis.faceapi)await new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src='/vision/face-api.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
      });
      await faceapi.tf.setBackend('cpu');await faceapi.tf.ready();
      await faceapi.nets.tinyFaceDetector.loadFromUri('/vision');
    })().catch(e=>{cpuReady=null;throw Error('Face detection could not load. Try again in Chrome or Edge.')});
    await cpuReady;
    const faces=await faceapi.detectAllFaces(canvas,new faceapi.TinyFaceDetectorOptions({inputSize:608,scoreThreshold:.45}));
    return faces.map(f=>({originX:f.box.x,originY:f.box.y,width:f.box.width,height:f.box.height}));
  }
  function quality(canvas,box){
    const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d',{willReadFrequently:true});
    x.drawImage(canvas,box.originX,box.originY,box.width,box.height,0,0,64,64);
    const d=x.getImageData(0,0,64,64).data,g=new Float32Array(4096);let mean=0;
    for(let i=0;i<g.length;i++){g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];mean+=g[i]/g.length}
    let sum=0,sq=0,n=0;for(let y=1;y<63;y++)for(let z=1;z<63;z++){
      const i=y*64+z,v=4*g[i]-g[i-1]-g[i+1]-g[i-64]-g[i+64];sum+=v;sq+=v*v;n++;
    }
    return {mean,sharp:sq/n-(sum/n)**2};
  }
  function torsoColor(canvas,b){
    const c=document.createElement('canvas');c.width=c.height=20;const ctx=c.getContext('2d',{willReadFrequently:true});
    const x=Math.max(0,b.originX-b.width*.12),y=b.originY+b.height*1.2,w=Math.min(b.width*1.24,canvas.width-x),h=Math.min(b.height*.75,canvas.height-y);
    if(w<2||h<2)return null;
    ctx.drawImage(canvas,x,y,w,h,0,0,20,20);const d=ctx.getImageData(0,0,20,20).data,channels=[[],[],[]];
    for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)channels[j].push(d[i+j]);
    return '#'+channels.map(a=>a.sort((p,q)=>p-q)[Math.floor(a.length/2)].toString(16).padStart(2,'0')).join('');
  }
  async function photo(file){
    if(!file)return;if(!file.type.startsWith('image/')||file.size>12_000_000)throw Error('Choose an image smaller than 12 MB.');
    const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const faces=await detectFaces(canvas);
    if(faces.length!==1)throw Error(faces.length?'Use a photo with exactly one visible face.':'No face found. Try a clearer, front-facing photo.');
    const b=faces[0];if(!b||Math.min(b.width,b.height)<48)throw Error('The face is too small. Try a closer photo.');
    const q=quality(canvas,b);if(q.mean<35||q.mean>225||q.sharp<28)throw Error('The face looks too dark, bright or blurred. Try a clearer photo.');
    const size=Math.min(Math.max(b.width,b.height)*1.3,canvas.width,canvas.height);
    const x=Math.max(0,Math.min(canvas.width-size,b.originX+b.width/2-size/2));
    const y=Math.max(0,Math.min(canvas.height-size,b.originY+b.height/2-size/2));
    const crop=document.createElement('canvas');crop.width=crop.height=256;crop.getContext('2d').drawImage(canvas,x,y,size,size,0,0,256,256);
    remember();draft[index].face=crop.toDataURL('image/jpeg',.85);
    const color=torsoColor(canvas,b);if(color)draft[index].outfitColor=color;
    show();$('#character-status').textContent='Face cropped. Check the preview and adjust the outfit and color if needed.';
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const dialog=document.createElement('dialog');dialog.id='character-dialog';dialog.className='review-dialog character-dialog';
    dialog.innerHTML='<h2>Character studio</h2><p>Customize the default narrators. Photos stay on this device. Only the cropped face is saved.</p>'+
      '<label class="field">Default character<select id="character-index">'+CharacterSettings.names.map((n,i)=>'<option value="'+i+'">'+esc(n)+'</option>').join('')+'</select></label>'+
      '<label class="field">Custom name<input id="character-name" maxlength="32" placeholder="Optional"></label>'+
      '<label class="field">Photo of one person<input id="character-photo" type="file" accept="image/*"></label>'+
      '<img id="character-preview" class="character-preview" alt="Cropped face preview" hidden><button class="text-button" id="remove-face">Remove photo</button>'+
      '<div class="character-options"><label class="field">Clothing style<select id="character-outfit"><option value="shirt">Shirt</option><option value="sweater">Sweater</option><option value="jacket">Jacket</option><option value="hoodie">Hoodie</option></select></label>'+
      '<label class="field">Clothing color<input id="character-color" type="color"></label></div>'+
      '<p id="character-status" role="status" class="hint"></p><div class="toolbar"><button class="primary" id="save-characters">Save characters</button><button class="secondary" id="cancel-characters">Cancel</button></div>';
    document.body.append(dialog);
    document.addEventListener('click',e=>{if(!e.target.closest('[data-character-settings]'))return;draft=CharacterSettings.read();index=0;$('#character-index').value='0';show();dialog.showModal()});
    $('#character-index').onchange=e=>{remember();index=Number(e.target.value);show()};
    $('#character-photo').onchange=async e=>{
      const file=e.target.files[0];if(!file||working)return;working=true;
      $('#character-index').disabled=true;$('#save-characters').disabled=true;$('#character-status').textContent='Detecting the face on this device…';
      try{await photo(file)}catch(error){$('#character-status').textContent=error.message||'Could not process this photo.'}
      finally{working=false;$('#character-index').disabled=false;$('#save-characters').disabled=false}
    };
    $('#remove-face').onclick=()=>{remember();draft[index].face='';show();$('#character-status').textContent='Photo removed from this draft.'};
    $('#save-characters').onclick=()=>{remember();try{CharacterSettings.save(draft);dialog.close();window.dispatchEvent(new Event('lpn-characters-changed'))}catch{$('#character-status').textContent='Could not save. Remove a photo and try again.'}};
    $('#cancel-characters').onclick=()=>{if(!working)dialog.close()};
    dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
  });
})();
