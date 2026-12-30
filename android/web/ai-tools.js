'use strict';
// Service discovery is deliberately manual. No example prompts, GPS fix or
// media URLs are sent when opening this page or reading a saved suggestion.
const AiTools=(()=>{
 const owner=()=>SocialUI.memberId();
 const all=()=>Array.isArray(data.savedWriting)?data.savedWriting:[];
 const mine=()=>owner()?all().filter(t=>t&&t.owner===owner()&&typeof t.body==='string'&&
   typeof t.title==='string'&&typeof t.kind==='string'&&typeof t.id==='string'):[];
 const commands=[
  ['edition','journal','智能成册','1–6 张照片 · 先预览，按需生成图注'],
  ['observe','focus','看图笔记','识别照片后，选框核对外形与姿态'],
  ['journal','journal','手帐排版与改写','打开手帐 → 排版 → 页面助手'],
  ['forum','chat','帖子帮写','润色、分享或整理鉴定求助'],
  ['notes','quill','随手记问答','打开笔记，按摘录回答并核对出处'],
  ['find','search','找鸟线索','选目标鸟种，对照生境与资料来源'],
  ['trip','pin','出行顾问','选地点、日期与时段，规划观鸟路线']
 ];
 function button(host,kind,read){
  const user=owner();
  if(!user)return;
  const b=document.createElement('button');
  b.className='keep-answer';b.type='button';b.innerHTML=icon('mark',16)+'保留文字';
  b.title='保存至本机的「千问助手」，不含图片或提问';
  b.onclick=()=>{
   if(!b.isConnected||user!==owner())return;
   const [title,body]=read().map(t=>String(t||'').trim());
   if(!body||title.length>100||body.length>8000)return toast('请检查要保留的文字和长度');
   if(mine().some(t=>t.kind===kind&&t.title===title&&t.body===body))return toast('这段文字已保留');
   if(all().length>=80)return toast('已保留 80 条，请先整理本机的写作记录');
   const record={id:SocialUI.ref(),owner:user,kind,created:Date.now(),title,body};
   if(patch({savedWriting:[record,...all()]}))toast('已保存到「我的 → 千问助手」，仅限这台设备');
  };
  host.appendChild(b);
 }
 function open(){
  const f=FieldPages.push('千问助手','ai-hub');
  const logged=!!owner();
  f.body.innerHTML='<button class="ai-land" data-act="ai:story"><span><strong>逐图成页</strong><small>选 1–4 张照片，在排版里生成手帐</small></span>'+icon('right',20)+'</button>'+
   '<div class="box">'+commands.map(([key,k,title,desc])=>row('ai:'+key,title,desc,k)).join('')+'</div>'+
   section('本机与服务')+'<div class="box">'+
   (logged?row('ai:history','保留的文字',mine().length+' 条 · 仅本机','mark'):'')+
   row('ai:status','检查服务配置','查看写作、图像、听写与规划服务','refresh')+'</div>'+
   '<p class="ai-note">纯文字写作使用千问 Plus，带图请求使用千问视觉模型。可用性以服务配置为准。生成前请核对将发送的内容，写作建议不能确认鸟种。</p>'+
   (logged?'':btn('ai:login','登录羽迹','primary top'));
 }
 function check(){
  const f=FieldPages.push('服务配置','ai-hub');
  const ownerId=owner();
  if(!ownerId){
   f.body.innerHTML=empty('lock','登录后可以检查服务','先连接鸟友号，再检查服务器配置。检查不会提交观察或发起模型生成。',btn('ai:login','登录羽迹'));return;
  }
  const rows=[['writingCaps','写作、图像与听写'],['findCaps','找鸟线索'],['tripCaps','出行顾问']];
  f.body.innerHTML='<p class="ai-note">只读取服务器配置，不发送手帐、问题、照片或位置。实际可用性还取决于账号权限和服务额度。</p>'+
   rows.map(([op,t])=>'<section class="ai-check" id="'+op+'"><h3>'+t+'</h3><div role="status"></div></section>').join('')+
   '<button class="secondary top" id="probeAgain">重新检查</button>';
  const retry=f.body.querySelector('#probeAgain');
  let run=0;f.leave=()=>run++;
  async function load(){
   if(retry.disabled||ownerId!==owner())return;
   retry.disabled=true;
   const n=++run,valid=()=>n===run&&ownerId===owner()&&f.el.isConnected;
   await Promise.all(rows.map(async([op])=>{
    const dest=f.body.querySelector('#'+op+' div');
    dest.textContent='正在检查…';
    const item=(label,v)=>'<div class="ai-config"><span>'+label+'</span><b>'+esc(v||'未提供')+'</b></div>';
    try{
     const c=await SocialUI.call(op,{owner:ownerId});
     if(!valid())return;
     if(!c||c.version!==1||typeof c.configured!=='boolean')throw 404;
     const known=(label,active)=>item(label,!c.configured?'未配置':active?'已配置':'未启用');
     dest.innerHTML=op==='writingCaps'?
      item('文字模型',c.textModel)+item('图像模型',c.imageModel)+known('帖子与照片手帐',true)+
      known('随手记问答',c.notesAssistanceVersion===1)+known('页面助手',c.editorAssistanceVersion===1)+
      known('跨页参考与写作目标',c.editorContextVersion===1&&c.editorGoalVersion===1)+known('语音听写',c.asrEnabled):
      item('文字模型',c.model)+known('模型服务',true)+(op==='findCaps'?
       known('生境与来源',c.habitatContext&&c.sourceCitations)+item('地点查询',c.placeLookupConfigured?'已配置':'未配置'):
       item('查询距离',Array.isArray(c.ranges)&&c.ranges.length?c.ranges.join(' / ')+' km':''));
    }catch(e){
     if(valid())dest.textContent=e===403?'当前账号没有此权限。':e===404?'此服务器未提供对应配置。':'暂时无法读取，请检查网络与登录状态。';
    }
   }));
   if(valid())retry.disabled=false;
  }
  retry.onclick=load;load();
 }
 function history(){
  const f=FieldPages.push('保留的文字','ai-hub');
  const date=t=>new Date(t.created).toLocaleDateString('zh-CN');
  function list(){
   const rows=mine();
   f.body.innerHTML='<p class="ai-note">仅列出本账号主动保留的文字，不含提问与图片。这些文字不会随 ZIP 迁移，请先复制重要内容。删除这里的记录不会移除已保存的副本。</p>'+
    (rows.length?'<div class="box">'+rows.map((t,i)=>row('ai:read,'+i,t.title||t.body.slice(0,36),t.kind+' · '+date(t),'draftPages')).join('')+'</div>':
     empty('mark','还没有保留的文字','在笔记问答、帖子帮写或手帐图文建议中，点「保留文字」。'));
   f.rows=rows;
  }
  f.resume=list;list();
 }
 function view(t){
  const f=FieldPages.push(t.kind,'ai-hub');
  f.record=t;
  const canDraft=t.body.length<=2000&&t.title.length<=100;
  f.body.innerHTML='<article class="ai-check"><h3>'+esc(t.title||t.kind)+'</h3><p class="quill-old">'+esc(t.body)+'</p></article>'+
   '<p class="ai-note">AI 辅助文字，请核对后再使用。不会自动发布。</p>'+
   '<div class="pairs">'+btn('ai:copy','复制文字','secondary','copy')+(canDraft?btn('ai:draft','讨论草稿','primary','edit'):'')+'</div>'+
   btn('ai:delete','删除此条','danger top','discard');
 }
 function act(action){
  const [key,i]=action.split(','),f=FieldPages.current();
  if(key==='open')return open();
  if(!f||!f.el.classList.contains('ai-hub'))return;
  if(key==='status')return check();
  if(key==='history')return history();
  if(key==='read'&&f.rows&&f.rows[i]&&f.rows[i].owner===owner())return view(f.rows[i]);
  if(['delete','confirm','copy','draft'].includes(key)){
   const t=f.record;
   if(!t||!owner()||t.owner!==owner())return;
   if(key==='copy'){
    const value=[t.title,t.body].filter(Boolean).join('\n');
    if(native.copyText){native.copyText(value);return toast('已复制文字');}
    return sheet('复制文字','长按选择文字。','<textarea readonly>'+esc(value)+'</textarea>');
   }
   if(key==='draft'){
    FieldPages.pop(true,true);
    return SocialUI.fromNote('post',t.title,t.body);
   }
   if(key==='delete')return sheet('删除这条文字？','只移除本机保留的建议，已有的手帐和草稿不受影响。',btn('ai:confirm','确认删除','danger'));
   if(patch({savedWriting:all().filter(v=>!v||v.owner!==t.owner||v.id!==t.id)})){closeSheet();FieldPages.pop();}
   return;
  }
  FieldPages.pop(true,true);
  if(key==='login'||key==='forum'&&!owner()){
   return SocialUI.act('account');
  }
  if(key==='edition'){go('journal');return Studio.act('new');}
  if(key==='observe'){if(data.draft&&data.draft.photo){go('identify');return FieldAI.act('open');}return go('focus');}
  if(key==='notes')return Notebook.act('list');
  if(key==='forum')return SocialUI.act('compose');
  if(key==='journal'||key==='story'){
   go('journal');
   if(key==='story')return Studio.act('new.story');
   return;
  }
  if(key==='trip'||key==='find'){Atlas.enter();return Atlas.act(key==='trip'?'advisor':'finder');}
 }
 return {act,button};
})();
