// Share appearance and the ambient light setting across workspace and reader tabs.
(()=>{
  const key='lpn-theme',lightKey='lpn-ambient-light';
  let preference,light;
  try{preference=localStorage.getItem(key);light=localStorage.getItem(lightKey)}catch{}
  function apply(){
    const dark=preference==='dark',on=light!=='off';
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.documentElement.dataset.ambient=on?'on':'off';
    document.querySelectorAll('[data-theme-toggle]').forEach(b=>{
      const label=dark?'Light mode':'Dark mode',text=b.querySelector('[data-theme-label]');
      if(text){text.textContent=label;b.setAttribute('aria-label',label)}else b.textContent=label;
      b.setAttribute('aria-pressed',String(dark));
    });
    const pull=document.querySelector('.ambient-pull');
    if(pull){
      pull.hidden=!dark;
      pull.setAttribute('aria-label',on?'Turn ambient light off':'Turn ambient light on');
      pull.setAttribute('aria-pressed',String(on));
    }
  }
  apply();
  document.addEventListener('DOMContentLoaded',()=>{
    const host=document.querySelector('[data-theme-host]');
    if(host){const b=document.createElement('button');b.type='button';b.className='secondary theme-toggle';b.dataset.themeToggle='';host.append(b)}
    const pull=document.createElement('button');
    pull.type='button';pull.className='ambient-pull';pull.hidden=true;
    pull.innerHTML='<span class="ambient-cord" aria-hidden="true"></span><span class="ambient-knob" aria-hidden="true"></span>';
    document.body.append(pull);
    apply();
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('.ambient-pull')){
      light=light==='off'?'on':'off';
      try{localStorage.setItem(lightKey,light)}catch{}apply();return;
    }
    if(!e.target.closest('[data-theme-toggle]'))return;
    preference=document.documentElement.dataset.theme==='dark'?'light':'dark';
    try{localStorage.setItem(key,preference)}catch{}apply();
  });
  window.addEventListener('storage',e=>{
    if(e.key===key){preference=e.newValue;apply()}
    if(e.key===lightKey){light=e.newValue;apply()}
  });
})();
