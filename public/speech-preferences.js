function speechSettings(){
  const options=[['tiny','Tiny · fastest'],['base','Base · balanced'],['small','Small · more memory and time']];
  return '<section class="panel"><h2>Speech settings</h2><p>Change the speech model and experimental speaker hints here. Changes apply to new sessions and the current session when capture is stopped.</p>'+
    '<label class="field">Speech model<select id="pref-speech-model">'+options.map(([v,l])=>'<option value="'+v+'" '+(speechPreferences.speechModel===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    '<label class="field"><span><input id="pref-diarization" type="checkbox" '+(speechPreferences.diarization&&diarizationAvailable?'checked':'')+' '+(!diarizationAvailable?'disabled':'')+'> Experimental speaker hints</span></label>'+
    '<p class="hint">'+(diarizationAvailable?'Speaker labels restart each chunk and need review.':'Speaker hints require the local server and installed models.')+' <a href="/speaker-guide.html" target="_blank" rel="noopener">Learn more</a></p></section>';
}
document.addEventListener('change',e=>{
  const el=e.target;
  if(!['pref-speech-model','pref-diarization'].includes(el.id))return;
  if(el.id==='pref-speech-model')speechPreferences.speechModel=el.value;
  else speechPreferences.diarization=el.checked&&diarizationAvailable;
  if(current&&!listening&&!localSpeech&&!recorder&&!browserRec){
    current.speechModel=speechPreferences.speechModel;
    current.diarization=!!speechPreferences.diarization;save(current);
  }
  try{localStorage.setItem('lpn-speech-preferences',JSON.stringify(speechPreferences))}catch{toast('Could not save speech settings.')}
});
