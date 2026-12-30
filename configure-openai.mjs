import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const destination = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env');
const route = '/' + randomUUID();
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Configure Live Pictorial Notes</title>
<style>
body{font:17px "Segoe UI",Arial,sans-serif;background:#f5f1ff;color:#302643;margin:0;padding:32px}
main{max-width:510px;margin:8vh auto;background:white;padding:30px;border:1px solid #ded5ee;border-radius:18px}
h1{font-size:28px;margin-top:0}p{line-height:1.5}input{box-sizing:border-box;width:100%;font:inherit;padding:13px;border:1px solid #a99abb;border-radius:9px;margin:10px 0}
button{font:inherit;font-weight:600;background:#6546b5;color:white;border:0;border-radius:9px;padding:12px 18px;cursor:pointer}
small{color:#645875}#message{margin-top:16px}
</style><main><h1>Connect your API key</h1>
<p>Paste your OpenAI API key below, then select Save key.</p>
<form><label for="key">OpenAI API key</label>
<input id="key" type="password" required autocomplete="off" placeholder="Paste your key here">
<button type="submit">Save key</button></form>
<p><small>Your key stays in the local project file. Never share it in chat.</small></p>
<p id="message" role="status"></p></main>
<script>
document.querySelector('form').addEventListener('submit',async e=>{
e.preventDefault();const key=document.querySelector('#key'),message=document.querySelector('#message');
try{const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:key.value})});
const data=await r.json();if(!r.ok)throw Error(data.error);
key.value='';key.disabled=true;document.querySelector('button').disabled=true;
message.textContent='Configuration saved. You can close this tab and start Live Pictorial Notes.';
}catch(err){message.textContent=err.message||'Could not save. Try again.'}
});
</script></html>`;
const server = http.createServer(async (req, res) => {
  if (req.url !== route) { res.writeHead(404); return res.end(); }
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(html);
  }
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) {
    res.writeHead(400); return res.end();
  }
  try {
    let body = '';
    for await (const chunk of req) { body += chunk; if (body.length > 4096) throw Error('Input too long.'); }
    const key = JSON.parse(body).key?.trim();
    if (!key || !key.startsWith('sk-') || /[\s"'=]/.test(key)) throw Error('Paste the complete API key beginning with sk-.');
    fs.writeFileSync(destination, 'OPENAI_API_KEY=' + key + '\n', 'utf8');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ saved: true }));
    setTimeout(() => server.close(), 1000).unref();
  } catch (error) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message }));
  }
});
server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + route;
  console.log('Opening the local setup page. If it does not open, visit this address:\n' + url);
  if (process.platform === 'win32') execFile('cmd.exe', ['/c', 'start', '', url], () => {});
});
