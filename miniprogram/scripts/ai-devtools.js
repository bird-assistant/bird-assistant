// Paste as one expression in WeChat DevTools. Append (false) to check routes, or (true)
// for one synthetic writing request. ('full') additionally tries note Q&A, one page edit,
// Finder and a trip. These may spend model quota. Uses a fixed public test origin only.
// Never reads files, app storage, clipboard, contacts, microphone, GPS or existing journals.
(async function birdDiagnostic(generate = false) {
  const results = {};
  const report = () => { console.log('[Bird diagnostics]', JSON.stringify(results)); return results; };
  if (typeof wx === 'undefined' || wx.getDeviceInfo?.().platform !== 'devtools') {
    results.login = 'devtools-only';
    return report();
  }
  const base = 'https://api.auroraliu.cn:8080';
  if (wx.getExtConfigSync?.().visionOrigin && wx.getExtConfigSync().visionOrigin !== base) {
    results.login = 'different-origin';
    return report();
  }
  function once(start, timeout) {
    return new Promise(resolve => {
      let task, settled = false;
      const finish = r => { if (!settled) { settled = true; clearTimeout(timer); resolve(r); } };
      const timer = setTimeout(() => {
        finish({statusCode:0,reason:'timeout'});
        try { task?.abort?.(); } catch {}
      }, timeout + 1000);
      const fail = e => finish({statusCode:0,reason:/domain list|合法域名/i.test(e?.errMsg||'')?'domain':'network'});
      try { task = start({timeout,success:finish,fail}); } catch { fail(); }
    });
  }
  let token = '';
  const call = (path,data,timeout=10000) => once(opts => wx.request({
    ...opts, url:base+'/api/v1/'+path, method:data?'POST':'GET',data,
    header:token?{Authorization:'Bearer '+token}:{}
  }),timeout);
  function failure(r) {
    const code=r.data?.error?.code;
    const known=['LOGIN_FAILED','LOGIN_UNAVAILABLE','AUTH_REQUIRED','AUTH_INVALID','NOT_CONFIGURED',
      'PROVIDER_AUTH','MODEL_UNAVAILABLE','PROVIDER_INPUT','TIMEOUT','RATE_LIMITED','INVALID_OUTPUT',
      'UPSTREAM_UNAVAILABLE','INVALID_INPUT','FINDER_OUTPUT','FINDER_NO_SOURCES','FINDER_TIME',
      'FINDER_PROTECTED','TRIP_PROVIDER_AUTH','TRIP_PROVIDER_BUSY','TRIP_TIME','TRIP_TIMEOUT',
      'TRIP_NOT_CONFIGURED','TRIP_OUTPUT','TRIP_PROVIDER','TRIP_BUSY'];
    return r.statusCode===404?'missing-404':r.statusCode===0?r.reason:
      'HTTP-'+r.statusCode+(known.includes(code)?'-'+code:'');
  }
  const login=await once(opts=>wx.login(opts),10000);
  if (!login?.code) { results.login=login.reason||'no-code';return report(); }
  const auth=await call('vision/auth/wechat',{code:login.code},15000);
  if (auth.statusCode!==200 || typeof auth.data?.access_token!=='string'||!auth.data.access_token ||
      !Number.isFinite(auth.data.expires_in)||auth.data.expires_in<=0) {
    results.login=auth.statusCode===200?'invalid-session':failure(auth);
    return report();
  }
  token=auth.data.access_token;
  results.login='ok';
  const flag=b=>b===true?'ready':b===false?'disabled':'unknown';
  const routes=[
    ['writing','journal/capabilities',d=>{
      results.voice=flag(d.asrEnabled);
      results.notes=d.notesAssistanceVersion===1?'supported':'unsupported';
      results.editor=d.editorAssistanceVersion===1?'supported':'unsupported';
      return flag(d.configured);
    }],
    ['finder','map/find-birds-capabilities',d=>flag(d.configured===true?d.webSearch===true&&d.sourceCitations===true:d.configured)],
    ['trip','map/trip-capabilities',d=>{results.tripTime=d.minutePrecision===true?'minute':'hour';return flag(d.configured);}],
    ['clips','community/clips/capabilities',d=>flag(d.enabled)],
    ['studio','community/media-studio/capabilities',d=>flag(d.clipsEnabled)],
    ['books','community/books/capabilities',d=>flag(d.privateBooks)],
    ['sync','community/journal-sync/capabilities',d=>flag(d.editableOriginals)],
    ['movies','journal/movies/capabilities',d=>flag(d.enabled)]
  ];
  for(let i=0;i<routes.length;i+=3) {
    await Promise.all(routes.slice(i,i+3).map(async ([name,path,read])=>{
      const reply=await call(path);
      results[name]=reply.statusCode!==200?failure(reply):reply.data?.version!==1?'unsupported':read(reply.data);
    }));
  }
  if ((generate===true||generate==='full') && results.writing==='ready') {
    const requestId='smoke-'+Date.now().toString(36);
    const reply=await call('journal/suggestions',{version:1,requestId,purpose:'手帐',maxChars:80,
      prompt:'将这句测试文字缩写成一句，保留不确定性：树枝上停了一只鸟，种类未确认。',images:[]},28000);
    const d=reply.data;
    results.canary=reply.statusCode!==200?failure(reply):
      d?.version===1 && d.requestId===requestId && typeof d.body==='string' && d.body.trim() &&
      Array.from(d.body).length<=80 && typeof d.title==='string' && Array.from(d.title).length<=40 &&
      ['nature','magazine','minimal'].includes(d.design?.style) && [1,2,3].includes(d.design?.variant) &&
      (d.captions===undefined || (Array.isArray(d.captions)&&d.captions.length===0))?'validated':'invalid-reply';
    if(results.canary==='validated'){
      const text=d.title+' '+d.body;
      results.uncertainty=/未确定|未确认|不确定|尚不|不详|未知|待定|待确认|待鉴定|无法确定|不明|未明/.test(text)?'present':'review';
      results.perch=/树枝|枝头|枝上|树梢/.test(text)?'present':'review';
    }
  } else results.canary='not-requested';
  if(generate==='full'){
    const id=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
    const hasText=s=>typeof s==='string'&&!!s.trim();
    const question='河边有一只鸟，种类待定。';
    results.noteCheck=results.editCheck=results.tripCheck=results.finderCheck='not-requested';
    if(results.writing==='ready'&&results.notes==='supported'){
      const requestId=id('note');
      const r=await call('journal/note-answers',{version:1,requestId,question:'在哪里？请仅根据笔记回答。',
        sources:[{id:'n1',title:'测试',text:question}]},30000), d=r.data;
      results.noteCheck=r.statusCode!==200?failure(r):d?.version!==1||d.requestId!==requestId||
        !hasText(d.answer)||!Array.isArray(d.citations)||!d.citations.every(c=>c?.sourceId==='n1'&&hasText(c.quote)&&question.includes(c.quote))?
        'invalid-reply':d.insufficient===true?'insufficient':d.insufficient===false&&d.answer.includes('河边')&&
          d.citations.some(c=>c.quote.includes('河边'))?'grounded':'review';
    }
    if(results.writing==='ready'&&results.editor==='supported'){
      const requestId=id('edit');
      const r=await call('journal/edit-suggestions',{version:1,requestId,instructions:'仅精简正文，保留地点与鸟种待定的意思。',includeText:true,
        allowPageLayout:false,page:{ratio:'3:4',style:'nature',variant:1,paper:'plain',background:'#ffffff'},
        elements:[{id:'text1',type:'text',role:'text',text:question}]},30000), d=r.data;
      results.editCheck=r.statusCode!==200?failure(r):d?.version!==1||d.requestId!==requestId||!Array.isArray(d.changes)||
        !d.changes.length||!d.changes.every(c=>c?.kind==='text'&&c.id==='text1'&&hasText(c.body))?'invalid-reply':
        d.changes.every(c=>/河边|河畔|河岸/.test(c.body)&&/待定|待确认|不明|未知|未确认|未确定/.test(c.body))?'scoped':'review';
    }
    const date=new Date(Date.now()+32*3600000).toISOString().slice(0,10);
    const origin={latitude:39.90,longitude:116.40,date,startHour:8,radius:30};
    if(results.finder==='ready'){
      const lookup=await call('species?q='+encodeURIComponent('鸳鸯')+'&limit=20&offset=0');
      const bird=Array.isArray(lookup.data?.items)?lookup.data.items.find(b=>b?.name==='鸳鸯'&&hasText(b.id)):null;
      if(!bird)results.finderCheck=lookup.statusCode===200?'species-unavailable':failure(lookup);
      else{
        const r=await call('map/find-birds',{version:1,...origin,startMinute:30,speciesIds:[bird.id]},60000),d=r.data;
        const sources=new Set((Array.isArray(d?.sources)?d.sources:[]).filter(s=>/^S\d+$/.test(s?.id)&&/^https:\/\/[^/\s]+/i.test(s.url)).map(s=>s.id));
        results.finderCheck=r.statusCode!==200?failure(r):d?.version!==1||!hasText(d.summary)||
          d.origin?.latitude!==origin.latitude||d.origin?.longitude!==origin.longitude||Date.parse(d.departure)!==Date.parse(date+'T08:30:00+08:00')||
          !Array.isArray(d.items)||!d.items.every(v=>hasText(v?.name)&&Array.isArray(v.sourceIds)&&v.sourceIds.length&&v.sourceIds.every(k=>sources.has(k))&&
            Array.isArray(v.speciesIds)&&v.speciesIds.every(k=>k===bird.id))?'invalid-reply':
          !d.items.length?'no-places':d.items.some(v=>v.speciesIds.includes(bird.id))?'linked':'review';
      }
    }
    if(results.trip==='ready'){
      const minute=results.tripTime==='minute'?30:0;
      const r=await call('map/trip-plan',{...origin,...(minute?{startMinute:minute}:{}),hours:2,requestId:id('trip'),
        question:'仅按有依据的地点安排一次公园踏查，说明资料缺口，不要保证能看到鸟。'},60000),d=r.data;
      const expected=Date.parse(date+(minute?'T08:30':'T08:00')+':00+08:00');
      results.tripCheck=r.statusCode!==200?failure(r):!hasText(d?.answer)||!hasText(d.turn)||Date.parse(d.start)!==expected||
        Date.parse(d.end)!==expected+7200000?'invalid-reply':d.engine==='public-records'?'records-only':
          d.engine==='dashscope'&&Array.isArray(d.sources)&&d.sources.length?'model-with-sources':'review';
    }
  }
  token='';
  return report();
})
