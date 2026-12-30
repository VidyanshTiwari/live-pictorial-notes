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
      classList: { toggle() {}, add() {}, remove() {} }
    });
    return elements.get(selector);
  }
  const document = {
    querySelector: element,
    querySelectorAll: () => [],
    addEventListener: (name, fn) => { events[name] = fn; }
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
  vm.runInContext(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'), context);
  return { element, events, storage, run: code => vm.runInContext(code, context) };
}

test('dashboard excludes the retired planning view', () => {
  const app = workspace();
  assert.match(app.element('#content').innerHTML, /Start Note-taking/);
  app.run("nav('plan')");
  assert.match(app.element('#content').innerHTML, /Start Note-taking/);
  assert.doesNotMatch(app.element('#content').innerHTML, /Stack decision tracker|Learning checklist/);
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
