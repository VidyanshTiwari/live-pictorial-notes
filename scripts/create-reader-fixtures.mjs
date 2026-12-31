import {writeFile} from 'node:fs/promises';
import JSZip from 'jszip';
const dir=new URL('../tests/fixtures/',import.meta.url);
const stream='BT /F1 18 Tf 40 740 Td (Photosynthesis uses light energy.) Tj ET';
const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
let pdf='%PDF-1.4\n',offsets=[0];
objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`});
const start=Buffer.byteLength(pdf);pdf+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
for(const n of offsets.slice(1))pdf+=`${String(n).padStart(10,'0')} 00000 n \n`;
pdf+=`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
await writeFile(new URL('study-example.pdf',dir),pdf);
for(const [ext,path] of [['pptx','ppt/slides/slide1.xml'],['docx','word/document.xml']]){
  const zip=new JSZip();zip.file(path,'<root xmlns:a="urn:example"><a:p><a:r><a:t>Photosynthesis uses light energy.</a:t></a:r></a:p></root>');
  await writeFile(new URL('study-example.'+ext,dir),await zip.generateAsync({type:'nodebuffer'}));
}
