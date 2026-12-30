import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function environment({audio=true,surface='browser'}={}){
  const calls=[],texts=[];
  const track=type=>({type,addEventListener(){},stop(){calls.push('stop')},getSettings:()=>({displaySurface:surface})});
  const a=track('audio'),v=track('video');
  const stream={getAudioTracks:()=>audio?[a]:[],getVideoTracks:()=>[v],getTracks:()=>audio?[a,v]:[v]};
  class Worker {
    postMessage(m){calls.push(m.type);queueMicrotask(()=>this.onmessage({data:m.type==='init'?{type:'ready'}:{type:'result',id:m.id,text:'Water evaporates when it absorbs heat.'}}))}
    terminate(){}
  }
  class AudioContext {
    constructor(){this.sampleRate=48000;this.state='running';this.audioWorklet={addModule:async()=>{}};this.destination={}}
    createMediaStreamSource(){return {connect(){},disconnect(){}}}
    createGain(){return {gain:{value:1},connect(){},disconnect(){}}}
    async resume(){} async close(){this.state='closed'}
  }
  class AudioWorkletNode {constructor(){this.port={}} connect(){} disconnect(){}}
  class MediaStream {constructor(tracks){this.tracks=tracks}}
  const ctx=vm.createContext({window:{isSecureContext:true},navigator:{mediaDevices:{
    getDisplayMedia:async()=>{calls.push('display');return stream},getUserMedia:async()=>{calls.push('mic');return stream}
  }},Worker,AudioContext,AudioWorkletNode,MediaStream,Float32Array});
  for(const file of ['local-speech.js','visuals.js','reader-pages.js'])
    vm.runInContext(fs.readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),ctx);
  const capture=new ctx.LocalSpeech({onText:t=>texts.push(t),onStatus(){},onError:e=>{throw Error(e)}});
  return {capture,calls,texts,ctx};
}
test('shared audio reaches transcription and then the pictorial page builder',async()=>{
  const {capture,calls,texts,ctx}=environment();
  await capture.start('tab','auto','base');
  capture.collect(new Float32Array(48000*6).fill(.1));
  capture.collect(new Float32Array(48000));
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(calls.includes('display'));assert.ok(calls.includes('transcribe'));
  assert.equal(texts[0],'Water evaporates when it absorbs heat.');
  ctx.transcript=texts[0];
  const pages=vm.runInContext('ReaderPages.build(LectureVisuals.build(transcript).scenes)',ctx);
  assert.equal(pages[0].type,'visual');assert.equal(pages[1].text,texts[0]);
  await capture.stop();
});
test('tab capture rejects missing audio and non-tab surfaces',async()=>{
  await assert.rejects(environment({audio:false}).capture.start('tab','auto'),/No audio/);
  await assert.rejects(environment({surface:'window'}).capture.start('tab','auto'),/browser tab/);
});
