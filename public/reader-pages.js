// Divide a subtopic into readable pages without changing its source text.
globalThis.ReaderPages=(()=>{
  const words=s=>String(s||'').trim().split(/\s+/).filter(Boolean);
  function chunks(text,limit=45){
    const tokens=words(text),out=[];
    while(tokens.length){
      if(tokens.length<=limit){out.push(tokens.splice(0).join(' '));break}
      let end=limit;
      // Prefer a sentence or clause boundary near the page limit.
      for(let i=limit;i>=Math.floor(limit*.55);i--){
        if(/[.!?।;,:]$/.test(tokens[i-1])&&!/[=→]$/.test(tokens[i-1])){end=i;break}
      }
      // Keep display math together when it crosses the boundary.
      const dollars=tokens.slice(0,end).join(' ').match(/\$\$/g)||[];
      if(dollars.length%2){const close=tokens.findIndex((t,i)=>i>=end&&t.includes('$$'));if(close>=0)end=close+1}
      out.push(tokens.splice(0,end).join(' '));
    }
    return out;
  }
  function hasFormula(text){
    return /\$\$|\\(?:frac|text|longrightarrow)|[=→]|\b(?:[A-Z][a-z]?\d*){2,}\b/.test(text)&&
      (/[=→$\\]|\b[A-Z][a-z]?\d/.test(text));
  }
  function title(scene){
    const heading=String(scene.heading||'Lecture passage').trim();
    const normalize=s=>s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/g,' ').trim();
    const h=normalize(heading),body=normalize(scene.explanation||'');
    if(h&&body.startsWith(h)&&(/\b(is|are|was|were|has|have|can|will|produces?|causes?|contains?|makes?|means?|uses?|forms?)\b/i.test(heading)||h.split(' ').length>5)){
      const subject=heading.match(/^(.{2,45}?)\s+(?:is|are|was|were|has|have|can|will|produces?|causes?|contains?|makes?|means?|uses?|forms?)\b/i)?.[1];
      return subject||'Lecture passage';
    }
    return heading;
  }
  function build(scenes){
    return (scenes||[]).flatMap((scene,sceneIndex)=>{
      const text=scene.explanation||scene.lines?.join(' ')||'';
      const parts=chunks(text),diagram=!!globalThis.LectureVisuals?.hasDiagram(scene);
      const separate=diagram||hasFormula(text)||!!globalThis.ScienceNotes?.candidates(text).length;
      const pages=[];
      if(separate)pages.push({type:'visual',text:'',scene,sceneIndex,key:(scene.id||sceneIndex)+':visual'});
      for(const [part,body] of parts.entries())pages.push({type:'text',text:body,scene,sceneIndex,key:(scene.id||sceneIndex)+':text:'+part});
      return pages;
    });
  }
  function visible(pages,deleted=[]){
    const hidden=new Set(deleted);
    return pages.filter(page=>!hidden.has(page.key));
  }
  function setDeleted(deleted,key,remove=true){
    const keys=new Set(deleted||[]);
    if(remove)keys.add(key);else keys.delete(key);
    return [...keys];
  }
  return {chunks,hasFormula,title,build,visible,setDeleted};
})();
