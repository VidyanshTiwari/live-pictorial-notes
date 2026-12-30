globalThis.DiarizationClient={
  async analyze(samples){
    const b=new ArrayBuffer(44+samples.length*2),v=new DataView(b);
    const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
    str(0,'RIFF');v.setUint32(4,36+samples.length*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
    v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);
    v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);
    for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,samples[i]))*32767,true);
    const r=await fetch('/api/diarize',{method:'POST',headers:{'Content-Type':'audio/wav'},body:b,signal:AbortSignal.timeout(50000)});
    const result=await r.json();if(!r.ok)throw Error(result.error||'Speaker analysis failed.');return result;
  }
};
