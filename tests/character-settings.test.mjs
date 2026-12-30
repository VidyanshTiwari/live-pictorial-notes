import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/character-settings.js';
import '../public/visuals.js';

test('character settings retain valid custom names, faces and outfits locally', () => {
  const store = new Map();
  globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v)};
  const settings = CharacterSettings;
  settings.save({0: {name:'Asha',face:'data:image/jpeg;base64,YWJj',outfit:'jacket',outfitColor:'#123456'}});
  const character = settings.apply({name:'Pip'},0);
  assert.equal(character.name,'Asha');
  assert.equal(character.outfit,'jacket');
  assert.equal(character.outfitColor,'#123456');
  assert.equal(character.face,'data:image/jpeg;base64,YWJj');
  assert.equal(settings.apply({name:'Mira'},1).name,'Mira');
});

test('invalid photo URLs, colors and outfit values are discarded', () => {
  const c = CharacterSettings.clean({face:'https://example.com/photo.jpg',outfit:'unknown',outfitColor:'red'});
  assert.equal(c.face,'');
  assert.equal(c.outfit,'');
  assert.equal(c.outfitColor,'');
});
