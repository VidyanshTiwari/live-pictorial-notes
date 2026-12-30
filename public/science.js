// Conservative suggestions. The original transcript is always retained.
globalThis.ScienceNotes=(()=>{
  const elements={hydrogen:'H',helium:'He',lithium:'Li',carbon:'C',nitrogen:'N',oxygen:'O',fluorine:'F',sodium:'Na',magnesium:'Mg',aluminium:'Al',aluminum:'Al',silicon:'Si',phosphorus:'P',sulfur:'S',sulphur:'S',chlorine:'Cl',potassium:'K',calcium:'Ca',iron:'Fe',copper:'Cu',zinc:'Zn',bromine:'Br',iodine:'I'};
  const symbols=new Set(Object.values(elements));
  const numbers={one:1,two:2,to:2,three:3,four:4,for:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  const subs='₀₁₂₃₄₅₆₇₈₉';
  function sub(n){return String(n).replace(/\d/g,d=>subs[Number(d)])}
  function suggest(text){
    const result=[];
    // Read only contiguous explicit element symbols or names with at least one count.
    const tokens=[...String(text).matchAll(/[A-Za-z]+|\d+|[^\s]/g)];
    const element=t=>symbols.has(t)?t:elements[t.toLowerCase()]||null;
    const count=t=>/^\d{1,2}$/.test(t)?Number(t):numbers[t.toLowerCase()];
    for(let i=0;i<tokens.length;i++){
      if(!element(tokens[i][0]))continue;
      let j=i,parts=[],counts=0;
      while(j<tokens.length&&parts.length<8){
        const el=element(tokens[j][0]);if(!el)break;
        if(j>i&&String(text).slice(tokens[j-1].index+tokens[j-1][0].length,tokens[j].index).trim())break;
        j++;
        const n=j<tokens.length?count(tokens[j][0]):undefined;
        if(n!==undefined&&n>0&&n<=99){parts.push(el+(n===1?'':sub(n)));counts++;j++}
        else parts.push(el);
      }
      if(parts.length>=2&&counts){
        const raw=String(text).slice(tokens[i].index,tokens[j-1].index+tokens[j-1][0].length);
        result.push({spoken:raw,formatted:parts.join('')});i=j-1;
      }
    }
    // Preserve formulas already written with digits.
    for(const m of String(text).matchAll(/\b(?:[A-Z][a-z]?\d*){2,}(?:[⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉]+)?\b/g)){
      const parts=m[0].match(/[A-Z][a-z]?\d*/g)||[];
      if(!parts.every(p=>symbols.has(p.replace(/\d/g,'')))||! /\d/.test(m[0]))continue;
      const formatted=m[0].replace(/\d+/g,sub);
      if(!result.some(r=>r.formatted===formatted))result.push({spoken:m[0],formatted});
    }
    return result.filter((r,i,a)=>a.findIndex(x=>x.formatted===r.formatted)===i);
  }
  function candidates(text){
    const list=suggest(text);
    for(const m of String(text).matchAll(/\b([a-zA-Z]) (squared|cubed)\b/g)){
      list.push({spoken:m[0],formatted:m[1]+(m[2].toLowerCase()==='squared'?'²':'³')});
    }
    for(const m of String(text).matchAll(/\b([a-zA-Z]) equals ([a-zA-Z]) (?:times|multiplied by) ([a-zA-Z])\b/g)){
      list.push({spoken:m[0],formatted:m[1]+' = '+m[2]+' × '+m[3]});
    }
    return list.filter((r,i,a)=>a.findIndex(x=>x.formatted===r.formatted)===i);
  }
  function key(r){return encodeURIComponent(JSON.stringify([r.spoken,r.formatted]))}
  function controls(id,decision){
    if(decision)return '<span class="hint">'+(decision==='confirmed'?'Confirmed':'Dismissed')+'</span> <button type="button" class="text-button" data-formula-key="'+escape(id)+'" data-formula-decision="reset">Undo</button>';
    return '<button type="button" class="secondary" data-formula-key="'+escape(id)+'" data-formula-decision="confirmed">Confirm</button> <button type="button" class="text-button" data-formula-key="'+escape(id)+'" data-formula-decision="dismissed">Dismiss</button>';
  }
  function html(text,decisions){
    const list=candidates(text);if(!list.length)return '';
    return '<div class="formula-note"><strong>Formula suggestions · check against the lecture</strong>'+list.map(r=>{
      const id=key(r);return '<div class="formula-item"><span>'+escape(r.spoken)+'</span> → <b>'+escape(r.formatted)+'</b> '+
        (decisions?'<span class="formula-controls">'+controls(id,decisions[id])+'</span>':'')+'</div>';
    }).join('')+'</div>';
  }
  function escape(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  return {suggest,candidates,key,controls,html};
})();
