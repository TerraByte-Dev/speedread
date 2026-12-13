'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {zipSync}=require('fflate');
const {Resvg}=require('@resvg/resvg-js');

const read=file => fs.readFileSync(file,'utf8');
function write(file,bytes) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,bytes);
}
for (const [name,file] of Object.entries({
  'fflate.js':'fflate/umd/index.js',
  'fflate-LICENSE.txt':'fflate/LICENSE',
  'pdf.mjs':'pdfjs-dist/build/pdf.min.mjs',
  'pdf.worker.mjs':'pdfjs-dist/build/pdf.worker.min.mjs',
  'pdf-LICENSE.txt':'pdfjs-dist/LICENSE',
})) write('vendor/import/'+name,fs.readFileSync('node_modules/'+file));
if (process.argv.includes('--imports')) process.exit(0);

const files={};
function include(...names) {
  for (const name of names) {
    if (fs.statSync(name).isDirectory()) include(...fs.readdirSync(name).map(child => name+'/'+child));
    else files[name]=fs.readFileSync(name);
  }
}
function json(value) { return Buffer.from(JSON.stringify(value,null,2)+'\n'); }
function icon(size) {
  return new Resvg(files['icons/icon.svg'],{fitTo:{mode:'width',value:size}}).render().asPng();
}
function output(target,entries) {
  for (const [name,bytes] of Object.entries(entries)) write('dist/'+target+'/'+name,bytes);
  write('web-ext-artifacts/velocireader-'+target+'-'+manifest.version+'.zip',zipSync(entries));
  console.log('Built dist/'+target+' and ZIP');
}
const manifest=JSON.parse(read('manifest.json'));
const html=read('index.html');
include('index.html','icons','reader','lib','vendor/import');

// Standalone HTML is intentionally the only target with inline JS.
const portable=html.replace('icons/icon.svg','data:image/svg+xml;base64,'+files['icons/icon.svg'].toString('base64'))
  .replace('<link rel="stylesheet" href="reader/style.css">',() => '<style>'+read('reader/style.css')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,name) => '<script>'+read(name).replace(/<\/script/gi,'<\\/script')+'\n</script>')
  .replace("import('../vendor/import/pdf.mjs')",() => "import('data:text/javascript;base64,"+files['vendor/import/pdf.mjs'].toString('base64')+"')")
  .replace("new URL('vendor/import/pdf.worker.mjs',document.baseURI).href",() => "'data:text/javascript;base64,"+files['vendor/import/pdf.worker.mjs'].toString('base64')+"'")
  .replace('</head>',() => '<!--\n'+read('vendor/import/fflate-LICENSE.txt')+'\n'+read('vendor/import/pdf-LICENSE.txt')+'\n--></head>');
write('dist/Velocireader.html',portable);

const web={...files};
web['index.html']=Buffer.from(html.replace('</head>','  <link rel="manifest" href="manifest.webmanifest">\n  <link rel="apple-touch-icon" href="icons/192.png">\n</head>'));
const icons=[192,512].map(size => {
  const src='icons/'+size+'.png';
  web[src]=icon(size);
  return {src,sizes:size+'x'+size,type:'image/png'};
});
web['manifest.webmanifest']=json({name:manifest.name,short_name:manifest.name,start_url:'./',display:'standalone',
  theme_color:'#f7f6f1',background_color:'#f7f6f1',icons});
const worker=read('scripts/sw.js');
const hash=createHash('sha256').update(worker);
for (const bytes of Object.values(web)) hash.update(bytes);
web['sw.js']=Buffer.from('const revision="'+hash.digest('hex').slice(0,16)+'";\nconst assets='+JSON.stringify(Object.keys(web))+';\n'+worker);
output('web',web);

// Firefox uses the source manifest. Both extensions use only packaged scripts.
include('background.js','manifest.json','content','ui','popup','options','vendor/readability.js','vendor/browser-polyfill.js');
output('firefox',files);
delete manifest.browser_specific_settings;
manifest.background={service_worker:'worker.js'};
manifest.icons={};
for (const size of [16,32,48,96,128]) {
  const file='icons/'+size+'.png';
  files[file]=icon(size);
  manifest.icons[size]=file;
}
manifest.action.default_icon=manifest.icons;
files['manifest.json']=json(manifest);
files['worker.js']=Buffer.from("importScripts('vendor/browser-polyfill.js','background.js');\n");
files['index.html']=Buffer.from(html.replace('<script src="lib/storage.js">','<script src="vendor/browser-polyfill.js"></script>\n  <script src="lib/storage.js">'));
output('chrome',files);
