// Compare anonymous speaker labels with an annotated reference.
export function scoreDiarization(reference,predicted,duration,teacherSpeaker=null,options={}){
  const refs=[...new Set(reference.map(s=>String(s.speaker)))];
  const preds=[...new Set(predicted.map(s=>String(s.speaker)))];
  if(!refs.length)throw Error('Reference must contain speaker turns.');
  const matrix=preds.map(()=>refs.map(()=>0)),frames=[];
  const boundaries=reference.flatMap(s=>[s.start,s.end]),step=.02,collar=options.collarSeconds??0;
  let total=0,miss=0,falseAlarm=0,overlap=0;
  const count=Math.ceil(duration/step),excluded=new Uint8Array(count);
  const index=t=>Math.max(0,Math.min(count,Math.ceil(t/step-.5)));
  for(const b of boundaries)excluded.fill(1,index(b-collar),index(b+collar));
  function raster(segments,labels){
    const frames=Array.from({length:count},()=>[]),map=new Map(labels.map((s,i)=>[s,i]));
    for(const s of segments){
      const label=map.get(String(s.speaker));
      for(let i=index(s.start);i<index(s.end);i++)if(!frames[i].includes(label))frames[i].push(label);
    }
    return frames;
  }
  const referenceFrames=raster(reference,refs),predictedFrames=raster(predicted,preds);
  for(let i=0;i<count;i++){
    if(excluded[i])continue;
    const r=referenceFrames[i],p=predictedFrames[i];
    total+=r.length;miss+=Math.max(0,r.length-p.length);falseAlarm+=Math.max(0,p.length-r.length);
    overlap+=Math.min(r.length,p.length);
    for(const pi of p)for(const ri of r)matrix[pi][ri]++;
    frames.push({r,p});
  }
  if(!total)return null;
  // Hungarian assignment on a square, zero-padded matrix.
  const n=Math.max(refs.length,preds.length),u=Array(n+1).fill(0),v=Array(n+1).fill(0),p=Array(n+1).fill(0),way=Array(n+1).fill(0);
  for(let i=1;i<=n;i++){
    p[0]=i;let j0=0;const min=Array(n+1).fill(Infinity),used=Array(n+1).fill(false);
    do{
      used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
      for(let j=1;j<=n;j++)if(!used[j]){
        const cost=-(matrix[i0-1]?.[j-1]||0)-u[i0]-v[j];
        if(cost<min[j]){min[j]=cost;way[j]=j0}
        if(min[j]<delta){delta=min[j];j1=j}
      }
      for(let j=0;j<=n;j++)if(used[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta;
      j0=j1;
    }while(p[j0]!==0);
    do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0);
  }
  const mapping=Array(preds.length).fill(-1);
  for(let j=1;j<=n;j++)if(p[j]>0&&p[j]<=preds.length&&j<=refs.length)mapping[p[j]-1]=j-1;
  let correct=0,tp=0,fp=0,fn=0;
  const first=predicted.slice().sort((a,b)=>a.start-b.start)[0]?.speaker;
  const teacherIndex=refs.indexOf(String(teacherSpeaker));
  for(const f of frames){
    const matched=new Set(f.p.map(i=>mapping[i]).filter(i=>i>=0));
    correct+=f.r.filter(i=>matched.has(i)).length;
    if(teacherSpeaker!==null&&teacherIndex>=0){
      const isTeacher=f.r.includes(teacherIndex),guess=f.p.some(i=>preds[i]===String(first));
      if(isTeacher&&guess)tp++;else if(guess)fp++;else if(isTeacher)fn++;
    }
  }
  const confusion=Math.max(0,overlap-correct);
  return {der:(miss+falseAlarm+confusion)/total,miss:miss/total,falseAlarm:falseAlarm/total,
    confusion:confusion/total,referenceSpeakers:refs.length,predictedSpeakers:preds.length,
    mapping:Object.fromEntries(preds.map((s,i)=>[s,refs[mapping[i]]??null])),
    firstSpeakerTeacherF1:teacherSpeaker!==null&&teacherIndex>=0&&2*tp+fp+fn?2*tp/(2*tp+fp+fn):null,
    referenceSpeakerSeconds:total*step,collarSeconds:collar,frameSeconds:step};
}
