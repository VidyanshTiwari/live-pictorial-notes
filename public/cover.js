const enter=document.querySelector('.cover-enter');
let leaving=false,scene;
enter.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  event.preventDefault();if(leaving)return;leaving=true;
  document.documentElement.classList.add('cover-departing');
  scene=document.createElement('div');
  scene.className='intro-scene';scene.setAttribute('aria-hidden','true');
  scene.innerHTML='<span></span><span></span><span></span>';
  document.body.append(scene);
  try{sessionStorage.setItem('lpn-intro-arrival','1')}catch{}
  setTimeout(()=>location.assign(enter.href),620);
});
window.addEventListener('pageshow',()=>{
  leaving=false;scene?.remove();document.documentElement.classList.remove('cover-departing');
});
