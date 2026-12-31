(()=>{
  try{
    if(sessionStorage.getItem('lpn-intro-arrival')==='1'){
      sessionStorage.removeItem('lpn-intro-arrival');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        document.documentElement.classList.add('intro-arriving');
        document.addEventListener('DOMContentLoaded',()=>setTimeout(()=>document.documentElement.classList.remove('intro-arriving'),750));
      }
    }
  }catch{}
})();

