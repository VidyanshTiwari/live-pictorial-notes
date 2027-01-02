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
  const namedFormulas={
    'sulfuric acid':'H₂SO₄','sulphuric acid':'H₂SO₄','hydrochloric acid':'HCl',
    'nitric acid':'HNO₃','carbon dioxide':'CO₂','carbon monoxide':'CO','sodium chloride':'NaCl',
    'ammonium ion':'NH₄⁺','sulfate ion':'SO₄²⁻','sulphate ion':'SO₄²⁻',
    'hydroxide ion':'OH⁻','nitrate ion':'NO₃⁻','calcium carbonate':'CaCO₃'
  };
  function named(text){
    const result=[];
    for(const [name,formatted] of Object.entries(namedFormulas)){
      const re=new RegExp('\\b'+name+'\\b','gi');
      for(const m of String(text).matchAll(re))result.push({spoken:m[0],formatted});
    }
    return result;
  }
  function conflicts(text){
    const source=String(text),result=[];
    const normalize=x=>x.replace(/[₀-₉]/g,c=>String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))
      .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])/g,m=>'^'+[...m].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.includes(c)?'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c):c==='⁺'?'+':'-').join(''))
      .replace(/−/g,'-').replace(/\^/g,'').trim();
    for(const [name,expected] of Object.entries(namedFormulas)){
      const re=new RegExp('\\b'+name+'\\s*(?:\\(\\s*|=\\s*|is\\s+)([A-Z][A-Za-z0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻^+−-]{1,18})','gi');
      for(const m of source.matchAll(re)){
        const observed=m[1];
        if(!/[0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/.test(observed)&&!/^(?:[A-Z][a-z]?){2,4}$/.test(observed))continue;
        if(normalize(observed)!==normalize(expected))result.push({name,observed,expected});
      }
    }
    return result;
  }
  function spokenMath(text){
    const numbers={zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',ten:'10'};
    const number='(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)';
    const term='(?:'+number+'\\s+[a-z](?:\\s+(?:squared|cubed))?|[a-z](?:\\s+(?:squared|cubed))?|'+number+')';
    const op='(?:plus|minus|times|multiplied by|divided by)';
    const re=new RegExp('\\b'+term+'(?:\\s+'+op+'\\s+'+term+')*\\s+equals\\s+'+term+'(?:\\s+'+op+'\\s+'+term+')*\\b','gi');
    const map={plus:'+',minus:'−',times:'×','multiplied by':'×','divided by':'÷',equals:'='};
    function formatSide(side){
      return side.replace(new RegExp('\\b'+number+'\\b','gi'),m=>numbers[m.toLowerCase()]??m)
        .replace(/\b(\d+)\s+([a-z])\b/gi,'$1$2')
        .replace(/\b([a-z0-9]+)\s+(squared|cubed)\b/gi,(_,v,p)=>v+(p.toLowerCase()==='squared'?'²':'³'))
        .replace(/\b(multiplied by|divided by|plus|minus|times|equals)\b/gi,m=>map[m.toLowerCase()]);
    }
    return [...String(text).matchAll(re)].filter(m=>/\b(?:plus|minus|times|multiplied by|divided by|squared|cubed)\b/i.test(m[0]))
      .map(m=>({spoken:m[0],formatted:formatSide(m[0])}));
  }
  function candidates(text){
    const list=[...suggest(text),...named(text),...spokenMath(text)];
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
    const list=candidates(text),warnings=conflicts(text);if(!list.length&&!warnings.length)return '';
    return '<div class="formula-note"><strong>Formula suggestions · check against the lecture</strong>'+warnings.map(w=>'<p>Possible conflict: '+escape(w.name)+' is written as '+escape(w.observed)+'. The usual formula is '+escape(w.expected)+'. Check the audio.</p>').join('')+list.map(r=>{
      const id=key(r);return '<div class="formula-item"><span>'+escape(r.spoken)+'</span> → <b>'+escape(r.formatted)+'</b> '+
        (decisions?'<span class="formula-controls">'+controls(id,decisions[id])+'</span>':'')+'</div>';
    }).join('')+'</div>';
  }
  function escape(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  return {suggest,candidates,conflicts,key,controls,html};
})();
