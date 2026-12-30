// Suggestions are always reviewed. No transcript is changed by detection.
globalThis.ScientificReview=(()=>{
  const subjects={
    Chemistry:['stoichiometry','electronegativity','enthalpy','equilibrium','molarity','sulfate','phosphate','hydrochloric acid','sulfuric acid'],
    Physics:['acceleration','momentum','electromagnetism','capacitance','refraction','wavelength','kinetic energy'],
    Mathematics:['differentiation','integration','eigenvalue','eigenvector','logarithm','trigonometry','matrix'],
    Biology:['photosynthesis','chloroplast','mitochondria','cytoplasm','cell membrane','chromosome'],
    Engineering:['thermodynamics','resistance','inductance','semiconductor','stress','strain','torque']
  };
  const compounds={'water':'H₂O','carbon dioxide':'CO₂','carbon monoxide':'CO','sulfuric acid':'H₂SO₄','sulphuric acid':'H₂SO₄','hydrochloric acid':'HCl','sodium chloride':'NaCl','glucose':'C₆H₁₂O₆','ammonia':'NH₃','calcium carbonate':'CaCO₃','sodium hydroxide':'NaOH','nitric acid':'HNO₃','sulfate ion':'SO₄²⁻','sulphate ion':'SO₄²⁻','nitrate ion':'NO₃⁻','hydrogen peroxide':'H₂O₂'};
  const elements={hydrogen:'H',helium:'He',lithium:'Li',carbon:'C',nitrogen:'N',oxygen:'O',fluorine:'F',sodium:'Na',magnesium:'Mg',aluminium:'Al',aluminum:'Al',silicon:'Si',phosphorus:'P',sulfur:'S',sulphur:'S',chlorine:'Cl',potassium:'K',calcium:'Ca',iron:'Fe',copper:'Cu',zinc:'Zn',bromine:'Br',iodine:'I'};
  const symbols=new Set(Object.values(elements));
  const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  const subs='₀₁₂₃₄₅₆₇₈₉',sub=n=>String(n).replace(/\d/g,d=>subs[Number(d)]);
  const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function config(subject='Chemistry',extra='',aliases=''){
    const terms=[...(subjects[subject]||[]),...String(extra).split(/[,\n]/)].map(s=>s.trim()).filter(Boolean).slice(0,100);
    const pairs=String(aliases).split('\n').map(s=>s.split(/\s*=>\s*/)).filter(a=>a.length===2&&a.every(v=>v.trim()&&v.length<=80)).map(a=>a.map(s=>s.trim())).slice(0,100);
    return {subject,terms:[...new Set(terms)],pairs};
  }
  function distance(a,b){
    let row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next}
    return row[b.length];
  }
  function suggestions(text,settings=config()){
    text=String(text);const out=[];
    function add(start,end,replacement,kind){
      const original=text.slice(start,end);
      if(!replacement||original===replacement||out.some(s=>start<s.end&&end>s.start))return;
      out.push({start,end,original,replacement,kind});
    }
    function phrase(term,replace,kind){
      const re=new RegExp('(?<![\\p{L}\\p{N}])'+escapeRE(term)+'(?![\\p{L}\\p{N}])','giu');
      for(const m of text.matchAll(re))add(m.index,m.index+m[0].length,replace,kind);
    }
    for(const [heard,intended] of settings.pairs||[])phrase(heard,intended,'Vocabulary alias');
    if(settings.subject==='Chemistry'){
      // Hybrid orbital labels are case-sensitive and are not molecular formulas.
      for(const m of text.matchAll(/\b[sS]\s*[pP]\s*\^?\s*([123¹²³]|one|two|three)(?![\p{L}\p{N}])/giu)){
        const context=text.slice(Math.max(0,m.index-150),Math.min(text.length,m.index+m[0].length+150));
        if(!/hybridi[sz]|hybrid|orbital/i.test(context))continue;
        const n=({one:1,two:2,three:3,'¹':1,'²':2,'³':3})[m[1].toLowerCase()]||Number(m[1]);
        add(m.index,m.index+m[0].length,'sp'+['','¹','²','³'][n],'Hybrid orbital notation');
      }
      const plain=s=>s.normalize('NFKC').replace(/−/g,'-').replace(/⁺/g,'+').replace(/⁻/g,'-');
      // A named compound followed by an explicit formula can be checked for disagreement.
      for(const [name,formula] of Object.entries(compounds).sort((a,b)=>b[0].length-a[0].length)){
        const re=new RegExp('\\b'+escapeRE(name)+'\\s+(?:is|equals)\\s+([A-Z][A-Za-z0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)(?=\\s|[.,;:]|$)','giu');
        for(const m of text.matchAll(re)){
          const written=m[1],start=m.index+m[0].lastIndexOf(written);
          const sameLetters=plain(written).toLowerCase()===plain(formula).toLowerCase();
          if((/\d|[₀-₉]/.test(written)||sameLetters)&&plain(written)!==plain(formula))
            add(start,start+written.length,formula,'Check formula against named substance');
        }
      }
      const tokens=[...text.matchAll(/[A-Za-z]+|\d+|[^\s]/g)];
      const letterNames={aitch:'H',aych:'H',ess:'S',oh:'O',see:'C',en:'N',kay:'K'};
      const element=t=>symbols.has(t)?t:elements[t.toLowerCase()]||letterNames[t.toLowerCase()]||null;
      const count=t=>/^\d{1,2}$/.test(t)?Number(t):numbers[t.toLowerCase()];
      for(let i=0;i<tokens.length;i++){
        if(i>0&&tokens[i].index===tokens[i-1].index+tokens[i-1][0].length&&/[A-Za-z0-9]/.test(tokens[i-1][0]))continue;
        let j=i,parts=[],counts=0;
        while(j<tokens.length&&parts.length<8){
          if(j>i&&!/^\s+$/.test(text.slice(tokens[j-1].index+tokens[j-1][0].length,tokens[j].index)))break;
          const el=element(tokens[j][0]);if(!el)break;
          j++;const n=j<tokens.length&&/^\s+$/.test(text.slice(tokens[j-1].index+tokens[j-1][0].length,tokens[j].index))?count(tokens[j][0]):undefined;
          if(n>=1&&n<=99){parts.push(el+(n===1?'':sub(n)));counts++;j++}else parts.push(el);
          if(j<tokens.length&&/[^\s]/.test(text.slice(tokens[j-1].index+tokens[j-1][0].length,tokens[j].index)))break;
        }
        if(parts.length>=2&&counts){
          add(tokens[i].index,tokens[j-1].index+tokens[j-1][0].length,parts.join(''),'Spoken formula');i=j-1;
        }
      }
      for(const m of text.matchAll(/\b([A-Z][A-Za-z0-9()]*?)(?:\s+\^?\s*|\s*\^\s*)([1-9])\s*([+−-])(?=\s|[.,;:]|$)/g)){
        const body=m[1],parts=body.match(/[A-Z][a-z]?\d*/g)||[];
        if(!parts.length||!parts.every(p=>symbols.has(p.replace(/\d/g,''))))continue;
        const sup='⁰¹²³⁴⁵⁶⁷⁸⁹';
        add(m.index,m.index+m[0].length,body.replace(/\d+/g,sub)+(m[2]==='1'?'':sup[Number(m[2])])+(m[3]==='+'?'⁺':'⁻'),'Ion charge formatting');
      }
      for(const m of text.matchAll(/\b([A-Z][A-Za-z0-9()]*)([+−-])(?=\s|[.,;:]|$)/g)){
        const parts=m[1].match(/[A-Z][a-z]?\d*/g)||[];
        if(parts.length&&parts.every(p=>symbols.has(p.replace(/\d/g,''))))
          add(m.index,m.index+m[0].length,m[1].replace(/\d+/g,sub)+(m[2]==='+'?'⁺':'⁻'),'Ion charge formatting');
      }
      for(const m of text.matchAll(/\b(?:[A-Z][a-z]?\d*|\([A-Za-z0-9]+\)\d+){2,}\b/g)){
        const parts=m[0].match(/[A-Z][a-z]?\d*/g)||[];
        if(/\d/.test(m[0])&&parts.length&&parts.every(p=>symbols.has(p.replace(/\d/g,''))))
          add(m.index,m.index+m[0].length,m[0].replace(/\d+/g,sub),'Formula formatting');
      }
      for(const m of text.matchAll(/\b(?:[A-Z][a-z]?\d*){2,}\b/g)){
        const parts=m[0].match(/[A-Z][a-z]?\d*/g)||[];
        if(/\d/.test(m[0])&&parts.every(p=>symbols.has(p.replace(/\d/g,''))))add(m.index,m.index+m[0].length,m[0].replace(/\d+/g,sub),'Formula formatting');
      }
      for(const [name,formula] of Object.entries(compounds).sort((a,b)=>b[0].length-a[0].length)){
        const re=new RegExp('(?<![\\p{L}\\p{N}])'+escapeRE(name)+'(?![\\p{L}\\p{N}])','giu');
        for(const m of text.matchAll(re)){
          const after=text.slice(m.index+m[0].length);
          if(/^\s+(?:is|equals)\b/i.test(after)||/^\s*\(/.test(after))continue;
          add(m.index,m.index+m[0].length,m[0]+' ('+formula+')','Add formula for named substance');
        }
      }
      // Offer a spelling repair for a near-miss compound name, with one exact word.
      const words=[...text.matchAll(/[A-Za-z]+/g)];
      for(const name of Object.keys(compounds).filter(n=>n.includes(' '))){
        const target=name.split(' ');
        for(let i=0;i<=words.length-target.length;i++){
          const part=words.slice(i,i+target.length);
          if(part.some((w,j)=>j&&/[^\s]/.test(text.slice(part[j-1].index+part[j-1][0].length,w.index))))continue;
          if(Object.hasOwn(compounds,part.map(w=>w[0].toLowerCase()).join(' ')))continue;
          const differences=part.map((w,j)=>[w[0].toLowerCase(),target[j]]).filter(([a,b])=>a!==b);
          if(differences.length===1&&differences[0][0].length>=5&&distance(...differences[0])<=2)
            add(part[0].index,part.at(-1).index+part.at(-1)[0].length,name,'Possible compound spelling');
        }
      }
    }
    const terms=settings.terms||[];
    for(const m of text.matchAll(/\p{L}{6,}/gu)){
      const word=m[0].toLowerCase();
      if(terms.some(t=>t.toLowerCase()===word))continue;
      const matches=terms.filter(t=>/^[a-z]+$/i.test(t)&&Math.abs(t.length-word.length)<=2&&distance(word,t.toLowerCase())<=(word.length>=9?2:1));
      if(matches.length===1)add(m.index,m.index+m[0].length,matches[0],'Possible spelling');
    }
    return out.sort((a,b)=>a.start-b.start);
  }
  function apply(text,selected){
    let end=String(text).length,result=String(text);
    for(const s of [...selected].sort((a,b)=>b.start-a.start)){
      if(s.start<0||s.end>end||result.slice(s.start,s.end)!==s.original)throw Error('Text changed. Refresh suggestions.');
      result=result.slice(0,s.start)+s.replacement+result.slice(s.end);end=s.start;
    }
    return result;
  }
  return {subjects,config,suggestions,apply};
})();
