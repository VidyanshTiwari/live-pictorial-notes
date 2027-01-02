// Extractive notes keep the original wording and retain the full transcript separately.
globalThis.LectureCondense=(()=>{
  const stop=new Set('the a an is are was were of to in on and or for with this that it be as at by from we you our their then also so'.split(' '));
  const tokens=s=>new Set((String(s).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]).filter(w=>w.length>2&&!stop.has(w)));
  function similarity(a,b){
    if(!a.size||!b.size)return 0;let n=0;for(const w of a)if(b.has(w))n++;
    return n/(a.size+b.size-n);
  }
  const sentences=text=>String(text||'').split(/(?<=[.!?।])\s+|\n+/u).map(s=>s.trim()).filter(Boolean);
  function unique(text){
    const out=[],sets=[];
    for(const s of sentences(text)){
      const t=tokens(s),norm=s.toLowerCase().replace(/\s+/g,' ');
      const numbers=v=>(v.match(/\d+(?:\.\d+)?/g)||[]).join('|');
      if(out.some((v,i)=>v.toLowerCase().replace(/\s+/g,' ')===norm||
        (numbers(v)===numbers(s)&&t.size>=5&&sets[i].size>=5&&similarity(t,sets[i])>=.78)))continue;
      out.push(s);sets.push(t);
    }
    return out;
  }
  function blocks(text,{words=45,maxBlocks=20}={}){
    const all=unique(text);if(!all.length)return [];
    // Select across the whole meeting when it exceeds the requested length.
    const budget=words*maxBlocks;
    const costs=all.map(s=>s.split(/\s+/).length),total=costs.reduce((a,b)=>a+b,0);
    let selected=all;
    if(total>budget){
      const bins=Array.from({length:maxBlocks},()=>[]);
      all.forEach((s,i)=>bins[Math.min(maxBlocks-1,Math.floor(i*maxBlocks/all.length))].push({s,i}));
      selected=bins.flatMap(bin=>{
        const ranked=bin.map(x=>({...x,score:(/\b(important|remember|key|therefore|because|formula|means)\b|[=→]|\d/u.test(x.s)?3:0)+Math.min(x.s.split(/\s+/).length,words)/words})).sort((a,b)=>b.score-a.score);
        let used=0;const keep=[];for(const x of ranked){const n=x.s.split(/\s+/).length;if(used+n<=words||!keep.length){keep.push(x);used+=n}}
        return keep.sort((a,b)=>a.i-b.i).map(x=>x.s);
      });
    }
    const result=[];let block=[],count=0,terms=new Set();
    const flush=()=>{if(block.length)result.push(block.join(' '));block=[];count=0;terms=new Set()};
    for(const s of selected){
      const parts=s.split(/\s+/);while(parts.length>words){if(count)flush();result.push(parts.splice(0,words).join(' '))}
      const part=parts.join(' ');if(!part)continue;const t=tokens(part);
      if(count&&(count+parts.length>words||(count>words*.55&&similarity(terms,t)<.08)))flush();
      block.push(part);count+=parts.length;for(const w of t)terms.add(w);
    }
    flush();
    if(result.length<=maxBlocks)return result;
    // Dense topic changes can create many tiny pages. Pack them to the page budget.
    const flat=result.join(' ').split(/\s+/),size=Math.max(words,Math.ceil(flat.length/maxBlocks)),packed=[];
    for(let i=0;i<flat.length;i+=size)packed.push(flat.slice(i,i+size).join(' '));
    return packed;
  }
  function scenes(text,previous=[],segments=[]){
    let limit=20,parts=blocks(text,{maxBlocks:limit});
    const estimate=parts.reduce((n,part)=>{
      const scene=LectureVisuals.build(part).scenes[0];
      return n+Math.ceil(part.split(/\s+/).length/40)+(scene&&LectureVisuals.hasDiagram(scene)?1:0);
    },0);
    if(estimate>25){limit=Math.max(10,Math.floor(limit*25/estimate));parts=blocks(text,{maxBlocks:limit})}
    return parts.map((part,i)=>{
      const built=LectureVisuals.build(part).scenes[0]||{};
      const id='condensed-'+i+'-'+Array.from(part).reduce((h,c)=>Math.imul(h^c.codePointAt(0),16777619)>>>0,2166136261).toString(36);
      const saved=previous.find(s=>s.id===id&&s.edited);
      const terms=tokens(part);
      const sources=segments.filter(s=>s.role==='teacher'&&similarity(terms,tokens(s.text))>.12).slice(0,8)
        .map(s=>({text:s.text,speaker:s.speaker??null}));
      return {...built,id,lines:[part],explanation:saved?.explanation||part,edited:!!saved,sources};
    });
  }
  return {tokens,similarity,sentences,unique,blocks,scenes};
})();
