import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {createWorker} from 'tesseract.js';

const fixture=name=>new URL('./fixtures/'+name,import.meta.url);
test('PDF reader extracts the example lecture',async()=>{
  const loading=getDocument({data:new Uint8Array(await readFile(fixture('study-example.pdf')))});
  try{
    const pdf=await loading.promise,page=await pdf.getPage(1),content=await page.getTextContent();
    assert.match(content.items.map(x=>x.str||'').join(' '),/Photosynthesis uses light energy/);
  }finally{await loading.destroy()}
});
test('slide and document fixtures contain readable text',async()=>{
  for(const [name,path] of [['study-example.pptx','ppt/slides/slide1.xml'],['study-example.docx','word/document.xml']]){
    const archive=await JSZip.loadAsync(await readFile(fixture(name)));
    assert.match(await archive.file(path).async('string'),/Photosynthesis uses light energy/);
  }
});
test('local English OCR reads a study image',async()=>{
  const worker=await createWorker('eng',1,{langPath:fileURLToPath(new URL('../public/vendor/materials/',import.meta.url)),cacheMethod:'none'});
  try{
    const result=await worker.recognize(fileURLToPath(fixture('study-example.png')));
    assert.match(result.data.text,/Photosynthesis uses light energy/i);
  }finally{await worker.terminate()}
});
