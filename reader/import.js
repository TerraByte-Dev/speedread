// All importers return plain text blocks. Never render a document's markup.
(() => {
  'use strict';
  const mb = 1024 * 1024;
  const paragraph = text => ({type:'paragraph',text});
  function plain(text) {
    return text.replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/).map(s => paragraph(s.trim())).filter(b => b.text);
  }

  function markdown(text) {
    const blocks=[];
    for (const line of text.split(/\r?\n/)) {
      const heading=/^(#{1,6})\s+(.+)/.exec(line);
      if (heading) blocks.push({type:'heading',level:heading[1].length,text:heading[2]});
      else if (line.trim()) blocks.push(paragraph(line.replace(/^\s*[-*+>]\s+/,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')));
    }
    return blocks;
  }

  function archive(bytes,docx) {
    let size=0;
    const files=fflate.unzipSync(bytes,{filter(entry) {
      if (docx ? entry.name!=='word/document.xml' : !/\.(xml|opf|x?html?)$/i.test(entry.name)) return false;
      size+=entry.originalSize;
      if (size>32*mb) throw Error('This document contains too much text to unpack.');
      return true;
    }});
    const xml=path => {
      if (!files[path]) throw Error('Missing document section.');
      const doc=new DOMParser().parseFromString(new TextDecoder().decode(files[path]),'application/xml');
      if (doc.querySelector('parsererror')) throw Error('Cannot parse this document section.');
      return doc;
    };
    const all=(node,name) => Array.from(node.getElementsByTagNameNS('*',name));
    if (docx) {
      const doc=xml('word/document.xml');
      return all(doc,'p').map(p => {
        const text=all(p,'t').map(t => t.textContent).join('').trim();
        const style=all(p,'pStyle')[0]?.getAttribute('w:val') || '';
        const match=/^Heading(\d)/i.exec(style);
        return match ? {type:'heading',level:Number(match[1]),text} : paragraph(text);
      });
    }
    // EPUB follows spine order, which can differ from the archive's file order.
    const path=all(xml('META-INF/container.xml'),'rootfile')[0].getAttribute('full-path');
    const pkg=xml(path);
    const manifest=new Map(all(pkg,'item').map(item => [item.id,item.getAttribute('href')]));
    const blocks=[];
    for (const ref of all(pkg,'itemref')) {
      if (ref.getAttribute('linear')==='no') continue;
      const href=manifest.get(ref.getAttribute('idref'));
      const chapter=xml(decodeURIComponent(new URL(href,'https://book.invalid/'+path).pathname.slice(1)));
      const body=all(chapter,'body')[0];
      if (!body) continue;
      const selector='h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,div';
      for (const el of body.querySelectorAll(selector)) {
        if (el.querySelector(selector)) continue;
        const text=el.textContent.trim();
        const tag=el.localName;
        blocks.push(/^h[1-6]$/.test(tag) ? {type:'heading',level:Number(tag[1]),text} : paragraph(text));
      }
    }
    return blocks;
  }

  let pdf;
  async function pdfBlocks(bytes) {
    if (!pdf) {
      pdf=await import('../vendor/import/pdf.mjs');
      pdf.GlobalWorkerOptions.workerSrc=new URL('vendor/import/pdf.worker.mjs',document.baseURI).href;
    }
    const task=pdf.getDocument({data:bytes,isEvalSupported:false,useWasm:false});
    try {
      const doc=await task.promise;
      const blocks=[];
      for (let i=1;i<=doc.numPages;i++) {
        const page=await doc.getPage(i);
        const {items}=await page.getTextContent();
        const text=items.map(item => (item.str || '')+(item.hasEOL ? '\n' : '')).join('');
        blocks.push(...plain(text.replace(/(\p{L})-\n(?=\p{Ll})/gu,'$1')));
        page.cleanup();
      }
      if (!blocks.length) throw Error('This PDF has no selectable text. Scanned pages need OCR first.');
      return blocks;
    } finally { await task.destroy(); }
  }

  async function read(file) {
    const ext=file.name.split('.').pop().toLowerCase();
    if (file.size>64*mb) throw Error('Choose a file smaller than 64 MB.');
    if (ext==='pdf') return pdfBlocks(new Uint8Array(await file.arrayBuffer()));
    if (ext==='epub' || ext==='docx') {
      try { return archive(new Uint8Array(await file.arrayBuffer()),ext==='docx'); }
      catch { throw Error('Cannot open this document. Try an unprotected EPUB or DOCX, or paste its text.'); }
    }
    if (ext==='txt') return plain(await file.text());
    if (ext==='md' || ext==='markdown') return markdown(await file.text());
    throw Error('Choose a PDF, EPUB, DOCX, TXT or Markdown file.');
  }
  globalThis.Velocireader.imports={plain,read};
})();
