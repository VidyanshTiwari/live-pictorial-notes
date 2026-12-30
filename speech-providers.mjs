// Optional local-server adapters. Credentials stay on the server.
export function providerStatus(env){
  return {openai:Boolean(env.OPENAI_API_KEY),google:Boolean(env.GOOGLE_SPEECH_ACCESS_TOKEN),azure:Boolean(env.AZURE_SPEECH_KEY&&/^[a-z0-9-]+$/.test(env.AZURE_SPEECH_REGION||''))};
}
export async function transcribeProvider(provider,wav,language,terms,env,request=fetch){
  if(!providerStatus(env)[provider])throw Error('This provider is not configured.');
  const locale=['en-IN','en-US','hi-IN'].includes(language)?language:'en-IN';
  const hints=String(terms||'').slice(0,1000);
  let response;
  if(provider==='openai'){
    const form=new FormData();
    form.append('file',new Blob([wav],{type:'audio/wav'}),'lecture.wav');
    form.append('model','gpt-transcribe');
    if(hints)form.append('prompt','Lecture terminology: '+hints);
    response=await request('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY},body:form,signal:AbortSignal.timeout(90000)});
  }else if(provider==='google'){
    response=await request('https://speech.googleapis.com/v1/speech:recognize',{method:'POST',headers:{Authorization:'Bearer '+env.GOOGLE_SPEECH_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({
      config:{encoding:'LINEAR16',sampleRateHertz:16000,languageCode:locale,enableAutomaticPunctuation:true,
        ...(hints?{speechContexts:[{phrases:hints.split(',').map(s=>s.trim()).filter(Boolean)}]}:{})},
      audio:{content:Buffer.from(wav).toString('base64')}
    }),signal:AbortSignal.timeout(90000)});
  }else if(provider==='azure'){
    response=await request('https://'+env.AZURE_SPEECH_REGION+'.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language='+locale+'&format=detailed',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':env.AZURE_SPEECH_KEY,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000'},body:wav,signal:AbortSignal.timeout(90000)});
  }else throw Error('Unknown provider.');
  if(!response.ok)throw Error('Provider returned HTTP '+response.status+'. Check its configuration and billing.');
  const data=await response.json();
  if(provider==='google')return (data.results||[]).map(r=>r.alternatives?.[0]?.transcript||'').join(' ').trim();
  if(provider==='azure')return data.NBest?.[0]?.Display||data.DisplayText||'';
  return data.text||'';
}
