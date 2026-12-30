// Syntax and conservation checks for explicitly written formulas and equations.
globalThis.ChemistryCheck=(()=>{
  const elements=new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '));
  const superChars='⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻',normal='0123456789+-';
  function normalize(s){
    return String(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g,m=>'^'+[...m].map(c=>normal[superChars.indexOf(c)]).join(''))
      .normalize('NFKC').replace(/−/g,'-').trim();
  }
  function formula(raw){
    let s=normalize(raw).replace(/\((?:aq|s|l|g)\)$/i,'');
    let charge=0;
    const explicit=s.match(/\^(\d*)([+-])$/);
    if(explicit){charge=(Number(explicit[1])||1)*(explicit[2]==='+'?1:-1);s=s.slice(0,-explicit[0].length)}
    else if(/[+-]$/.test(s)){
      if(/^[A-Z][a-z]?\d+[+-]$/.test(s))throw Error('Ambiguous ion charge. Use a caret, such as Fe^3+.');
      charge=s.endsWith('+')?1:-1;s=s.slice(0,-1);
    }
    const atoms={};const add=(target,source,n)=>{for(const [el,count] of Object.entries(source))target[el]=(target[el]||0)+count*n};
    for(const component of s.split(/[·.]/)){
      const hydrate=component.match(/^(\d+)(?=[A-Z(\[])/),factor=hydrate?Number(hydrate[1]):1;
      const body=hydrate?component.slice(hydrate[0].length):component;
      let i=0;
      function group(close=''){
        const result={};
        while(i<body.length){
          const c=body[i];
          if(c===')'||c===']'){if(c!==close)throw Error('Unmatched bracket.');i++;return result}
          let part={};
          if(c==='('||c==='['){i++;part=group(c==='('?')':']')}
          else{
            const m=body.slice(i).match(/^[A-Z][a-z]?/);
            if(!m||!elements.has(m[0]))throw Error('Unrecognized element or notation.');
            part[m[0]]=1;i+=m[0].length;
          }
          const n=body.slice(i).match(/^\d+/),count=n?Number(n[0]):1;
          if(n)i+=n[0].length;
          if(!Number.isSafeInteger(count)||count<1||count>10000)throw Error('Invalid subscript.');
          add(result,part,count);
        }
        if(close)throw Error('Unclosed bracket.');
        return result;
      }
      if(!body||!Number.isSafeInteger(factor)||factor<1||factor>10000)throw Error('Empty or invalid formula.');
      add(atoms,group(),factor);
    }
    return {atoms,charge};
  }
  function equation(text){
    const sides=normalize(text).split(/\s*(?:→|⇌|↔|->|=>)\s*/);
    if(sides.length!==2)return null;
    try{
      function side(s){
        const atoms={};let charge=0;
        for(let term of s.split(/\s+\+\s+/)){
          term=term.trim();const m=term.match(/^(\d+)\s*/),n=m?Number(m[1]):1;
          if(m)term=term.slice(m[0].length);
          if(!Number.isSafeInteger(n)||n<1||n>10000)throw Error('Invalid coefficient.');
          const f=formula(term);for(const [e,k] of Object.entries(f.atoms))atoms[e]=(atoms[e]||0)+k*n;
          charge+=f.charge*n;
        }
        return {atoms,charge};
      }
      const left=side(sides[0]),right=side(sides[1]),differences=[];
      for(const e of new Set([...Object.keys(left.atoms),...Object.keys(right.atoms)]))
        if((left.atoms[e]||0)!==(right.atoms[e]||0))differences.push(e+': '+(left.atoms[e]||0)+' / '+(right.atoms[e]||0));
      if(left.charge!==right.charge)differences.push('charge: '+left.charge+' / '+right.charge);
      return {status:differences.length?'unbalanced':'balanced',differences};
    }catch(e){return {status:'review',differences:[e.message]}}
  }
  return {formula,equation};
})();
