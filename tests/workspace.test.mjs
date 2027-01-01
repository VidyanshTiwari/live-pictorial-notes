import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

function workspace() {
  const elements = new Map(), events = {}, storage = new Map();
  function element(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      innerHTML: '', textContent: '', value: '', style: {},
      classList: { toggle() {}, add() {}, remove() {} }, close() {}, showModal() {}
    });
    return elements.get(selector);
  }
  const document = {
    querySelector: element,
    querySelectorAll: () => [],
    addEventListener: (name, fn) => {
      const previous=events[name];
      events[name]=previous?(...args)=>{previous(...args);return fn(...args)}:fn;
    }
  };
  const context = vm.createContext({
    document, crypto: { randomUUID }, structuredClone, setTimeout, clearTimeout,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    window: { addEventListener() {} },
    fetch: async () => ({ json: async () => ({ configured: false }) }),
    confirm: () => true
  });
  vm.runInContext(fs.readFileSync(new URL('../public/visuals.js', import.meta.url), 'utf8'), context);
  vm.runInContext(fs.readFileSync(new URL('../public/lecture-review.js', import.meta.url), 'utf8'), context);
  vm.runInContext(fs.readFileSync(new URL('../public/story.js', import.meta.url), 'utf8'), context);
  for(const file of ['speech-preferences.js','materials.js','materials-ui.js','lesson-motion.js']){
    vm.runInContext(fs.readFileSync(new URL('../public/'+file, import.meta.url), 'utf8'), context);
  }
  vm.runInContext(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), context);
  return { element, events, storage, document, run: code => vm.runInContext(code, context) };
}

test('final review shows explicit decisions and puts optional summary below generation',()=>{
  const app=workspace();
  app.run("reviewDraft=[{id:'a',text:'Water evaporates.',role:'pending'}]");
  const html=app.run('finalReviewHtml()');
  assert.match(html,/Keep in notes/);
  assert.match(html,/Exclude from notes/);
  assert.match(html,/Contains both speakers/);
  assert.ok(html.indexOf('Generate polished notes')<html.indexOf('id="include-summary"'));
  assert.doesNotMatch(html,/id="include-summary" checked/);
});

test('final summary follows kept passages until manually edited',()=>{
  const app=workspace();
  app.run("reviewDraft=[{id:'a',text:'Water evaporates.',role:'teacher'},{id:'b',text:'Can you repeat?',role:'student'}];summaryEnabled=true;refreshFinalSummary()");
  assert.equal(app.run('summaryDraft'),'Water evaporates.');
  app.run("summaryEdited=true;summaryDraft='My edited summary';reviewDraft[0].text='Water condenses.';refreshFinalSummary()");
  assert.equal(app.run('summaryDraft'),'My edited summary');
});

test('dashboard excludes the retired planning view', () => {
  const app = workspace();
  assert.match(app.element('#content').innerHTML, /Start a session/);
  app.run("nav('plan')");
  assert.match(app.element('#content').innerHTML, /Start a session/);
  assert.doesNotMatch(app.element('#content').innerHTML, /Stack decision tracker|Learning checklist/);
});

test('folders organize saved notes and persist locally', () => {
  const app=workspace();
  app.run("current={...newSession(),title:'Chemistry lecture'};save();nav('notes')");
  app.element('#folder-name').value='Chemistry';
  app.events.submit({target:{id:'folder-form'},preventDefault(){}});
  const folders=JSON.parse(app.storage.get('lpn-folders-v1'));
  assert.equal(folders[0].name,'Chemistry');
  const id=JSON.parse(app.storage.get('lpn-sessions'))[0].id;
  app.events.change({target:{dataset:{noteFolder:id},value:folders[0].id}});
  assert.equal(JSON.parse(app.storage.get('lpn-sessions'))[0].folderId,folders[0].id);
  assert.match(app.element('#content').innerHTML,/Chemistry lecture/);
  app.run("nav('settings')");
  assert.match(app.element('#content').innerHTML,/Characters/);
  app.run("nav('info')");
  assert.match(app.element('#content').innerHTML,/What is Pictorial Notes Making/);
});

test('library shows folders and draggable notes and moves without losing content', () => {
  const app=workspace();
  app.run("current={...newSession(),title:'Cell division',transcript:'Mitosis'};save();folders=[{id:'bio',name:'Biology'}];nav('notes')");
  const html=app.element('#content').innerHTML;
  assert.match(html,/data-drop-folder="bio"/);
  assert.match(html,/draggable="true"/);
  assert.match(html,/Move to folder/);
  assert.equal(app.run("moveLibraryNote(current.id,'bio')"),true);
  const saved=JSON.parse(app.storage.get('lpn-sessions'))[0];
  assert.equal(saved.folderId,'bio');
  assert.equal(saved.transcript,'Mitosis');
  app.events.change({target:{id:'library-filter',value:'unfiled',dataset:{}}});
  assert.doesNotMatch(app.element('#content').innerHTML,/Cell division/);
  assert.equal(app.run("moveLibraryNote(current.id,'missing')"),false);
});

test('pointer dragging moves a note into the target folder', () => {
  const app=workspace();
  app.run("current={...newSession(),title:'Motion'};save();folders=[{id:'physics',name:'Physics'}];nav('notes')");
  const id=app.run('current.id');
  const row={dataset:{dragNote:id},classList:{add(){},remove(){}},setPointerCapture(){}};
  const folder={dataset:{dropFolder:'physics'},classList:{add(){},remove(){}}};
  app.document.createElement=()=>({style:{},remove(){}});
  app.document.body={append(){}};
  app.document.elementFromPoint=()=>({closest:()=>folder});
  const target={closest:s=>s==='[data-drag-note]'?row:null};
  app.events.pointerdown({target,button:0,pointerType:'mouse',pointerId:1,clientX:0,clientY:0});
  app.events.pointermove({pointerId:1,clientX:20,clientY:20,preventDefault(){}});
  app.events.pointerup({pointerId:1});
  assert.equal(JSON.parse(app.storage.get('lpn-sessions'))[0].folderId,'physics');
});

test('note colors inherit from folders and can be overridden', () => {
  const app=workspace();
  app.run("folders=[{id:'bio',name:'Biology',color:'mint'}];current={...newSession(),folderId:'bio'};save();nav('notes')");
  assert.equal(app.run('noteColor(current)'),'mint');
  assert.match(app.element('#content').innerHTML,/data-color="mint"/);
  app.run("coloringNote=current.id");
  app.element('#note-color').value='sky';
  app.events.submit({target:{id:'color-form'},preventDefault(){}});
  assert.equal(app.run('noteColor(current)'),'sky');
  assert.equal(JSON.parse(app.storage.get('lpn-sessions'))[0].color,'sky');
  assert.equal(app.run("validColor('unknown')"),'amber');
});

test('example and edits persist in local storage', () => {
  const app = workspace();
  app.run("current={...newSession(),...structuredClone(demo)}; page='workspace'; save(); render()");
  assert.match(app.element('#content').innerHTML, /Open notes window/);
  assert.match(app.run("scenesHtml()"), /Evaporation/);
  app.events.input({ target: { id: 'personal', dataset: {}, value: 'Review condensation' } });
  const saved = JSON.parse(app.storage.get('lpn-sessions'));
  assert.equal(saved[0].personal, 'Review condensation');
  assert.equal(saved[0].scenes.length, 3);
  app.run("nav('notes')");
  assert.match(app.element('#content').innerHTML, /The water cycle/);
});

test('local outline uses provided text', async () => {
  const app = workspace();
  await app.run("(async()=>{current=newSession();current.transcript='Water warms. Vapor rises.';await generate()})()");
  const saved = JSON.parse(app.storage.get('lpn-sessions'));
  assert.equal(saved[0].scenes[0].explanation, 'Water warms.');
  assert.equal(saved[0].scenes[1].explanation, 'Vapor rises.');
});

test('storyboard excludes greetings and retains grounded visuals', () => {
  const app=workspace();
  const result=app.run("LectureVisuals.build('Good morning, everyone. Take your seats. Plants use sunlight and water for photosynthesis. Photosynthesis produces oxygen.')");
  assert.equal(result.flags.length,2);
  assert.equal(result.scenes.length,1);
  assert.equal(result.scenes[0].kind,'photosynthesis');
  assert.match(result.scenes[0].explanation,/oxygen/);
  const art=app.run("LectureVisuals.draw(LectureVisuals.build('Plants use sunlight and water for photosynthesis.').scenes[0])");
  assert.match(art,/<svg/);
  assert.match(art,/Water/);
  assert.doesNotMatch(art,/Food \/ glucose/);
});

test('updates preserve edited notes and keep unsupported concepts for review', () => {
  const app=workspace();
  const result=app.run("(()=>{let a=LectureVisuals.build('Water evaporates.');a.scenes[0].edited=true;a.scenes[0].explanation='My edit';return LectureVisuals.build('Water evaporates. Evaporation increases with heat.',a.scenes)})()");
  assert.match(result.scenes[0].explanation,/My edit/);
  assert.match(result.scenes[0].explanation,/Evaporation increases/);
  assert.match(app.run("LectureVisuals.draw({kind:null,explanation:'Unrecognized concept',lines:['Unrecognized concept']})"),/speech-bubble/);
});

test('concept pages have distinct characters and labeled handoff jokes', () => {
  const app=workspace();
  const result=app.run("(()=>{const s=LectureVisuals.build('Water evaporates. Water condenses.').scenes;return {scenes:s,first:LectureStory.profile(s[0],0),second:LectureStory.profile(s[1],1),bridge:LectureStory.bridge(s[0],s[1],0)}})()");
  assert.equal(result.scenes.length,2);
  assert.notEqual(result.first.name,result.second.name);
  assert.match(result.bridge.joke,/vapor/i);
  assert.equal(result.bridge.nextSpeaker,result.second.name);
  assert.equal(app.run("LectureStory.summary('Plants use sunlight. Water is needed. Oxygen is released.')"),'Plants use sunlight. Water is needed.');
});

test('mixed introductions keep lesson content and render explicit relationships', () => {
  const app=workspace();
  const result=app.run("LectureVisuals.build('Good morning, everyone. Take your seats, silence your phones, and let’s talk about photosynthesis. Heat causes expansion.')");
  assert.equal(result.flags.length,3);
  assert.ok(result.scenes.some(s=>s.kind==='photosynthesis'));
  assert.ok(result.scenes.some(s=>s.kind==='relation'));
  assert.match(app.run("LectureVisuals.draw(LectureVisuals.build('Heat causes expansion.').scenes[0])"),/Heat/);
});

test('side talk can be restored without changing the transcript', () => {
  const app=workspace();
  const result=app.run("(()=>{const a=LectureVisuals.build('Good morning, everyone.');return LectureVisuals.build('Good morning, everyone.',[],{[a.flags[0].id]:true})})()");
  assert.equal(result.flags[0].include,true);
  assert.equal(result.scenes.length,1);
});
