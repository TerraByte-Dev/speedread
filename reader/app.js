(() => {
  'use strict';
  const { Player, timing, tokenizer, storage, orp, imports } = globalThis.Velocireader;
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const defaults = { ...storage.getDefaults(), font:'serif', fontSizePx:82, orpColor:'#ef5038', landscape:true };
  const sample = {
    title:'The Art of Noticing',
    blocks:imports.plain(`Attention is a little like a path through the woods. Walk it every day and the way becomes clear. Leave it alone for a season and the ferns begin to close over it.

On my first morning in the valley, I went looking for a waterfall. I walked two miles before I realized I could hear the river under the trail. Somewhere beneath my boots, water was running through a hollow in the rock.

The next day I left the map behind. I stopped at the bend where the air turned cool and waited. A wren came down to the edge of the stream. A single yellow leaf spun in a pool, caught for a moment, and slipped away.

I still haven't found the waterfall. But I know where the first light reaches the valley floor, and I can tell you exactly where the river disappears.`)
  };
  let settings, current, tokens, active, times, toastTimer, writing = false;
  const player = new Player({
    timing, onFrame:render, onStateChange:stateChanged,
    onWpmChange(wpm) { settings.targetWPM=wpm; persist({targetWPM:wpm}); updateSpeed(); }
  });

  function notice(message, timeout=3500) {
    clearTimeout(toastTimer);
    $('notice').textContent=message;
    $('notice').hidden=false;
    if (timeout) toastTimer=setTimeout(() => $('notice').hidden=true,timeout);
  }

  function persist(changes) {
    if (storage.store) storage.store.set(changes).catch(() => notice('Could not save settings.'));
    else {
      try { localStorage.setItem('vr.preferences', JSON.stringify(settings)); }
      catch { notice('Settings are only available for this session.'); }
    }
  }

  function icon(id, name) { $(id).querySelector('use').setAttribute('href','#'+name); }
  function describe(id, label, shortcut='') {
    $(id).setAttribute('aria-label',label);
    $(id).title=label+shortcut;
  }

  function apply() {
    const dark=settings.theme==='dark' || (settings.theme==='auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark',dark);
    document.querySelector('meta[name=theme-color]').content=dark ? '#141818' : '#f7f6f1';
    icon('theme',dark ? 'sun' : 'moon');
    describe('theme',dark ? 'Use light theme' : 'Use dark theme');
    for (const input of $('preferences').querySelectorAll('input,select')) {
      input[input.type==='checkbox' ? 'checked' : 'value']=settings[input.id];
    }
    root.style.setProperty('--face',{serif:'var(--serif)',sans:'system-ui, sans-serif',mono:'monospace'}[settings.font]);
    root.style.setProperty('--focus',settings.orpColor);
    $('scene').hidden=!settings.landscape;
    $('passage').hidden=!settings.contextStrip;
    $('collapse').setAttribute('aria-expanded',String(settings.contextStrip));
    player.updateSettings(settings);
    updateSpeed();
    fit();
    follow();
  }

  function updateSpeed() {
    const wpm=player.getWPM();
    $('speed').value=wpm;
    $('slower').disabled=wpm<=Player.MIN_WPM;
    $('faster').disabled=wpm>=Player.MAX_WPM;
    if (!tokens) return;
    // A reverse cumulative sum keeps the countdown constant-time during playback.
    times=new Float64Array(tokens.length+1);
    for (let i=tokens.length-1;i>=0;i--) {
      times[i]=times[i+1]+timing.wordDuration(tokens[i],{wpm,timing:settings.timing});
      if (i<tokens.length-1 && tokens[i].isParagraphEnd) times[i]+=timing.paragraphBeat(wpm,settings.timing);
    }
    remaining();
  }

  function remaining() {
    const seconds=player.getState()==='finished' ? 0 : Math.ceil(times[player.getIndex()]/1000);
    $('remaining').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' left';
  }

  function fit() {
    const word=$('word');
    const width=word.clientWidth;
    const size=Math.min(settings.fontSizePx,word.clientHeight*.44,width*.16);
    word.style.setProperty('--size',size+'px');
    const needed=2*Math.max($('left').offsetWidth,$('right').offsetWidth)+$('pivot').offsetWidth;
    const available=width-Math.min(60,width*.16);
    if (needed>available) word.style.setProperty('--size',size*available/needed+'px');
  }

  // Page the transcript so a book never needs hundreds of thousands of DOM nodes.
  const pageSize=500;
  let start;
  function passage(index) {
    start=Math.floor(index/pageSize)*pageSize;
    const end=Math.min(start+pageSize,tokens.length);
    const container=$('passage');
    container.replaceChildren();
    function jump(label,to) {
      const btn=document.createElement('button');
      btn.textContent=label;
      btn.onclick=() => { player.pause(); player.seekToIndex(to); };
      container.append(btn);
    }
    if (start) jump('← Previous section',start-1);
    let p;
    for (let i=start;i<end;i++) {
      if (i===start || tokens[i-1].isParagraphEnd) {
        p=document.createElement('p');
        p.dir='auto';
        if (tokens[i].kind==='heading') p.style.fontWeight='bold';
        container.append(p);
      } else p.append(' ');
      const span=document.createElement('span');
      span.dataset.index=i;
      span.id='w-'+i;
      span.textContent=tokens[i].text;
      p.append(span);
    }
    if (end<tokens.length) jump('Next section →',end);
    container.scrollTop=0;
  }

  function follow() {
    const box=$('passage');
    if (!active || !$('follow').checked || !box.clientHeight) return;
    const offset=active.getBoundingClientRect().top-box.getBoundingClientRect().top;
    if (offset<0 || offset>box.clientHeight*.66) box.scrollTop+=offset-box.clientHeight*.32;
  }

  function render(frame) {
    const beat=frame.type==='beat';
    const parts=orp.split(beat ? '' : frame.token.text);
    for (const part of ['left','pivot','right']) $(part).textContent=parts[part];
    if (beat) return;
    const {index,total}=frame;
    $('word').classList.toggle('heading',frame.token.kind==='heading');
    $('word').dir=/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(frame.token.text) ? 'rtl' : 'ltr';
    fit();
    $('progress').value=index;
    $('progress').style.setProperty('--fill',(total===1 ? 100 : 100*index/(total-1))+'%');
    $('position').textContent=(index+1).toLocaleString()+' / '+total.toLocaleString()+' words';
    remaining();
    if (start===undefined || index<start || index>=start+pageSize) passage(index);
    if (active) active.classList.remove('current');
    active=$('w-'+index);
    active.classList.add('current');
    follow();
    if (index%20===0) remember();
  }

  function stateChanged(state) {
    document.body.classList.toggle('playing',state==='playing');
    const label={idle:'Ready',playing:'Reading',paused:'Paused',finished:'Finished'}[state];
    const action=state==='playing' ? 'Pause' : state==='finished' ? 'Replay' : 'Play';
    $('state').textContent=label;
    describe('toggle',action,' (Space)');
    icon('toggle',state==='playing' ? 'pause' : state==='finished' ? 'restart' : 'play');
    if (state==='paused' || state==='finished') { remember(); remaining(); }
    if (state==='paused' && !$('pivot').textContent) player.seekToIndex(player.getIndex());
  }

  function load(doc) {
    const words=tokenizer.tokenizeBlocks(doc.blocks);
    if (!words.length) throw Error('No readable text found. Try a text-based file or paste text.');
    remember();
    current=doc;
    tokens=words;
    start=undefined;
    $('title').textContent=doc.title;
    $('title').title=doc.title;
    $('progress').max=Math.max(1,tokens.length-1);
    $('progress').disabled=tokens.length===1;
    player.setTokens(tokens);
    updateSpeed();
    player.seekToIndex(position(doc));
    bookmark();
    window.scrollTo(0,0);
  }

  // Text is stored only on explicit save. A separate cursor avoids rewriting a book on every seek.
  const cursor=id => 'vr.position.'+id;
  function remember() {
    if (current?.id) {
      try { localStorage.setItem(cursor(current.id),player.getIndex()); }
      catch { /* unavailable in some private browsing modes */ }
    }
  }
  function position(doc) {
    if (doc.id) {
      try { return Number(localStorage.getItem(cursor(doc.id))) || 0; } catch { return 0; }
    }
    return 0;
  }
  function library(action) {
    return new Promise((resolve,reject) => {
      const open=indexedDB.open('velocireader',1);
      open.onerror=() => reject(open.error);
      open.onupgradeneeded=() => open.result.createObjectStore('books',{keyPath:'id',autoIncrement:true});
      open.onsuccess=() => {
        const db=open.result;
        const tx=db.transaction('books','readwrite');
        const request=action(tx.objectStore('books'));
        tx.oncomplete=() => resolve(request.result);
        tx.onabort=() => reject(tx.error);
        db.close();
      };
    });
  }
  function bookmark() {
    $('save').setAttribute('aria-pressed',String(!!current.id));
    describe('save',current.id ? 'View in library' : 'Save to library');
  }
  $('save').onclick=async () => {
    if (current.id) return shelf();
    const doc=current;
    $('save').disabled=true;
    try {
      doc.id=await library(store => store.add(doc));
      remember();
      bookmark();
      notice('Saved to your library on this device.');
    } catch { notice('Could not save this text. Check browser storage.'); }
    finally { $('save').disabled=false; }
  };
  async function shelf() {
    player.pause();
    remember();
    try {
      const books=await library(store => store.getAll());
      $('books').replaceChildren();
      for (const book of books.reverse()) {
        const row=document.createElement('div');
        row.className='entry';
        const open=document.createElement('button');
        open.textContent=book.title+' · Word '+(position(book)+1).toLocaleString();
        open.onclick=() => { $('saved').close(); load(book); };
        const remove=document.createElement('button');
        remove.textContent='Remove';
        remove.onclick=async () => {
          if (!confirm('Remove “'+book.title+'” from this device?')) return;
          await library(store => store.delete(book.id));
          if (book.id===current.id) { delete current.id; bookmark(); }
          localStorage.removeItem(cursor(book.id));
          row.remove();
        };
        row.append(open,remove);
        $('books').append(row);
      }
      $('saved').showModal();
    } catch { notice('The local library is unavailable in this browser.'); }
  }

  function show(id) { player.pause(); $(id).showModal(); }
  $('shelf').onclick=shelf;
  $('keys').onclick=() => show('shortcuts');
  $('settings').onclick=() => show('preferences');
  $('paste-text').onclick=() => show('editor');
  document.querySelectorAll('.close').forEach(btn => btn.onclick=() => btn.closest('dialog').close());
  $('text').oninput=() => $('text').setCustomValidity('');
  $('editor').querySelector('form').onsubmit=e => {
    e.preventDefault();
    const text=$('text').value.trim();
    if (!text) {
      $('text').setCustomValidity('Enter some text to read.');
      $('text').reportValidity();
      return;
    }
    load({title:$('name').value.trim() || text.split(/\s+/).slice(0,6).join(' ').slice(0,80),blocks:imports.plain(text)});
    $('editor').close();
    e.target.reset();
  };
  document.addEventListener('paste',e => {
    if (document.querySelector('dialog[open]') || e.target.tagName==='INPUT') return;
    const text=e.clipboardData.getData('text/plain');
    if (!text.trim()) return;
    e.preventDefault();
    show('editor');
    $('text').value=text;
    $('text').setCustomValidity('');
  });

  async function openFile(file) {
    if (!file || writing) return;
    player.pause();
    writing=true;
    $('open').disabled=true;
    notice('Opening '+file.name+'…',0);
    try {
      const blocks=await imports.read(file);
      load({title:file.name.replace(/\.[^.]+$/,''),blocks});
      $('notice').hidden=true;
    } catch (err) { notice(err.message || 'Cannot read this file.',6000); }
    finally { writing=false; $('open').disabled=false; }
  }
  $('open').onclick=() => { player.pause(); $('file-input').click(); };
  $('file-input').onchange=e => { openFile(e.target.files[0]); e.target.value=''; };
  document.addEventListener('dragover',e => {
    if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging'); }
  });
  document.addEventListener('dragleave',e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
  document.addEventListener('drop',e => {
    document.body.classList.remove('dragging');
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) openFile(e.dataTransfer.files[0]);
  });

  function change(key,value) { settings[key]=value; apply(); persist({[key]:value}); }
  $('preferences').onchange=e => {
    const input=e.target;
    change(input.id,input.type==='checkbox' ? input.checked : input.type==='range' ? Number(input.value) : input.value);
  };
  $('defaults').onclick=() => {
    const reset={};
    for (const key of ['font','fontSizePx','orpColor','landscape','contextStrip','rampUp','theme','targetWPM']) reset[key]=defaults[key];
    Object.assign(settings,reset);
    apply(); persist(reset);
  };
  $('theme').onclick=() => change('theme',root.classList.contains('dark') ? 'light' : 'dark');
  $('collapse').onclick=() => change('contextStrip',!settings.contextStrip);
  $('follow').onchange=follow;
  $('passage').onclick=e => {
    if (e.target.dataset.index!==undefined && !getSelection().toString()) player.seekToIndex(Number(e.target.dataset.index));
  };
  $('word').onclick=$('toggle').onclick=() => player.toggle();
  $('prev').onclick=() => player.prevSentence();
  $('next').onclick=() => player.nextSentence();
  $('reset').onclick=() => player.pause().seekToIndex(0);
  $('slower').onclick=() => player.nudgeWPM(-25);
  $('faster').onclick=() => player.nudgeWPM(25);
  $('speed').onchange=e => {
    if (e.target.value) player.setWPM(Number(e.target.value));
    e.target.value=player.getWPM();
  };
  $('speed').onkeydown=e => { if (e.key==='Enter') e.target.blur(); };
  $('progress').oninput=e => player.seekToIndex(Number(e.target.value));
  function focusMode(on) {
    document.body.classList.toggle('focus',on);
    icon('focus',on ? 'shrink' : 'expand');
    describe('focus',on ? 'Exit focus mode' : 'Focus mode',' (F)');
    window.scrollTo(0,0);
    fit(); follow();
  }
  $('focus').onclick=() => focusMode(!document.body.classList.contains('focus'));
  document.addEventListener('keydown',e => {
    if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return;
    if (e.key==='Escape') { focusMode(false); return; }
    if (e.target.tagName==='INPUT' && (e.target.type==='number' || e.key!==' ')) return;
    if (e.key===' ' && e.target.matches('button:focus-visible, input[type=checkbox]')) return;
    const keys={' ':'toggle',arrowleft:'prev',arrowright:'next',arrowup:'faster',arrowdown:'slower','+':'faster','-':'slower',r:'reset',f:'focus','?':'keys'};
    const id=keys[e.key.toLowerCase()];
    if (id) { e.preventDefault(); $(id).click(); }
  });
  document.addEventListener('visibilitychange',() => { if (document.hidden) { player.pause(); remember(); } });
  window.addEventListener('pagehide',remember);
  new ResizeObserver(fit).observe($('word'));

  async function init() {
    settings={...defaults};
    try {
      const stored=storage.store ? await storage.store.get() : JSON.parse(localStorage.getItem('vr.preferences'));
      if (stored) Object.assign(settings,stored);
    } catch { /* continue in memory */ }
    apply();
    load(sample);
    if (storage.store) storage.store.onChange(next => { settings=next; apply(); });
    // The web build alone includes a manifest and an offline shell.
    if (document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => notice('Offline installation is unavailable.'));
    }
  }
  init();
})();
