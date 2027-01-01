// Local, transcript-grounded storyboard renderer. No network requests.
globalThis.LectureVisuals = (() => {
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const hash = s => { let h=2166136261; for (const c of s) h=Math.imul(h ^ c.codePointAt(0),16777619); return (h>>>0).toString(36); };
  const sideTalk = [
    /^(good (morning|afternoon|evening)(,? everyone)?|hello everyone|hi everyone|welcome everyone)[,! .]*$/i,
    /^(please )?(take (your )?seats|silence your phones|turn off your phones|mark (your |the )?attendance)[,.! ]*$/i,
    /^(can you hear me|is (the |my )?(mic|microphone) (on|working)|let me (open|share) (the |my )?screen)[? .!]*$/i,
    /^(let('s| us) (take a break|pause)|see you (all )?next (class|time))[.! ]*$/i,
    /^(नमस्ते सभी को|सुप्रभात|सब लोग बैठ जाइए)[। .!]*$/
  ];
  function split(text) {
    return text.split(/(?<=[.!?।])(?:\s+|(?=[A-Z]))|\n+/u)
      .flatMap(s=>s.split(/,\s*(?:and\s+)?(?=(?:take (?:your )?seats|silence your phones|turn off your phones|let['’]s (?:talk|discuss)|today\b))/i))
      .map(s=>s.trim()).filter(Boolean);
  }
  function classify(text) {
    const t=text.toLowerCase();
    if (/(light.dependent|light reaction|photolysis|water splitting|electron transport)/i.test(t)) return 'lightReaction';
    if (/(photosynth|प्रकाश संश्लेषण|chloroplast|chlorophyll|thylakoid|granum|प्रकाश संश्लेष)/i.test(t)) return 'photosynthesis';
    if (/(evaporat|condens|precipitation|water cycle|जल चक्र|वाष्प|बारिश)/i.test(t)) return 'waterCycle';
    if (/(electric circuit|electricity|battery|current flows|बिजली|विद्युत)/i.test(t)) return 'circuit';
    if (/(push|pull|force|friction|acceleration|बल और|घर्षण)/i.test(t)) return 'force';
    if (/(teacher|student|classroom|lecturer|शिक्षक|छात्र)/i.test(t)) return 'people';
    return relation(text)?'relation':null;
  }
  function relation(text) {
    const clean=text.replace(/[.!?।]+$/,'').trim();
    const m=clean.match(/^([\p{L}\p{M}][\p{L}\p{M} ,'-]{1,60}?)\s+(causes|leads to|results in|flows through|moves to|contains|consists of|is a type of|is made of|transfers)\s+([\p{L}\p{M}][\p{L}\p{M} ,'-]{1,70})$/iu);
    return m?{from:m[1].trim(),action:m[2].trim(),to:m[3].trim()}:null;
  }
  function build(text, previous=[], decisions={}) {
    const old=new Map(previous.map(s=>[s.id,s]));
    const scenes=[], flags=[];
    for (const [index,line] of split(text).entries()) {
      const id=hash(line+'|'+index);
      if (sideTalk.some(re=>re.test(line))) {
        flags.push({id,text:line,include:decisions[id]===true,resolved:typeof decisions[id]==='boolean'});
        if (decisions[id]!==true) continue;
      }
      const last=scenes.at(-1);
      const continuation=/^(this|these|it|they|the process|as it|when it|then|next|for example)\b/i.test(line);
      const kind=classify(line)||(continuation?last?.kind:null);
      const concept=conceptFor(line,kind,continuation?last:null);
      if(last && /^(actually|correction|i mean|rather)\b/i.test(line)) {
        last.lines[last.lines.length-1]=line.replace(/^(actually|correction|i mean|rather)[:, ]*/i,'');
        last.explanation=last.lines.join(' ');continue;
      }
      // Keep a coherent scene while the same subject develops.
      if(last && concept.key===last.conceptKey) {
        last.lines.push(line); last.explanation=last.lines.join(' ');
        continue;
      }
      const saved=old.get(id);
      scenes.push({id,kind,conceptKey:concept.key,heading:concept.title,lines:[line],
        explanation:saved?.edited?saved.explanation:line,edited:!!saved?.edited});
    }
    for(const s of scenes) {
      const saved=old.get(s.id);
      if(saved?.edited){
        const extra=s.lines.slice(saved.lines?.length||0);
        s.explanation=saved.explanation+(extra.length?' '+extra.join(' '):'');s.edited=true;
      }
    }
    return {scenes,flags};
  }
  const titles={photosynthesis:'Photosynthesis',lightReaction:'Light-dependent reactions',waterCycle:'Water cycle',circuit:'Electric circuit',force:'Forces and motion',people:'People and explanation',relation:'Concept relationship'};
  const concepts=[
    [/light.dependent|light reaction/i,'light-reactions','Light-dependent reactions'],
    [/photolysis|water splitting|splitting water/i,'photolysis','Water splitting'],
    [/electron transport/i,'electron-transport','Electron transport'],
    [/calvin cycle|carbon fixation/i,'calvin','Carbon fixation'],
    [/chlorophyll/i,'chlorophyll','Chlorophyll'],
    [/evapora/i,'evaporation','Evaporation'],
    [/condens/i,'condensation','Condensation'],
    [/precipitation|rainfall/i,'precipitation','Precipitation'],
    [/resistance|resistor/i,'resistance','Electrical resistance'],
    [/current flows|electric current/i,'current','Electric current'],
    [/battery/i,'battery','Battery'],
    [/friction/i,'friction','Friction'],
    [/acceleration/i,'acceleration','Acceleration'],
    [/symmetry|symmetrical/i,'symmetry','Symmetry'],
    [/equation|balanced equation/i,'equation','Equations'],
    [/gravity|gravitational/i,'gravity','Gravity'],
    [/probability/i,'probability','Probability'],
    [/supply and demand/i,'supply-demand','Supply and demand'],
    [/atom|atomic structure/i,'atom','Atomic structure']
  ];
  function conceptFor(line,kind,last) {
    for(const [re,key,title] of concepts)if(re.test(line))return {key,title};
    if(last && !classify(line))return {key:last.conceptKey,title:last.heading};
    if(kind==='relation'){
      const r=relation(line);return {key:'relation-'+hash(line),title:r? r.from+' · '+r.to:'Concept relationship'};
    }
    if(kind)return {key:kind,title:titles[kind]||'Lecture explanation'};
    const subject=line.match(/^(.{2,45}?)\s+(?:is|are|was|were|has|have|can|will|produces?|causes?|contains?|makes?|means?|refers to|describes?|forms?|uses?|moves?|warms?|rises?|occurs?|depends?)\b/i)?.[1];
    const title=subject&&subject.split(/\s+/).length<=5?subject.replace(/[.,!?।]+$/,''):'Lecture passage';
    return {key:'passage-'+hash(line),title};
  }
  const ink='#36435b', green='#62a77b', blue='#75b9df', gold='#f4c55b';
  const text=(x,y,s,size=15,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-family="Segoe UI,Arial,sans-serif" font-size="'+size+'" text-anchor="'+anchor+'" fill="'+ink+'" stroke="none">'+escape(s)+'</text>';
  function wrapped(x,y,s) {
    const lines=[];let line='';
    for(const word of s.split(/\s+/)){if(line&&(line+' '+word).length>19){lines.push(line);line=word}else line+=(line?' ':'')+word}
    if(line)lines.push(line);
    return lines.slice(0,4).map((l,i)=>text(x,y+(i-(Math.min(lines.length,4)-1)/2)*19,l,15)).join('');
  }
  const group=(x,y,scale,body,cls='')=>'<g class="'+cls+'" transform="translate('+x+' '+y+') scale('+scale+')">'+body+'</g>';
  const sun='<circle r="23" fill="'+gold+'"/><path d="M0-35v-9m0 79v9m-35-44h-9m79 0h9m-68-25-7-7m55 57 7 7m0-64-7 7m-55 57 7-7" fill="none"/>';
  const plant='<path d="M0 22V-38" fill="none" stroke="#488764" stroke-width="5"/><path d="M0-9Q-37-10-38-37-9-39 0-9M0-22Q25-54 40-40 32-15 0-22" fill="'+green+'"/><path d="M-27 20h54l-7 25h-40z" fill="#d9976d"/>';
  const drop='<path d="M0-30C-9-15-22-3-22 10a22 22 0 0 0 44 0C22-3 9-15 0-30z" fill="'+blue+'"/><path d="M-13 8q0 10 8 13" fill="none" stroke="white"/>';
  const cloud='<path d="M-30 15a15 15 0 0 1 3-29 23 23 0 0 1 43-4 17 17 0 0 1 16 33z" fill="#c5dfef"/>';
  const person='<circle cy="-32" r="14" fill="#f0c49c"/><path d="M0-18v38m0-26-24 16m24-16 24 16m-24 10-16 24m16-24 16 24" fill="none" stroke-width="3.5"/>';
  let figureId=0;
  function speaker(explanation,profile={}) {
    const clip='face-clip-'+(++figureId),face=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(profile.face||'')?profile.face:'';
    const cloth=/^#[0-9a-f]{6}$/i.test(profile.outfitColor||'')?profile.outfitColor:'#83b5a2';
    const dressed=['shirt','sweater','jacket','hoodie'].includes(profile.outfit);
    const longSleeve=dressed&&profile.outfit!=='shirt';
    function arm(side){
      const left=side==='left',sleeve=left?'M-3 -4 Q-8 -3 -16 8 L-10 14 L3 3Z':'M-3 -4 Q5 -6 16 4 L12 12 L-3 3Z';
      const sleeveLong=left?'M-3 -4 Q-10 0 -16 7 L-20 4 L-23 9 L-13 15 L3 3Z':'M-3 -4 Q5 -6 16 4 L24 -5 L28 -2 L19 13 L-3 3Z';
      const angle=profile.pose==='think'?(left?15:-100):profile.pose==='explain'?(left?-20:25):0;
      return '<g transform="translate('+(left?'37':'59')+' 58) rotate('+angle+')"><g class="rig-arm rig-arm-'+side+'">'+
        '<path d="'+(left?'M0 0l-13 11 -9-5':'M0 0l14 9 15-18')+'" fill="none"/>'+
        (dressed?'<path d="'+(longSleeve?sleeveLong:sleeve)+'" fill="'+cloth+'" stroke-width="2.3"/>':'')+'</g></g>';
    }
    const outfit=dressed?'<path d="M36 52 Q48 57 60 52 L62 67 59 94 Q48 97 37 94 L34 67Z" fill="'+cloth+'" stroke-width="2.5"/>'+
      (profile.outfit==='jacket'?'<path d="M48 57v37m-10-39 10 12 10-12" fill="none" stroke-width="2"/>':profile.outfit==='hoodie'?'<path d="M36 53q-4-12 12-13 16 1 12 13m-18 7v8m12-8v8m-14 15q8-5 16 0" fill="none" stroke-width="2"/>':profile.outfit==='sweater'?'<path d="M38 89h20" fill="none" stroke-width="2"/>':''):'';
    return '<div class="speaker-scene" data-pose="'+(['point','think','explain'].includes(profile.pose)?profile.pose:'point')+'"><svg class="speaker-figure" viewBox="-14 0 132 150" role="img" aria-label="Stick figure speaking">'+
      '<ellipse cx="51" cy="139" rx="33" ry="5" fill="#dcd6ea"/>'+
      '<g class="rig-body" stroke="#39415b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">'+
      '<g transform="translate(48 93)"><g class="rig-leg rig-leg-left"><path d="M0 0l-13 23 -4 16" fill="none"/></g><g class="rig-leg rig-leg-right"><path d="M0 0l14 23 4 16" fill="none"/></g></g>'+
      '<path d="M48 48v46 M37 58Q48 54 59 58" fill="none"/>'+arm('left')+arm('right')+outfit+
      '<g class="rig-head"><circle cx="48" cy="30" r="19" fill="'+(/^#[0-9a-f]{6}$/i.test(profile.color||'')?profile.color:'#f4cda8')+'"/>'+
      (face?'<defs><clipPath id="'+clip+'"><circle cx="48" cy="30" r="18"/></clipPath></defs><image href="'+face+'" x="30" y="12" width="36" height="36" clip-path="url(#'+clip+')"/>':'<path d="M43 27h1m10 0h1m-12 8q6 5 12-1" fill="none" stroke-width="2.3"/>'+
      (profile.accessory==='glasses'?'<path d="M36 25h12v7H36zM50 25h12v7H50zM48 28h2" fill="none" stroke-width="1.8"/>':profile.accessory==='cap'?'<path d="M29 21q17-25 36-1l10 4H29z" fill="#83b5a2" stroke-width="2"/>':''))+
      '</g></g></svg>'+
      '<div class="speech-bubble">'+escape(explanation)+'</div></div>';
  }
  const arrow=(x1,y1,x2,y2,color='#6b7592')=>{
    const a=Math.atan2(y2-y1,x2-x1),x=x2-10*Math.cos(a),y=y2-10*Math.sin(a);
    return '<path class="scene-arrow" d="M'+x1+' '+y1+'L'+x2+' '+y2+'m'+(-10*Math.cos(a)+5*Math.sin(a))+' '+(-10*Math.sin(a)-5*Math.cos(a))+'L'+x2+' '+y2+'l'+(-10*Math.cos(a)-5*Math.sin(a))+' '+(-10*Math.sin(a)+5*Math.cos(a))+'" fill="none" stroke="'+color+'" stroke-width="3"/>';
  };
  function hasDiagram(scene){
    const t=(scene.lines||[]).join(' ').toLowerCase();
    const evidence={
      photosynthesis:/(plant|leaf|leaves|पौध)/i,
      lightReaction:/(thylakoid|granum|chloroplast)/i,
      waterCycle:/(evaporat|condens|precipitation|rain|vapor|vapour|वाष्प|बारिश)/i,
      circuit:/(?=.*battery)(?=.*(bulb|lamp|current|circuit))/i,
      force:/(?=.*(push|pull))(?=.*(person|people|man|woman|student|boy|girl))(?=.*(box|object|cart|ball))/i,relation:/.+/i
    };
    return !!(evidence[scene.kind]?.test(t)&&(scene.kind!=='relation'||relation(scene.lines.at(-1)||'')));
  }
  function draw(scene) {
    if(!scene.kind) return speaker(scene.explanation||scene.lines?.join(' ')||'');
    if(!hasDiagram(scene))return '<div class="visual-review">No diagram is available for this passage. See the explanation.</div>';
    const t=scene.lines.join(' ').toLowerCase();
    let body='',caption='';
    const has=re=>re.test(t);
    if(scene.kind==='photosynthesis') {
      body+=group(310,155,1.65,plant);
      body+=text(310,263,'Plant');
      if(has(/sun|light|photon|प्रकाश/)) {body+=group(105,67,.9,sun,'scene-animate')+text(105,120,'Light')+arrow(149,80,251,118,'#bc8a24');}
      if(has(/water|पानी|जल/)) {body+=group(105,210,.75,drop)+text(105,257,'Water')+arrow(137,210,253,202,'#4e9cc9');}
      if(has(/food|glucose|sugar|भोजन|ग्लूकोज/)) {body+=arrow(370,135,463,101,'#488764')+text(517,95,has(/glucose/)?'Glucose':has(/sugar/)?'Sugar':has(/भोजन/)?'भोजन':has(/ग्लूकोज/)?'ग्लूकोज':'Food',14);}
      if(has(/oxygen|ऑक्सीजन/)) {body+=arrow(371,171,468,184,'#4e9cc9')+text(517,190,'Oxygen',14);}
      caption='Plant and the inputs or outputs mentioned in the lecture.';
    } else if(scene.kind==='lightReaction') {
      body+='<rect x="184" y="52" width="264" height="188" rx="65" fill="#e2f1de" stroke="#679478" stroke-width="2"/>';
      for(let i=0;i<5;i++) body+='<ellipse cx="307" cy="'+(101+i*23)+'" rx="65" ry="13" fill="#86be86" stroke="#4f8761"/>';
      body+=text(316,263,has(/granum|thylakoid|chloroplast/)?'Thylakoid stack':'Membrane region',15);
      if(has(/light|photon|प्रकाश/)) body+=group(79,71,.8,sun,'scene-animate')+arrow(115,81,195,111,'#bc8a24')+text(79,116,'Light');
      if(has(/water|photolysis|split/)) body+=group(82,197,.65,drop)+text(82,241,'Water')+arrow(112,190,187,169,'#4e9cc9');
      if(has(/oxygen/)) body+=arrow(444,120,516,93)+text(548,88,'Oxygen');
      if(has(/electron/)) body+=text(533,184,'Electrons')+arrow(435,166,497,177,'#6b7592');
      caption='Simplified membrane view. Arrows show only items mentioned.';
    } else if(scene.kind==='waterCycle') {
      if(has(/water|पानी|जल/))body+=group(117,175,.85,drop)+text(117,225,'Water');
      if(has(/sun|सूर्य/)) body+=group(82,55,.78,sun)+text(82,108,'Sun');
      else if(has(/heat|warm/))body+=text(105,76,'Heat',18)+arrow(120,90,172,126,'#bc8a24');
      if(has(/evaporat|vapor|vapour|वाष्प/)) body+=arrow(163,170,260,108,'#4e9cc9')+text(295,91,'Vapor');
      if(has(/cloud|बादल/)) body+=group(405,65,1.2,cloud,'scene-animate')+text(405,111,'Clouds');
      else if(has(/condens/))body+=group(420,115,.55,drop)+text(420,157,'Condensation');
      if(has(/rain|precipitation|बारिश/)) {
        for(let i=0;i<4;i++) body+=group(470+i*24,151+(i%2)*15,.25,drop);
        body+=arrow(528,116,528,203,'#4e9cc9')+text(566,135,'Rain');
      }
      caption='Water-cycle features mentioned in this passage.';
    } else if(scene.kind==='circuit') {
      body+='<path d="M137 91H489V210H137z" fill="none" stroke="#526782" stroke-width="5"/>';
      body+='<rect x="104" y="120" width="66" height="58" rx="8" fill="#9fceae"/><path d="M117 145h16m14 0h15m-7-7v14" fill="none"/>'+text(91,197,'Battery');
      if(has(/bulb|light|lamp/)) body+=group(489,92,1.1,'<circle r="24" fill="#f9db79"/><path d="M-9 21v8H9v-8M-10-3l10 10 10-10" fill="none"/>')+text(489,49,'Bulb');
      if(has(/current|flow/)) body+=arrow(242,91,345,91,'#488764')+text(293,71,'Current');
      caption='Illustrative circuit layout. Components shown require review against the lecture.';
    } else if(scene.kind==='force') {
      if(!has(/push|pull/))return '<div class="visual-review">This passage mentions a force, but the local renderer cannot identify an action to illustrate. Review the explanation.</div>';
      body+=group(150,145,1.4,person)+text(150,229,'Person');
      body+='<rect x="328" y="150" width="85" height="65" rx="5" fill="#e4b287"/><path d="M328 150l43 18 42-18m-42 18v47" fill="none"/>';
      body+=text(370,240,'Object');
      if(has(/push|force|acceleration/)) body+=arrow(220,141,317,141,'#488764')+text(267,122,'Force');
      else if(has(/pull/)) body+=arrow(315,141,220,141,'#488764')+text(267,122,'Pull');
      caption='A person and object illustrate the action described.';
    } else if(scene.kind==='relation') {
      const rel=relation(scene.lines.at(-1));
      if(!rel)return '<div class="visual-review">Review this relationship before illustrating it.</div>';
      body+='<ellipse cx="139" cy="149" rx="108" ry="71" fill="#e0e9fa"/><ellipse cx="501" cy="149" rx="108" ry="71" fill="#dceee3"/>';
      body+=wrapped(139,149,rel.from)+wrapped(501,149,rel.to)+arrow(252,149,385,149)+wrapped(319,119,rel.action);
      caption='Relationship drawn from the wording of the lecture.';
    } else if(scene.kind==='people') {
      body+=group(151,144,1.5,person)+group(470,144,1.15,person);
      body+='<path d="M220 57h178v57h-89l-22 18 3-18h-70z" fill="#e4e9fa"/>';
      body+=text(309,90,'Explanation',16)+text(151,233,has(/teacher|शिक्षक/)?'Teacher':'Person')+text(470,224,has(/student|छात्र/)?'Student':'Person');
      caption='Illustrative people. Check the passage for their roles.';
    }
    return '<figure class="story-figure"><svg viewBox="0 0 640 300" role="img" aria-label="'+escape(caption)+'" stroke="'+ink+'" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="1" width="638" height="298" rx="18" fill="#f4f7fc" stroke="none"/>'+body+'</svg><figcaption>'+escape(caption)+'</figcaption></figure>';
  }
  return {build,draw,split,speaker,hasDiagram};
})();
