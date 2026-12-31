// Show the cover on a phone's first direct visit to the workspace.
(()=>{
  const url=new URL(location.href);
  if(url.searchParams.get('from')==='cover'){
    try{sessionStorage.setItem('lpn-cover-entered','1')}catch{}
    url.searchParams.delete('from');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    return;
  }
  const phone=/Android.*Mobile|iPhone|iPod/i.test(navigator.userAgent)||
    matchMedia('(max-width: 600px) and (pointer: coarse)').matches;
  if(!phone)return;
  let entered=false;
  try{entered=sessionStorage.getItem('lpn-cover-entered')==='1'}catch{}
  if(!entered)location.replace('/');
})();
