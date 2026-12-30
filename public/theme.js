// Share the appearance preference across the workspace and reader tabs.
(()=>{
  const key='lpn-theme',media=matchMedia('(prefers-color-scheme: dark)');
  let preference;try{preference=localStorage.getItem(key)}catch{}
  function apply(){
    const dark=preference==='dark'||(!preference&&media.matches);
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelectorAll('[data-theme-toggle]').forEach(b=>{b.textContent=dark?'Light mode':'Dark mode';b.setAttribute('aria-pressed',String(dark))});
  }
  apply();
  document.addEventListener('DOMContentLoaded',()=>{
    const host=document.querySelector('[data-theme-host]');
    if(host){const b=document.createElement('button');b.type='button';b.className='secondary theme-toggle';b.dataset.themeToggle='';host.append(b)}
    apply();
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('[data-theme-toggle]'))return;
    preference=document.documentElement.dataset.theme==='dark'?'light':'dark';
    try{localStorage.setItem(key,preference)}catch{}apply();
  });
  media.addEventListener('change',()=>{if(!preference)apply()});
  window.addEventListener('storage',e=>{if(e.key===key){preference=e.newValue;apply()}});
})();
