// Open a library item by expanding it into the workspace.
window.NoteTransitions=(()=>{
  let active=null;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function open(change,trigger){
    const card=trigger?.closest('.library-row,.note-card')||trigger;
    const content=document.querySelector('#content');
    if(!card||!content||reduced()||!Element.prototype.animate){change();return}
    const from=card.getBoundingClientRect();
    if(!from.width||!from.height){change();return}
    const title=card.querySelector('strong,h3')?.textContent||trigger.textContent.trim();
    const titleRect=(card.querySelector('strong,h3')||card).getBoundingClientRect();
    active?.remove();
    const panel=document.createElement('div');
    panel.className='note-morph';panel.setAttribute('aria-hidden','true');panel.inert=true;
    const heading=document.createElement('span');heading.className='note-morph-title';heading.textContent=title;
    Object.assign(panel.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
    document.body.append(panel);active=panel;
    const fromColor=getComputedStyle(panel).backgroundColor;
    change();
    const toColor=getComputedStyle(panel).backgroundColor;
    const area=content.getBoundingClientRect();
    const field=content.querySelector('#title')?.getBoundingClientRect();
    const left=Math.max(0,area.left),top=Math.max(0,area.top);
    const width=Math.min(area.width,innerWidth-left),height=Math.max(1,Math.min(190,innerHeight-top));
    const animation=panel.animate([
      {left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px',borderRadius:'12px',backgroundColor:fromColor,opacity:1},
      {opacity:1,offset:.72},
      {left:left+'px',top:top+'px',width:width+'px',height:height+'px',borderRadius:'16px',backgroundColor:toColor,opacity:0}
    ],{duration:600,easing:'cubic-bezier(.22,.8,.2,1)',fill:'both'});
    Object.assign(heading.style,{left:titleRect.left+'px',top:titleRect.top+'px'});
    document.body.append(heading);
    if(field){
      const endX=field.left+11-titleRect.left,endY=field.top+11-titleRect.top;
      heading.animate([{transform:'translate(0,0)',opacity:1},{transform:'translate('+endX+'px,'+endY+'px)',opacity:0}],{duration:540,easing:'cubic-bezier(.22,.8,.2,1)',fill:'both'});
    }
    content.classList.add('note-reveal');
    const cleanup=()=>{panel.remove();heading.remove();content.classList.remove('note-reveal');if(active===panel)active=null};
    animation.finished.then(cleanup,cleanup);
  }
  return {open};
})();
