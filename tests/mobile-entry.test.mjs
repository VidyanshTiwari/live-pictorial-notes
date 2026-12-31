import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script=readFileSync(new URL('../public/mobile-entry.js',import.meta.url),'utf8');
function visit(url,agent,stored=false){
  const calls=[],data=new Map(stored?[['lpn-cover-entered','1']]:[]);
  const location={href:url,replace:value=>calls.push(['redirect',value])};
  const history={state:null,replaceState:(_,__,value)=>calls.push(['clean',value])};
  const sessionStorage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)||null};
  runInNewContext(script,{URL,location,history,sessionStorage,navigator:{userAgent:agent},matchMedia:()=>({matches:false})});
  return {calls,data};
}
const chrome='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
test('phone direct workspace entry shows cover first',()=>{
  assert.deepEqual(visit('https://example.test/workspace',chrome).calls,[['redirect','/']]);
});
test('cover entry records the visit and removes the marker',()=>{
  const result=visit('https://example.test/workspace.html?from=cover',chrome);
  assert.equal(result.data.get('lpn-cover-entered'),'1');
  assert.deepEqual(result.calls,[['clean','/workspace.html']]);
  assert.deepEqual(visit('https://example.test/workspace',chrome,true).calls,[]);
});
test('desktop direct workspace entry remains available',()=>{
  assert.deepEqual(visit('https://example.test/workspace','Desktop Chrome').calls,[]);
});
