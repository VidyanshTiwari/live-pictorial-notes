const tokenize=s=>String(s??'').normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[];
export function wordErrors(reference,hypothesis){
  const a=tokenize(reference),b=tokenize(hypothesis);
  let row=Array.from({length:b.length+1},(_,i)=>({s:0,d:0,i,n:i}));
  for(let x=1;x<=a.length;x++){
    const next=[{s:0,d:x,i:0,n:x}];
    for(let y=1;y<=b.length;y++){
      const same=a[x-1]===b[y-1],diag=row[y-1],up=row[y],left=next[y-1];
      const choices=[
        {s:diag.s+(same?0:1),d:diag.d,i:diag.i,n:diag.n+(same?0:1)},
        {s:up.s,d:up.d+1,i:up.i,n:up.n+1},
        {s:left.s,d:left.d,i:left.i+1,n:left.n+1}
      ];
      next.push(choices.reduce((best,c)=>c.n<best.n?c:best));
    }
    row=next;
  }
  const e=row[b.length];
  return {referenceWords:a.length,substitutions:e.s,deletions:e.d,insertions:e.i,errors:e.n,wer:a.length?e.n/a.length:null};
}
export function formulaErrors(reference=[],predicted=[]){
  const normalize=s=>String(s).normalize('NFC').replace(/\s+/g,'');
  const r=new Map(),p=new Map();
  for(const x of reference){if(!x.id||r.has(x.id))throw Error('Reference formula IDs must be unique.');r.set(x.id,normalize(x.text))}
  for(const x of predicted){if(!x.id||p.has(x.id))throw Error('Predicted formula IDs must be unique.');p.set(x.id,normalize(x.text))}
  let correct=0,wrong=0,missing=0,extra=0;
  for(const [id,t] of r){if(!p.has(id))missing++;else if(p.get(id)===t)correct++;else wrong++}
  for(const id of p.keys())if(!r.has(id))extra++;
  return {reference:r.size,correct,wrong,missing,extra,exactRecall:r.size?correct/r.size:null};
}
export function validateDataset(data){
  if(!Array.isArray(data.recordings)||!data.recordings.length)throw Error('Provide recordings.');
  const ids=new Set(),sessions=new Map();
  for(const r of data.recordings){
    if(!r.id||ids.has(r.id)||!r.sessionId||!['development','test'].includes(r.split))throw Error('Each recording needs a unique id, sessionId and development/test split.');
    ids.add(r.id);
    if(sessions.has(r.sessionId)&&sessions.get(r.sessionId)!==r.split)throw Error('A session cannot appear in both splits.');
    sessions.set(r.sessionId,r.split);
    if(!Number.isFinite(r.durationSeconds)||r.durationSeconds<=0)throw Error('Invalid duration.');
    if(r.reference?.verified!==true)throw Error('Reference must be independently checked and marked verified.');
    for(const segments of [r.reference.segments,...(r.runs||[]).map(x=>x.segments)]){
      if(segments==null)continue;
      if(!Array.isArray(segments)||segments.some(s=>!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<0||s.end<=s.start||s.end>r.durationSeconds+.01||s.speaker==null))throw Error('Invalid speaker interval.');
    }
    if(!Array.isArray(r.runs)||!r.runs.length||new Set(r.runs.map(x=>x.model)).size!==r.runs.length||r.runs.some(x=>!x.model))throw Error('Provide unique model runs per recording.');
  }
}

import {scoreDiarization} from './speaker-score.mjs';
export function evaluate(data,split='test'){
  validateDataset(data);
  if(!['development','test'].includes(split))throw Error('Invalid split.');
  const recordings=data.recordings.filter(r=>r.split===split);
  if(!recordings.length)throw Error('No recordings in selected split.');
  const results=[],aggregates=new Map();
  for(const r of recordings)for(const run of r.runs){
    const ref=r.reference;
    const words=typeof ref.transcript==='string'&&typeof run.transcript==='string'?wordErrors(ref.transcript,run.transcript):null;
    const speakers=ref.segments?.length&&Array.isArray(run.segments)?scoreDiarization(ref.segments,run.segments,r.durationSeconds):null;
    const formulas=Array.isArray(ref.formulas)&&Array.isArray(run.formulas)?formulaErrors(ref.formulas,run.formulas):null;
    const seconds=Number.isFinite(run.processingSeconds)&&run.processingSeconds>=0?run.processingSeconds:null;
    results.push({recording:r.id,model:run.model,words,speakers,formulas,processingSeconds:seconds,
      realTimeFactor:seconds===null?null:seconds/r.durationSeconds});
    const a=aggregates.get(run.model)||{model:run.model,recordings:0,wordErrors:0,referenceWords:0,
      speakerErrorSeconds:0,referenceSpeakerSeconds:0,formulaCorrect:0,formulaReference:0,formulaExtra:0,
      wordScored:0,speakerScored:0,formulaScored:0};
    a.recordings++;
    if(words){a.wordScored++;a.wordErrors+=words.errors;a.referenceWords+=words.referenceWords}
    if(speakers){a.speakerScored++;a.speakerErrorSeconds+=speakers.der*speakers.referenceSpeakerSeconds;a.referenceSpeakerSeconds+=speakers.referenceSpeakerSeconds}
    if(formulas){a.formulaScored++;a.formulaCorrect+=formulas.correct;a.formulaReference+=formulas.reference;a.formulaExtra+=formulas.extra}
    aggregates.set(run.model,a);
  }
  return {split,recordings:recordings.length,scoring:{speakerCollarSeconds:0,frameSeconds:.02,formulaMatch:'NFC, ignoring whitespace; case and notation preserved'},
    results,models:[...aggregates.values()].map(a=>({...a,wer:a.referenceWords?a.wordErrors/a.referenceWords:null,
      der:a.referenceSpeakerSeconds?a.speakerErrorSeconds/a.referenceSpeakerSeconds:null,
      formulaExactRecall:a.formulaReference?a.formulaCorrect/a.formulaReference:null,
      missingRecordings:recordings.length-a.recordings}))};
}
