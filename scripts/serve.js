'use strict';
// Serve only the built reader. Opt in to LAN access for testing on another device.
const http=require('node:http');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript',
  '.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const lan=process.argv.includes('--lan');
const root=path.resolve(__dirname,'../dist/web');
const port=Number(process.env.PORT || 4173);
if (!fs.existsSync(path.join(root,'index.html'))) throw Error('Run npm run build before starting the preview.');
const server=http.createServer((req,res) => {
  const name=req.url.split('?')[0].slice(1) || 'index.html';
  const file=path.resolve(root,name);
  if (!file.startsWith(root+path.sep) || !fs.statSync(file,{throwIfNoEntry:false})?.isFile()) {
    res.writeHead(404).end(); return;
  }
  res.setHeader('Content-Type',mime[path.extname(name)] || 'text/plain');
  res.setHeader('Cache-Control','no-cache');
  fs.createReadStream(file).pipe(res);
});
server.listen(port,lan ? '0.0.0.0' : '127.0.0.1',() => {
  if (!lan) console.log('http://127.0.0.1:'+server.address().port+'/');
  if (lan) for (const address of Object.values(os.networkInterfaces()).flat()) {
    if (!address.internal && address.family==='IPv4') console.log('http://'+address.address+':'+server.address().port+'/');
  }
});
module.exports=server;
