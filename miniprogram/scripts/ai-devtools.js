// Paste as one expression in WeChat DevTools. Append (false) to check routes, or (true)
// for one additional text-only request using a fixed synthetic example. No file or storage access.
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
      'UPSTREAM_UNAVAILABLE','INVALID_INPUT'];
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
    ['trip','map/trip-capabilities',d=>flag(d.configured)],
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
  if (generate===true && results.writing==='ready') {
    const requestId='smoke-'+Date.now().toString(36);
    const reply=await call('journal/suggestions',{version:1,requestId,purpose:'手帐',maxChars:80,
      prompt:'将这句测试文字缩写成一句，保留不确定性：树枝上停了一只鸟，种类未确认。',images:[]},28000);
    const d=reply.data;
    results.canary=reply.statusCode!==200?failure(reply):
      d?.version===1 && d.requestId===requestId && typeof d.body==='string' && d.body.trim() &&
      Array.from(d.body).length<=80 && typeof d.title==='string' && Array.from(d.title).length<=40 &&
      ['nature','magazine','minimal'].includes(d.design?.style) && [1,2,3].includes(d.design?.variant) &&
      (d.captions===undefined || (Array.isArray(d.captions)&&d.captions.length===0))?'validated':'invalid-reply';
  } else results.canary='not-requested';
  token='';
  return report();
})
