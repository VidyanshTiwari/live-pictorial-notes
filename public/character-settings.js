// Character customization stays in this browser. Only the cropped face is stored.
globalThis.CharacterSettings=(()=>{
  const key='lpn-character-settings',names=['Pip','Mira','Theo','Nia','Ari','Zoe'];
  function read(){try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return {}}}
  function clean(value={}){
    return {name:String(value.name||'').trim().slice(0,32),
      face:/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value.face||'')?value.face:'',
      outfit:['shirt','sweater','jacket','hoodie'].includes(value.outfit)?value.outfit:'',
      outfitColor:/^#[0-9a-f]{6}$/i.test(value.outfitColor||'')?value.outfitColor:''};
  }
  function apply(base,index){
    const id=((index%names.length)+names.length)%names.length,c=clean(read()[id]);
    return {...base,...c,name:c.name||base.name,outfit:c.outfit||['shirt','sweater','jacket','hoodie','shirt','sweater'][id],
      outfitColor:c.outfitColor||['#83b5a2','#a998d4','#7699ca','#d08b66','#83a7ad','#bc91ad'][id]};
  }
  function save(settings){localStorage.setItem(key,JSON.stringify(settings))}
  return {key,names,read,clean,apply,save};
})();
