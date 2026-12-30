// Speech remains separate until the listener identifies its role.
globalThis.LectureReview=(()=>{
  function segment(text){return {id:crypto.randomUUID(),text:String(text).trim(),role:'pending'}}
  function accepted(segments){return (segments||[]).filter(s=>s.role==='teacher'&&s.text.trim()).map(s=>s.text.trim()).join('\n')}
  function pending(segments){return (segments||[]).filter(s=>s.role==='pending'&&s.text.trim()).length}
  function groups(segments,limit=180){
    const out=[];let group=[],size=0;
    const flush=()=>{if(group.length)out.push(group);group=[];size=0};
    for(const s of segments||[]){
      if(s.role!=='pending'||!s.text.trim()){flush();continue}
      const n=s.text.trim().split(/\s+/).length;
      if(group.length&&(size+n>limit||group.length>=30))flush();
      group.push(s);size+=n;
    }
    flush();return out;
  }
  function decide(segments,ids,role){
    if(!['teacher','student'].includes(role))return 0;
    const selected=new Set(ids);let count=0;
    for(const s of segments||[])if(s.role==='pending'&&selected.has(s.id)){s.role=role;count++}
    return count;
  }
  function split(s,position){
    const text=s.text,at=Math.max(0,Math.min(text.length,position));
    const left=text.slice(0,at).trim(),right=text.slice(at).trim();
    return left&&right?[segment(left),segment(right)]:null;
  }
  return {segment,accepted,pending,groups,decide,split};
})();
