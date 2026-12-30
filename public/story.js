// Character dialogue and transitions are local, original narration.
globalThis.LectureStory = (() => {
  const cast=[
    {name:'Pip',style:'curious',pose:'think',color:'#f3c9a4',accessory:'glasses',intro:'Let’s take a closer look.',jokeLead:'Here’s a thought'},
    {name:'Mira',style:'brisk',pose:'point',color:'#dca981',accessory:'cap',intro:'Here’s the key point.',jokeLead:'Quick joke'},
    {name:'Theo',style:'dry',pose:'explain',color:'#edbd94',accessory:'glasses',intro:'Consider this explanation.',jokeLead:'A little observation'},
    {name:'Nia',style:'enthusiastic',pose:'explain',color:'#bc855e',accessory:'cap',intro:'Let’s explore this together!',jokeLead:'A tiny joke'},
    {name:'Ari',style:'calm',pose:'point',color:'#f1c8a6',accessory:'',intro:'Let’s go through it.',jokeLead:'A gentle joke'},
    {name:'Zoe',style:'analytical',pose:'think',color:'#d59d77',accessory:'glasses',intro:'Notice the connection.',jokeLead:'A note of humor'}
  ];
  const jokes={
    evaporation:'Water is making a rather airy exit.',
    condensation:'The vapor has decided it’s time to get together.',
    precipitation:'The clouds have a lot to get off their shoulders.',
    'light-reactions':'That’s a bright way to get a reaction.',
    photolysis:'Water is having a very splitting discussion.',
    'electron-transport':'Those electrons are taking the relay seriously.',
    calvin:'Carbon fixation has really fixed my attention.',
    chlorophyll:'Chlorophyll is keeping this explanation green.',
    photosynthesis:'Plants have a pretty sunny lunch arrangement.',
    waterCycle:'Water is back for another round.',
    circuit:'This explanation is getting a little current.',
    battery:'The battery is surprisingly positive about this.',
    current:'The current is always going with the flow.',
    resistance:'Resistance has some opposition to that idea.',
    force:'This idea is really gaining momentum.',
    friction:'Friction always has a little pushback.',
    acceleration:'Acceleration is picking up the pace.',
    symmetry:'I had a joke about symmetry. I could tell it on either side.',
    equation:'The equation went to the gym to keep both sides balanced.',
    gravity:'I had a gravity joke, but it kept falling flat.',
    probability:'I might tell a probability joke. The odds are looking good.',
    'supply-demand':'I have a supply-and-demand joke. I’m waiting for the demand.',
    atom:'Atoms make up the subject of this little joke.',
    people:'I’d explain the classroom, but the students might have questions.'
  };
  function profile(scene,index) {
    // Consecutive concepts get different characters, with stable voices on updates.
    const base=cast[((index%cast.length)+cast.length)%cast.length];
    return globalThis.CharacterSettings?.apply(base,index)||base;
  }
  function summary(text) {
    const cleaned=String(text||'').replace(/\b(um|uh|you know|as I said|basically|actually)\b[, ]*/gi,'').replace(/\s+/g,' ').trim();
    // Preserve equations and formulas rather than cutting through them.
    if(/[=→]|->|\\(?:text|frac|longrightarrow)/.test(cleaned))return cleaned;
    const sentences=cleaned.match(/[^.!?।]+[.!?।]?/gu)||[cleaned];
    let short=sentences.slice(0,2).map(s=>s.trim()).join(' ').trim();
    if(short.length>260)short=short.slice(0,257).replace(/\s+\S*$/,'')+'…';
    return short;
  }
  function bridge(scene,next,index) {
    if(!next)return null;
    const actor=profile(scene,index), successor=profile(next,index+1);
    const joke=jokes[next.conceptKey]||jokes[next.kind]||jokes[scene.conceptKey]||jokes[scene.kind];
    return {speaker:actor.name,lead:actor.jokeLead,joke:joke||null,nextSpeaker:successor.name,nextTitle:next.heading||'the next concept'};
  }
  return {profile,summary,bridge};
})();
