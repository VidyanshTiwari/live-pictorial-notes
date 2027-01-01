// Lightweight, local playback of the words already present in a note.
globalThis.LessonMotion=(()=>{
  const key='lpn-lesson-motion',defaults={movement:'walk',timing:'both',bubbles:'short'};
  const options={
    movement:[['still','Still'],['gestures','Point and gesture'],['walk','Walk, point and gesture'],['scene','Full scene movement']],
    timing:[['both','Live and replay'],['live','Live animation only'],['manual','Play manually'],['off','Animation off']],
    bubbles:[['short','Short bubbles + full notes'],['full','Full explanation'],['steps','Step-by-step bubbles']]
  };
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function read(){
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'{}'),result={...defaults};
      for(const k of Object.keys(options))if(options[k].some(([v])=>v===saved[k]))result[k]=saved[k];
      return result;
    }catch{return {...defaults}}
  }
  function settings(){
    const p=read(),labels={movement:'Character movement',timing:'Animation timing',bubbles:'Speech bubbles'};
    return '<section class="panel motion-settings"><h2>Animated lessons</h2><p>Choose how characters move and explain. Animation runs in the reader after notes are generated.</p>'+
      Object.entries(options).map(([k,items])=>'<label class="field">'+labels[k]+'<select data-motion-setting="'+k+'">'+
        items.map(([v,l])=>'<option value="'+v+'" '+(p[k]===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>').join('')+
      '<p class="hint">Live and replay animates arriving notes and lets you replay saved pages. Press S in the reader to show the final frame.</p></section>';
  }
  function frames(text,mode){
    const full=String(text||'').trim();
    if(!full)return [''];
    const equation=full.match(/\b\d*[A-Z][A-Za-z0-9₀-₉]*(?:\s*\+\s*\d*[A-Z][A-Za-z0-9₀-₉]*)*\s*(?:=|→|->)\s*\d*[A-Z][A-Za-z0-9₀-₉]*(?:\s*\+\s*\d*[A-Z][A-Za-z0-9₀-₉]*)*/)?.[0];
    if(equation&&mode!=='full'){
      const terms=equation.split(/\s*(?:\+|=|→|->)\s*/).filter(Boolean);
      return [...terms.slice(0,8).map(term=>'Focus on '+term+': '+equation),full];
    }
    if(mode==='full'||/[=→]|\\(?:frac|text|longrightarrow)|\$\$/.test(full))return [full];
    const sentences=(full.match(/[^.!?।]+[.!?।]?/gu)||[full]).map(s=>s.trim()).filter(Boolean);
    if(mode==='steps')return sentences.length?sentences:[full];
    const short=sentences.flatMap(sentence=>{
      const words=sentence.split(/\s+/),parts=[];
      while(words.length>20)parts.push(words.splice(0,20).join(' '));
      if(words.length)parts.push(words.join(' '));return parts;
    });
    return short.length?short:[full];
  }
  const states=new Map();
  let active=null,timer=null,observer=null,root=null,live=false,installed=false;
  function state(id,text){
    const p=read(),parts=frames(text,p.bubbles);
    let s=states.get(id);
    if(!s){s={text,mode:p.bubbles,parts,index:0,playing:false};states.set(id,s)}
    else if(s.text!==text||s.mode!==p.bubbles||s.parts.length!==parts.length){
      const previous=s.parts.length;s.text=text;s.parts=parts;
      s.mode=p.bubbles;
      s.index=s.playing?Math.min(s.index,parts.length-1):Math.min(previous-1,parts.length-1);
      s.index=Math.max(0,s.index);
      if(parts.length>previous)s.needsPlay=true;
    }
    return s;
  }
  function render(text,actor,id,scene,isLive=false){
    const p=read();
    if(p.timing==='off'||(p.timing==='live'&&!isLive))return LectureVisuals.speaker(text,actor);
    const s=state(id,text);
    return '<div class="lesson-player" data-lesson-id="'+esc(id)+'" data-movement="'+p.movement+'">'+
      '<div class="lesson-frame">'+LectureVisuals.speaker(s.parts[s.index]||'',actor)+'</div>'+
      (p.movement==='scene'&&scene?.kind&&LectureVisuals.hasDiagram(scene)?'<div class="lesson-props">'+LectureVisuals.draw(scene)+'</div>':'')+
      '<div class="lesson-controls"><button class="secondary" type="button" data-lesson-action="play">'+(s.playing?'Pause':'Play explanation')+'</button>'+
      '<button class="secondary" type="button" data-lesson-action="prev" aria-label="Previous frame">←</button>'+
      '<span class="lesson-count">Frame '+(s.index+1)+' of '+s.parts.length+'</span>'+
      '<button class="secondary" type="button" data-lesson-action="next" aria-label="Next frame">→</button>'+
      '<button class="text-button" type="button" data-lesson-action="skip">Final frame (S)</button></div>'+
      (p.bubbles!=='full'?'<div class="lesson-full"><strong>Full notes</strong><p>'+esc(text)+'</p></div>':'')+'</div>';
  }
  function element(id){
    return root&&[...root.querySelectorAll('[data-lesson-id]')].find(el=>el.dataset.lessonId===id);
  }
  function paint(id){
    const s=states.get(id),el=element(id);if(!s||!el)return;
    el.classList.toggle('is-playing',s.playing);
    el.querySelector('.speech-bubble').textContent=s.parts[s.index]||'';
    el.querySelector('.lesson-count').textContent='Frame '+(s.index+1)+' of '+s.parts.length;
    el.querySelector('[data-lesson-action=play]').textContent=s.playing?'Pause':s.index===s.parts.length-1?'Replay':'Play explanation';
    el.querySelector('[data-lesson-action=prev]').disabled=s.index===0;
    el.querySelector('[data-lesson-action=next]').disabled=s.index===s.parts.length-1;
  }
  function pause(){
    clearTimeout(timer);timer=null;
    if(active&&states.has(active)){states.get(active).playing=false;paint(active)}
  }
  function tick(id){
    timer=setTimeout(()=>{
      const s=states.get(id);if(!s||active!==id||!s.playing)return;
      if(s.index<s.parts.length-1){s.index++;paint(id);tick(id)}
      else pause();
    },2600);
  }
  function play(id,restart=false){
    pause();const s=states.get(id);if(!s)return;
    active=id;if(restart||s.index>=s.parts.length-1)s.index=0;
    s.playing=true;paint(id);tick(id);
  }
  function action(id,kind){
    const s=states.get(id);if(!s)return;
    if(kind==='play'){if(active===id&&s.playing)pause();else play(id);return}
    pause();active=id;
    if(kind==='skip')s.index=s.parts.length-1;
    if(kind==='prev')s.index=Math.max(0,s.index-1);
    if(kind==='next')s.index=Math.min(s.parts.length-1,s.index+1);
    paint(id);
  }
  function mount(container,isLive){
    root=container;live=isLive;
    if(observer)observer.disconnect();
    const players=[...root.querySelectorAll('[data-lesson-id]')];
    players.forEach(el=>paint(el.dataset.lessonId));
    if(active&&!element(active)){pause();active=null}
    const p=read();
    if(live&&p.timing!=='manual'&&p.bubbles!=='steps'&&active&&states.get(active)?.needsPlay&&element(active)){
      states.get(active).needsPlay=false;play(active);
    }
    function entered(id){
      if(active===id)return;
      pause();active=id;
      if(live&&p.timing!=='manual'&&p.bubbles!=='steps')play(id,true);
    }
    if(players.length===1)entered(players[0].dataset.lessonId);
    else if(players.length&&typeof IntersectionObserver!=='undefined'){
      observer=new IntersectionObserver(entries=>{
        const best=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
        if(best)entered(best.target.dataset.lessonId);
      },{threshold:[.4,.7]});
      players.forEach(el=>observer.observe(el));
    }
    if(!installed){
      installed=true;
      document.addEventListener('click',e=>{
        const b=e.target.closest('[data-lesson-action]');if(!b)return;
        const player=b.closest('[data-lesson-id]');if(player)action(player.dataset.lessonId,b.dataset.lessonAction);
      });
      document.addEventListener('keydown',e=>{
        if(e.key.toLowerCase()!=='s'||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,textarea,select,[contenteditable=true]'))return;
        if(active){e.preventDefault();action(active,'skip')}
      });
    }
  }
  if(typeof document!=='undefined')document.addEventListener('change',e=>{
    const k=e.target.dataset?.motionSetting;if(!k||!options[k]?.some(([v])=>v===e.target.value))return;
    const p=read();p[k]=e.target.value;
    try{localStorage.setItem(key,JSON.stringify(p))}catch{}
  });
  return {read,settings,frames,render,mount};
})();
