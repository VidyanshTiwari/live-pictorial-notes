function speechSettings(){
  const options=[['tiny','Tiny · fastest'],['base','Base · balanced'],['small','Small · more memory and time']];
  return '<section class="panel"><h2>Speech settings</h2><p>Changes apply when capture is stopped. On-device voice matching estimates stable speaker labels and downloads about 102 MB of model weights on first use.</p>'+
    '<label class="field">Speech model<select id="pref-speech-model">'+options.map(([v,l])=>'<option value="'+v+'" '+(speechPreferences.speechModel===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    '<label class="field"><span><input id="pref-diarization" type="checkbox" '+(speechPreferences.onDeviceSpeakers!==false&&diarizationAvailable?'checked':'')+' '+(!diarizationAvailable?'disabled':'')+'> On-device speaker matching</span></label>'+
    '<p class="hint">Labels are estimates. Overlapping voices and short turns may need review. Audio stays on this device.</p></section>';
}
document.addEventListener('change',e=>{
  const el=e.target;
  if(!['pref-speech-model','pref-diarization'].includes(el.id))return;
  if(el.id==='pref-speech-model')speechPreferences.speechModel=el.value;
  else speechPreferences.onDeviceSpeakers=el.checked&&diarizationAvailable;
  if(current&&!listening&&!localSpeech&&!recorder&&!browserRec){
    current.speechModel=speechPreferences.speechModel;
    current.diarization=speechPreferences.onDeviceSpeakers!==false;save(current);
  }
  try{localStorage.setItem('lpn-speech-preferences',JSON.stringify(speechPreferences))}catch{toast('Could not save speech settings.')}
});
