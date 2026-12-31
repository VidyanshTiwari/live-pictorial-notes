(()=>{
  const id=new URLSearchParams(location.search).get('session');
  function apply(){
    let sessions=[],folders=[];
    try{sessions=JSON.parse(localStorage.getItem('lpn-sessions')||'[]');folders=JSON.parse(localStorage.getItem('lpn-folders-v1')||'[]')}catch{}
    const note=Array.isArray(sessions)?sessions.find(s=>s.id===id):null;
    const color=note?.color||(Array.isArray(folders)?folders.find(f=>f.id===note?.folderId)?.color:null);
    document.documentElement.dataset.palette=['amber','coral','mint','sky','lavender','rose'].includes(color)?color:'amber';
  }
  apply();
  window.addEventListener('storage',e=>{if(['lpn-sessions','lpn-folders-v1'].includes(e.key))apply()});
})();
