import {mkdir,copyFile,cp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url);
const root=p=>dirname(require.resolve(p+'/package.json'));
const pdf=root('pdfjs-dist'),zip=root('jszip'),ocr=root('tesseract.js'),eng=root('@tesseract.js-data/eng');
const core=dirname(require.resolve('tesseract.js-core/package.json',{paths:[ocr]}));
const dest=new URL('../public/vendor/materials/',import.meta.url);
await mkdir(dest,{recursive:true});
for(const [source,name] of [
  [join(pdf,'build/pdf.min.mjs'),'pdf.min.mjs'],
  [join(pdf,'build/pdf.worker.min.mjs'),'pdf.worker.min.mjs'],
  [join(zip,'dist/jszip.min.js'),'jszip.min.js'],
  [join(ocr,'dist/tesseract.min.js'),'tesseract.min.js'],
  [join(ocr,'dist/worker.min.js'),'worker.min.js'],
  [join(core,'tesseract-core-lstm.wasm.js'),'tesseract-core-lstm.wasm.js'],
  [join(eng,'4.0.0_best_int/eng.traineddata.gz'),'eng.traineddata.gz'],
  [join(pdf,'LICENSE'),'pdf-LICENSE.txt'],
  [join(zip,'LICENSE.markdown'),'jszip-LICENSE.txt'],
  [join(core,'LICENSE'),'tesseract-LICENSE.txt']
])await copyFile(source,new URL(name,dest));
for(const folder of ['cmaps','standard_fonts','wasm'])await cp(join(pdf,folder),new URL(folder+'/',dest),{recursive:true});
