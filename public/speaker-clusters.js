// Session-local voice clusters. Labels describe similarity and do not identify people.
globalThis.SpeakerClusters=(()=>{
  const cosine=(a,b)=>{if(!a?.length||a.length!==b?.length)return 0;let dot=0,x=0,y=0;
    for(let i=0;i<a.length;i++){dot+=a[i]*b[i];x+=a[i]**2;y+=b[i]**2}return x&&y?dot/Math.sqrt(x*y):0};
  const normalize=a=>{const n=Math.sqrt(a.reduce((s,v)=>s+v*v,0))||1;return a.map(v=>v/n)};
  function assign(clusters,embedding){
    const v=normalize(Array.from(embedding)),rank=clusters.map((c,i)=>({i,score:cosine(c.vector,v)})).sort((a,b)=>b.score-a.score);
    const best=rank[0],second=rank[1];
    if(!best||best.score<.72){
      if(clusters.length>=12)return {speaker:null,uncertain:true,score:best?.score||0};
      clusters.push({vector:v,count:1});return {speaker:clusters.length-1,uncertain:!!best&&best.score>.62,score:best?.score||0};
    }
    const ambiguous=!!second&&best.score-second.score<.06,uncertain=best.score<.82||ambiguous;
    if(best.score>=.75&&!ambiguous){const c=clusters[best.i],weight=Math.min(c.count,8);c.vector=normalize(c.vector.map((x,i)=>(x*weight+v[i])/(weight+1)));c.count++}
    return {speaker:best.i,uncertain,score:best.score};
  }
  function align(chunks,windows){
    return (chunks||[]).map(c=>{
      const [start,end]=c.timestamp||[],weights=new Map();let uncertain=!!c.uncertain;
      if(!Number.isFinite(start)||!Number.isFinite(end))return {text:c.text,speaker:null,uncertain:true};
      for(const w of windows){const overlap=Math.max(0,Math.min(end,w.end)-Math.max(start,w.start));if(!overlap)continue;
        if(w.uncertain||w.speaker===null)uncertain=true;
        if(w.speaker!==null)weights.set(w.speaker,(weights.get(w.speaker)||0)+overlap);
      }
      const ranked=[...weights].sort((a,b)=>b[1]-a[1]);
      return {text:c.text,speaker:ranked[0]?.[0]??null,uncertain:uncertain||!ranked.length||!!ranked[1],start,end};
    });
  }
  function groupAligned(parts){
    const smoothed=parts.map(p=>({...p}));
    for(let i=1;i<smoothed.length-1;i++){
      const p=smoothed[i],before=smoothed[i-1],after=smoothed[i+1];
      if(p.uncertain&&before.speaker!==null&&before.speaker===after.speaker&&p.speaker!==before.speaker){
        p.speaker=before.speaker;
      }
    }
    const groups=[];
    for(const p of smoothed){
      const last=groups.at(-1);
      if(last&&last.speaker===p.speaker){last.text+=p.text;last.uncertain=last.uncertain||p.uncertain}
      else groups.push({...p});
    }
    return groups;
  }
  return {cosine,assign,align,groupAligned};
})();
