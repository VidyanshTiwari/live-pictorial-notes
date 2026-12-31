// Files stay in this browser's IndexedDB. Only extracted excerpts enter a note.
globalThis.LectureMaterials=(()=>{
  const base='/vendor/materials/';
  let dbPromise,zipPromise,ocrPromise;
  function db(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open('lpn-material-files',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'id'});
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    return dbPromise;
  }
  async function store(mode,operation){
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('files',mode),request=operation(tx.objectStore('files'));
      tx.oncomplete=()=>resolve(request.result);
      tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage cancelled.'));
    });
  }
  const put=file=>store('readwrite',s=>s.put(file));
  const get=id=>store('readonly',s=>s.get(id));
  const remove=id=>store('readwrite',s=>s.delete(id));
  function script(url){
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');el.src=url;el.onload=resolve;
      el.onerror=()=>reject(Error('Could not load the document reader.'));document.head.append(el);
    });
  }
  const zip=()=>zipPromise||=(script(base+'jszip.min.js').then(()=>globalThis.JSZip));
  async function ocr(image,progress=()=>{}){
    await (ocrPromise||=script(base+'tesseract.min.js'));
    const worker=await Tesseract.createWorker('eng',1,{
      workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',
      langPath:base,logger:m=>{if(m.status==='recognizing text')progress(Math.round(m.progress*100)+'% recognized')}
    });
    try{return (await worker.recognize(image)).data.text.trim()}
    finally{await worker.terminate()}
  }
  function xmlParagraphs(xml){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.querySelector('parsererror'))throw Error('Could not read document XML.');
    return [...doc.getElementsByTagNameNS('*','p')].map(p=>
      [...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')
    ).filter(Boolean).join('\n');
  }
  async function extract(file,progress=()=>{}){
    const ext=file.name.split('.').pop().toLowerCase();
    if(file.type.startsWith('image/')||['png','jpg','jpeg','webp','bmp'].includes(ext))return ocr(file,progress);
    if(['txt','md'].includes(ext))return file.text();
    if(['pptx','docx'].includes(ext)){
      const Zip=await zip(),archive=await Zip.loadAsync(file);
      const names=ext==='docx'?['word/document.xml']:Object.keys(archive.files)
        .filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n))
        .sort((a,b)=>Number(a.match(/(\d+)\.xml/)[1])-Number(b.match(/(\d+)\.xml/)[1]));
      const parts=[];
      for(const name of names){const entry=archive.file(name);if(entry)parts.push(xmlParagraphs(await entry.async('string')))}
      return parts.filter(Boolean).join('\n\n');
    }
    if(ext==='pdf'){
      const pdfjs=await import(base+'pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
      const loading=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),
        cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/'});
      const pdf=await loading.promise;
      const parts=[];
      try{
        for(let i=1;i<=pdf.numPages;i++){
          progress('Reading page '+i+' of '+pdf.numPages);
          const page=await pdf.getPage(i),content=await page.getTextContent();
          let text=content.items.map(x=>x.str||'').join(' ').trim();
          if(!text){
            const viewport=page.getViewport({scale:1.6}),canvas=document.createElement('canvas');
            canvas.width=viewport.width;canvas.height=viewport.height;
            await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
            text=await ocr(canvas,progress);
          }
          parts.push(text);
        }
      }finally{await loading.destroy()}
      return parts.join('\n\n');
    }
    throw Error('Choose PDF, PPTX, DOCX, TXT, Markdown or an image.');
  }
  const stopWords=new Set('the and that this with from into for are was were has have will then their about what when where which also your'.split(' '));
  const terms=s=>String(s||'').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>!stopWords.has(w))||[];
  function match(scene,files){
    const heading=new Set(terms(scene.heading)),body=new Set(terms(scene.explanation));
    const hits=[];
    for(const file of files){
      for(const part of String(file.text||'').split(/\n\s*\n|(?<=[.!?।])\s+/)){
        const words=new Set(terms(part));
        const score=[...words].reduce((n,w)=>n+(heading.has(w)?3:body.has(w)?1:0),0);
        if(score>=3)hits.push({score,name:file.name,text:part.trim()});
      }
    }
    return hits.sort((a,b)=>b.score-a.score).slice(0,3)
      .map(({name,text})=>({name,text:text.slice(0,1800)}));
  }
  function important(text){
    return /\b(?:important (?:topic|point|concept|question|for (?:the )?exam)|(?:this|that|it) is (?:very |really )?important|remember (?:this|that)|exam important)\b/i.test(text);
  }
  function summarize(text){
    const sentences=String(text||'').match(/[^.!?।]+[.!?।]?/g)||[];
    if(sentences.length<=2)return String(text||'').trim();
    return [sentences[0],sentences[Math.floor(sentences.length/2)],sentences.at(-1)].map(s=>s.trim()).join(' ');
  }
  function youtube(value){
    try{
      const url=new URL(value);
      if(!['https:','http:'].includes(url.protocol))return null;
      if(!['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(url.hostname))return null;
      if(url.hostname==='youtu.be'?!url.pathname.slice(1):!(url.searchParams.get('v')||/^\/(shorts|live|embed)\/[^/]+/.test(url.pathname)))return null;
      return url.href;
    }catch{return null}
  }
  async function enrich(session,scenes){
    const files=[];
    for(const item of session.materials||[]){
      const file=await get(item.id);
      if(file?.text)files.push({name:item.name,text:file.text});
    }
    return scenes.map(scene=>({...scene,important:important(scene.explanation||''),
      studyMatches:match(scene,files)}));
  }
  return {put,get,remove,extract,match,important,summarize,youtube,enrich};
})();
