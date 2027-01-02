"""Authenticated test bridge. No requests leave the fixture."""
bridge="""
()=>{
 window.sent=[];window.wait=0;
 const handle=Field.social;
 Field.social=(op,q,t)=>{
   if(op!=='journalAI')return handle(op,q,t);
   const r=JSON.parse(q);sent.push(r);
   const result={version:1,requestId:r.requestId,title:'枝头一瞥',body:'一只小鸟停在枝头，翅膀收在身侧。',
    captions:r.images.map(x=>({id:x.id,text:'枝头小鸟',note:'鸟喙朝向一边。'})),
    imageReceipt:window.bad?['wrong']:r.images.map(x=>x.id),design:{variant:1,style:'nature',layout:'side',lead:r.images.length>1?'p1':undefined}};
   setTimeout(()=>receive('account'+t,JSON.stringify({result})),wait);
 };
}
"""
