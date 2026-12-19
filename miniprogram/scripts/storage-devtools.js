// Paste into WeChat DevTools > Console. Read-only. Prints counts and byte totals only.
// Run the same script twice in the same JS context for a delta. Reload resets the baseline.
(async function birdStorage() {
  const report = {version:131,inventory:'unavailable', savedList:'unavailable', keyValueKiB:null, files:0, bytes:0, groups:{}};
  try {
    const {currentSize,limitSize}=wx.getStorageInfoSync();
    if(Number.isFinite(currentSize)&&Number.isFinite(limitSize)) report.keyValueKiB={used:currentSize,limit:limitSize};
  } catch {}
  try {
    const fs=wx.getFileSystemManager(), root=wx.env.USER_DATA_PATH.replace(/\/$/,''), seen=new Map();
    const read=(method,options)=>new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),8000);
      const done=data=>{clearTimeout(timer);resolve(data);};
      try {fs[method]({...options,success:done,fail:()=>done(null)});}catch{done(null);}
    });
    const group=path=>{
      if(/^miniprogramLog(?:\/|$)/i.test(path))return 'runtimeLogs';
      if(/^(?:bird-assistant-originals\/)?(?:exports|readonly-exports|clip-transfers|book-post-transfer|reading-backups-v1\/exports)\//.test(path))return 'backups';
      if(/^(?:bird-assistant-originals\/)?(?:received-books-v1|online-books|reading-backups-v1)\//.test(path))return 'books';
      if(/^(bird-assistant-originals|portable-originals)\//.test(path))return 'originals';
      if(/^bird-post-draft\//.test(path))return 'postDrafts';
      if(/^(capture-recovery-v1|restored-observations)\//.test(path))return 'recovery';
      if(/^(?:bird-(?:post-clips|post-photos|studio)-temp\/|bird-loop-)/.test(path))return 'mediaWork';
      if(/^journal-previews\//.test(path))return 'legacyCovers';
      if(/^journal-presets-v1\//.test(path))return 'papers';
      if(/^bird-assistant-appearance\//.test(path))return 'appearance';
      if(/^(display-media-cache|guide-photo-cache-v1|bird-private-photo-previews)\//.test(path))return 'previews';
      if(/^canvas-/.test(path))return 'canvas';
      if(/^(journal-exports|post-media-exports)\//.test(path))return 'outputs';
      const saved=path.startsWith('store:');
      if(/\.(?:mp4|mov|webm|m4v|3gp|avi)$/i.test(path))return saved?'savedVideo':'otherVideo';
      if(/\.(?:jpe?g|png|heic|gif|webp|avif|bmp)$/i.test(path))return saved?'savedImages':'otherImages';
      if(/\.(?:mp3|m4a|wav|aac|silk|ogg)$/i.test(path))return saved?'savedAudio':'otherAudio';
      if(/\.(?:zip|birdbackup|birdjournal|birdreading|birddraft|birdclip)$/i.test(path))return 'archives';
      if(/\.log$/i.test(path))return 'otherLogs';
      return saved?'savedFiles':'other';
    };
    const add=(name,bytes,fromList,modified)=>{
      if(typeof name!=='string'||!name||/[\\\x00-\x1f]/.test(name)||/(?:^|\/)\.{1,2}(?:\/|$)/.test(name)||!Number.isSafeInteger(bytes)||bytes<0)return false;
      let path;
      if(name.startsWith(root+'/'))path=name.slice(root.length+1);
      else if(/^(?:(?:https?|wxfile):\/\/usr|\/usr)\//.test(name))path=name.replace(/^(?:(?:https?|wxfile):\/\/usr|\/usr)\//,'');
      else if(fromList&&/^(?:https?|wxfile):\/\/store[\/_]/.test(name))path=name.replace(/^(?:https?|wxfile):\/\/store/,'store:');
      else if(name.includes('://')||name.startsWith('//')||fromList&&!name.startsWith('/'))return false;
      else path=name.replace(/^\//,'');
      if(!path||path.startsWith('/'))return false;
      if(seen.has(path))return seen.get(path)===bytes;
      if(!Number.isSafeInteger(report.bytes+bytes))return false;
      seen.set(path,bytes);
      const key=group(path), row=report.groups[key] || (report.groups[key]={files:0,bytes:0,largestBytes:0});
      row.files++;row.bytes+=bytes;row.largestBytes=Math.max(row.largestBytes,bytes);
      // Native bridge timestamps can be in seconds or milliseconds. No exact dates leave the console.
      if(Number.isFinite(modified)&&modified>0){
        const age=Date.now()-(modified<1e11?modified*1000:modified);
        if(age>=0&&age<=15*60*1000)row.modifiedLast15Min=(row.modifiedLast15Min||0)+1;
      }
      report.files++;report.bytes+=bytes;
      return true;
    };
    const [tree,saved]=await Promise.all([read('stat',{path:root,recursive:true}),read('getSavedFileList',{})]);
    for(const [source,rows] of [['inventory',tree?.stats],['savedList',saved?.fileList]]){
      if(!Array.isArray(rows))continue;
      report[source]=rows.length>20000?'partial':'ok';
      for(const row of rows.slice(0,20000)){
        try{
          const ok=source==='inventory'?(!row.stats.isFile()||add(row.path,row.stats.size,false,row.stats.lastModifiedTime)):add(row.filePath,row.size,true);
          if(!ok)report[source]='partial';
        }catch{report[source]='partial';}
      }
    }
  } catch {report.inventory='partial';}
  // Keep one anonymous aggregate only in this console session. Never persist paths or touch wx storage.
  if(report.inventory==='ok'&&report.savedList==='ok')try{
    const id=Symbol.for('bird.storage.snapshot.04131'), now=Date.now(), last=globalThis[id];
    const groups=Object.entries(report.groups).map(([k,row])=>[k,row.files,row.bytes]);
    if(last){
      const changes={};
      for(const [k,f,b] of last.groups)changes[k]={files:-f,bytes:-b};
      for(const [k,f,b] of groups){const d=changes[k] || (changes[k]={files:0,bytes:0});d.files+=f;d.bytes+=b;}
      for(const [k,d] of Object.entries(changes))if(!d.files&&!d.bytes)delete changes[k];
      report.delta={seconds:Math.round((now-last.at)/1000),files:report.files-last.files,bytes:report.bytes-last.bytes,changes};
    }
    globalThis[id]={at:now,files:report.files,bytes:report.bytes,groups};
  }catch{}
  console.log('[Bird storage]',JSON.stringify(report));
  return report;
})()
