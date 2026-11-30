'use strict';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let lang = 'zh', compact = false;
const T = (zh,en) => lang === 'zh' ? zh : en;
const L = v => typeof v === 'object' && v !== null ? v[lang] || v.en || v.zh || '' : String(v ?? '');
const pair = (zh,en) => ({zh,en});
const paths = {
  home:'M3 10 12 3l9 7v10H3Z M9 20v-7h6v7', collection:'M5 3h14v18l-7-4-7 4Z',
  scan:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 12h10M12 7v10',
  chat:'M4 4h16v12H9l-5 5Z',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  leaf:'M20 3C8 2 3 9 6 16c7 6 16-1 14-13ZM5 21 17 7', arrow:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',
  camera:'M3 7h4l2-3h6l2 3h4v13H3ZM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  image:'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M16 7h.01',mic:'M8 5a4 4 0 0 1 8 0v7a4 4 0 0 1-8 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8',
  video:'M3 6h12v12H3Zm12 4 6-4v12l-6-4',locate:'M12 2v4m0 12v4M2 12h4m12 0h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6',
  pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  heart:'M12 21S2 14 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 6-10 13-10 13Z',
  clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4v6l4 2',settings:'M9 3h6l1 4 4 2v6l-4 2-1 4H9l-1-4-4-2V9l4-2ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  close:'m6 6 12 12M6 18 18 6',check:'m4 12 5 5L20 6', sound:'M4 10h4l5-5v14l-5-5H4Zm12-2a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  note:'M4 3h10l6 6v12H4ZM14 3v6h6M8 13h8M8 17h5',
  quiz:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9a2.5 2.5 0 1 1 3.8 2.2c-.8.4-1.3 1-1.3 1.9M12 17h.01'
};
function icon(n){return `<svg class="icon" data-icon="${n}" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]||paths.leaf}"/></svg>`;}
function btn(label,action,kind='',attrs=''){return `<button type="button" class="button ${kind}" data-action="${action}" ${attrs}>${label}</button>`;}
function note(text,kind=''){return `<div class="note ${kind}">${text}</div>`;}
function field(label,name,value='',type='text',hint=''){
  return `<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}">${hint?`<small>${hint}</small>`:''}</div>`;
}
function textarea(label,name,value=''){return `<div class="field"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}">${esc(value)}</textarea></div>`;}
function check(label,name,value=false){return `<label class="check"><input type="checkbox" name="${name}" ${value?'checked':''}>${label}</label>`;}
function select(label,name,options,value){return `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${options.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${t}</option>`).join('')}</select></div>`;}

const species = {
  sparrow:pair('树麻雀','Eurasian tree sparrow'),house:pair('家麻雀','House sparrow'),tit:pair('大山雀','Great tit'),
  kingfisher:pair('普通翠鸟','Common kingfisher'),cuckoo:pair('大杜鹃','Common cuckoo'),unresolved:pair('待鉴定','Unresolved')
};
const places={lake:pair('湖畔公园','Lakeside park'),wood:pair('林间小径','Woodland path')};
const users={me:pair('Baguette','Baguette'),lin:pair('林栖','Lin'),mei:pair('美宁','Mei'),yue:pair('晓月','Yue')};
let S, sequence=0, toastTimer, analysisTimer, audioTimer, audioContext;
const clone = x => structuredClone(x);
function sp(code){return species[code]?L(species[code]):code || L(species.unresolved);}
function place(loc){return loc?L(places[loc.place])+ (loc.custom?T(' · 自选点',' · selected point'):''):T('未添加地点','Location not added');}
function when(value){return value?esc(value.replace('T',' ')):T('观察时间未知','Observation time unknown');}
function myName(){return S.profile.name || 'Baguette';}
function observedSpecies(){return new Set(S.records.filter(r=>r.owner==='me'&&r.species!=='unresolved').map(r=>r.species)).size;}
const levelSteps=[
  {level:1,min:0,name:pair('观鸟新手','Birding novice')},
  {level:2,min:100,name:pair('入门观察者','Apprentice observer')},
  {level:3,min:300,name:pair('熟练观察者','Practised observer')},
  {level:4,min:700,name:pair('资深观鸟者','Experienced birder')},
  {level:5,min:1500,name:pair('鸟类观察专家','Birding specialist')},
  {level:6,min:3000,name:pair('观鸟大师','Master birder')}
];
const demoAccounts={
  lin:{uid:'7391042',level:4,bio:pair('沿着林间小径慢慢走，偏爱听声辨鸟。','Walks woodland paths slowly, identifying birds by ear.')},
  mei:{uid:'6158307',level:3,bio:pair('正在练习先看体形，再看颜色。','Practising shape first, then colour.')},
  yue:{uid:'5204168',level:2,bio:pair('周末去湖畔公园看水鸟。','Weekend waterbird watcher at Lakeside park.')}
};
const quizBank=[
  {id:'q-cuckoo',q:pair('大杜鹃（布谷鸟）以哪种繁殖方式闻名？','What breeding behaviour is the common cuckoo known for?'),options:[pair('巢寄生，把卵产在其他鸟的巢中','Brood parasitism, laying eggs in nests of other birds'),pair('自己掘洞筑巢','Digging its own burrow nest'),pair('在水面搭建浮巢','Building a floating nest'),pair('由群体共同育雏','Raising chicks cooperatively')],answer:0,explain:pair('大杜鹃把卵产在别的鸟巢里，由宿主代为孵化和育雏。','Common cuckoos lay eggs in the nests of other birds, leaving incubation and rearing to the hosts.')},
  {id:'q-order',q:pair('观察一只不熟悉的鸟时，较可靠的识别顺序是？','When watching an unfamiliar bird, which identification order is most reliable?'),options:[pair('只比对照片里的颜色','Compare colours in photos only'),pair('先看体形、姿态与行为，再看颜色和细节','Note shape, posture and behaviour first, then colour and detail'),pair('只听叫声就足够','Rely on the call alone'),pair('先数清羽毛数量','Count the feathers first')],answer:1,explain:pair('体形、姿态和行为受光线影响较小，先判断类群再看颜色细节更可靠。','Shape, posture and behaviour change less with light; grouping the bird first makes later colour details more reliable.')},
  {id:'q-heron',q:pair('苍鹭细长尖锐的喙最适合做什么？','What does the long, pointed bill of a grey heron suit best?'),options:[pair('啄开坚果','Cracking nuts'),pair('在浅水中捕鱼','Catching fish in shallow water'),pair('吸食花蜜','Drinking nectar'),pair('撕开树皮','Tearing bark')],answer:1,explain:pair('苍鹭常在浅水静立，用长喙快速夹住鱼虾。','Grey herons stand still in shallow water and stab at fish and crustaceans with the long bill.')},
  {id:'q-morning',q:pair('一天中许多鸟类最活跃、也最适合观鸟的时段通常是？','When are many birds most active and easiest to watch?'),options:[pair('正午','At noon'),pair('清晨','Early morning'),pair('午夜','At midnight'),pair('下午最热的时候','In the hottest afternoon')],answer:1,explain:pair('清晨鸟鸣与觅食活动最集中，光线也较柔和。','Dawn concentrates birdsong and foraging, and the light is softer.')},
  {id:'q-migration',q:pair('候鸟长距离迁徙时主要依靠什么辨别方向？','What mainly guides migratory birds over long distances?'),options:[pair('只靠出生地的记忆','Memory of the birthplace alone'),pair('太阳、星辰与地磁等多种线索','Several cues such as the sun, stars and geomagnetic field'),pair('只靠气味','Smell alone'),pair('随气流任意漂流','Drifting with the wind')],answer:1,explain:pair('研究认为候鸟综合使用太阳、星辰、地磁和地形等多种线索。','Research suggests migrants combine the sun, stars, geomagnetic cues and landmarks.')},
  {id:'q-nest',q:pair('遇到正在育雏的鸟巢，合适的做法是？','What is the right thing to do near a nest with chicks?'),options:[pair('靠近拍摄特写','Move close for close-up photos'),pair('保持距离并尽快离开','Keep your distance and move away'),pair('清理巢边枝叶','Clear branches around the nest'),pair('投喂食物吸引亲鸟','Offer food to attract the parents')],answer:1,explain:pair('干扰育雏可能导致弃巢，观鸟时应保持距离并缩短停留。','Disturbance can cause nest abandonment; keep distance and keep visits short.')},
  {id:'q-wave',q:pair('观鸟时说的“鸟浪”通常指什么？','In birding, what is a “bird wave”?'),options:[pair('鸟群集体俯冲入水','A flock diving into water together'),pair('多种鸟组成的混合觅食群依次经过','A mixed-species foraging flock moving through'),pair('大风把鸟吹落地面','Strong wind grounding birds'),pair('夜间迁徙的鸟撞上建筑','Night migrants striking buildings')],answer:1,explain:pair('鸟浪是不同鸟种结成的混合群，沿林间依次觅食移动。','A bird wave is a mixed-species flock moving through the trees to forage.')},
  {id:'q-beak',q:pair('鸟喙（嘴）的形状主要与什么有关？','What does bill shape mainly reflect?'),options:[pair('食性与取食方式','Diet and how it feeds'),pair('羽毛颜色','Plumage colour'),pair('迁徙距离','Migration distance'),pair('鸣叫音量','Call volume')],answer:0,explain:pair('细长的喙便于探入花中或泥里，粗短的喙适合咬开种子。','Slender bills probe flowers or mud, while stout bills crack seeds.')}
];
function dayKey(d=new Date()){const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;}
function dayIndex(d=new Date()){return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);}
function questionForDate(d){return quizBank[((dayIndex(d)%quizBank.length)+quizBank.length)%quizBank.length];}
function todayQuestion(){return questionForDate(new Date());}
function todayQuizAnswer(){return S.quiz.answers[dayKey()]||null;}
function quizStats(){const v=Object.values(S.quiz.answers);return {days:v.length,correct:v.filter(a=>a.correct).length};}
function nowStamp(d=new Date()){const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;}
function noteText(n){return typeof n.text==='object'?L(n.text):String(n.text||'');}
function seedDay(n){const d=new Date();d.setDate(d.getDate()-n);return d;}
const badgeCatalog=[
  {id:'first-note',name:pair('初次记录','First record'),hint:pair('保存第 1 条私人观察','Save your first private observation'),goal:1,count:()=>S.records.filter(r=>r.owner==='me').length},
  {id:'sound-ear',name:pair('鸣声倾听','Listen for calls'),hint:pair('保存 1 条声音线索','Save one sound clue'),goal:1,count:()=>S.records.filter(r=>r.owner==='me'&&r.media?.kind==='sound').length},
  {id:'five-notes',name:pair('五步足迹','Five footsteps'),hint:pair('保存 5 条私人观察','Save five private observations'),goal:5,count:()=>S.records.filter(r=>r.owner==='me').length},
  {id:'three-species',name:pair('三类辨识','Three species'),hint:pair('标注 3 个不同鸟种','Identify three different species'),goal:3,count:()=>observedSpecies()},
  {id:'collector',name:pair('收藏家','Collector'),hint:pair('收藏 3 条记录','Collect three records'),goal:3,count:()=>S.collect.size},
  {id:'map-guide',name:pair('地图引路人','Map guide'),hint:pair('发布 1 条地图贡献','Publish one map contribution'),goal:1,count:()=>S.pins.filter(p=>p.owner==='me'&&p.available).length},
  {id:'community-voice',name:pair('社区分享者','Community voice'),hint:pair('发布 1 篇帖子或回复','Publish a post or reply'),goal:1,count:()=>S.posts.filter(p=>p.owner==='me'&&p.available).length+S.posts.reduce((n,p)=>n+p.replies.filter(r=>r.owner==='me').length,0)},
  {id:'garden-green',name:pair('庭院常青','Evergreen garden'),hint:pair('达到 Lv.4','Reach Lv.4'),goal:4,count:()=>currentLevel().level},
  {id:'quiz-first',name:pair('每日一问','Daily quizzer'),hint:pair('累计参与 1 天每日问答','Join the daily quiz on one day'),goal:1,count:()=>quizStats().days},
  {id:'quiz-three',name:pair('三日不辍','Three-day quizzer'),hint:pair('累计参与 3 天每日问答','Join the daily quiz on three days'),goal:3,count:()=>quizStats().days},
  {id:'quiz-five',name:pair('识鸟小达人','Bird quiz whiz'),hint:pair('累计答对 5 道每日问答','Answer five daily questions correctly'),goal:5,count:()=>quizStats().correct}
];
function xp(){
  return 20+S.records.filter(r=>r.owner==='me').length*30+observedSpecies()*10
    +S.records.filter(r=>r.owner==='me'&&r.media?.kind==='sound').length*15
    +S.pins.filter(p=>p.owner==='me'&&p.available).length*20
    +S.posts.filter(p=>p.owner==='me'&&p.available).length*25
    +S.posts.reduce((n,p)=>n+p.replies.filter(r=>r.owner==='me').length,0)*10
    +S.collect.size*5+quizStats().correct*10;
}
function currentLevel(total=xp()){
  let step=levelSteps[0],next=levelSteps[1];
  for(let i=0;i<levelSteps.length;i++)if(total>=levelSteps[i].min){step=levelSteps[i];next=levelSteps[i+1];}
  return {...step,min:step.min,next:next?next.min:null,toNext:next?next.min-total:0,percent:next?Math.round((total-step.min)/(next.min-step.min)*100):100,total};
}
function levelFor(owner){
  if(owner==='me')return currentLevel();
  return levelSteps[(demoAccounts[owner]?.level||1)-1];
}
function communityIdentity(owner){
  if(owner==='me'){
    const hidden=S.account.moderation!=='approved'||!!S.account.suspended;
    return {name:hidden?T('观鸟者','Observer'):myName(),avatar:hidden?null:S.profile.avatar,defaulted:hidden,level:currentLevel().level};
  }
  return {name:L(users[owner]),avatar:null,defaulted:false,level:demoAccounts[owner]?.level||1};
}
function avatarInner(owner){const id=communityIdentity(owner);return id.avatar?`<img src="${esc(id.avatar)}" alt="${esc(id.name)}">`:esc(id.name.slice(0,1));}
function levelTag(owner){
  const id=communityIdentity(owner);if(id.defaulted)return '';
  const lv=levelFor(owner);
  return `<span class="level-tag" title="${esc(L(lv.name))}">Lv.${lv.level}</span>`;
}
function author(obj){return obj.anonymous?T('匿名观鸟者','Anonymous observer'):obj.owner==='me'?communityIdentity('me').name:L(users[obj.owner]);}
function earnedBadges(){return badgeCatalog.filter(b=>b.count()>=b.goal);}
function myBadges(){
  const earned=new Set(earnedBadges().map(b=>b.id));
  return S.profile.badges.map(id=>badgeCatalog.find(b=>b.id===id)).filter(b=>b&&earned.has(b.id));
}
function communityPaused(){return !!S.account.suspended||S.account.moderation==='violation';}
function moderationBanner(){
  const m=S.account.moderation;
  if(m==='approved')return '';
  if(S.account.suspended)return `${note(m==='pending'?T('修改已提交重新审核。审核通过前，社区发布、回复与点赞仍暂停；通过后自动恢复。','Your edit is under review. Community posting, replies and likes stay paused until it is approved.'):T('资料被判定含有违规内容，社区发布、回复与点赞已暂停。请修改昵称、头像或简介并重新提交审核，通过后自动恢复。','Your profile was found to contain violating content, so posting, replies and likes in the community are paused. Edit your nickname, avatar or bio and resubmit; access resumes after approval.'),'error')}<div class="row"><button type="button" class="button small" data-action="edit-profile">${T('修改资料','Edit profile')}</button><button type="button" class="text-button" data-action="moderation">${T('审核详情','Review details')} ›</button></div>`;
  if(m==='pending')return `${note(T('昵称、头像与个人简介正在审核（机器粗筛 → 人工复检）。审核完成前，社区中以默认头像和“观鸟者”显示你的内容。','Your nickname, avatar and bio are in review (automated screening, then human re-check). Until it completes, the community shows your content with a default avatar and “Observer”.'),'warm')}<div class="row"><button type="button" class="text-button" data-action="moderation">${T('查看审核状态','View review status')} ›</button></div>`;
  return `${note(T('资料被判定含有违规内容，社区发布、回复与点赞已暂停。请修改昵称、头像或简介并重新提交审核，通过后自动恢复。','Your profile was found to contain violating content, so posting, replies and likes in the community are paused. Edit your nickname, avatar or bio and resubmit; access resumes after approval.'),'error')}<div class="row"><button type="button" class="button small" data-action="edit-profile">${T('修改资料','Edit profile')}</button><button type="button" class="text-button" data-action="moderation">${T('审核详情','Review details')} ›</button></div>`;
}
function initial(){
  const records=[
    {id:'a',owner:'lin',species:'sparrow',time:'2026-10-21T07:45',uploaded:'2026-10-21T08:10',location:{place:'lake',x:35,y:43,source:'selected'},weather:pair('晴，微风','Sunny, light breeze'),notes:pair('在湖边的灌木上停留。','Perched on a shrub by the lake.'),media:{kind:'photo',color:'#856b4b'},candidates:['sparrow','house']},
    {id:'b',owner:'mei',species:'tit',time:'2026-10-20T08:20',uploaded:'2026-10-20T09:10',location:{place:'wood',x:73,y:24,source:'selected'},weather:'',notes:pair('听到叫声后，在枝头看到了它。','Heard a call, then found it on a branch.'),media:{kind:'photo',color:'#627452'},candidates:['tit']},
    {id:'c',owner:'me',species:'kingfisher',time:'2026-10-18T09:30',uploaded:'2026-10-18T10:05',location:{place:'lake',x:59,y:65,source:'selected'},weather:'',notes:pair('留作自己的观察笔记。','Kept in my private field notes.'),media:{kind:'photo',color:'#55828a'},candidates:[],privateMarker:true},
    {id:'d',owner:'me',species:'unresolved',time:'2026-10-19T06:50',uploaded:'2026-10-19T07:05',location:null,weather:'',notes:pair('录下了线索，之后再核对。','Keep the clue and review it later.'),media:{kind:'sound',duration:3},candidates:['cuckoo','tit']}
  ];
  const publicPart=r=>({sourceId:r.id,owner:r.owner,species:r.species,time:r.time,location:clone(r.location),media:clone(r.media),notes:clone(r.notes),weather:clone(r.weather),anonymous:false,available:true});
  const seedFirst=seedDay(1),seedSecond=seedDay(2),seedQuizFirst=questionForDate(seedFirst),seedQuizSecond=questionForDate(seedSecond);
  return {view:{name:'home'},history:[],tab:'home',records,pins:[{id:'pin-a',...publicPart(records[0])},{id:'pin-b',...publicPart(records[1])}],
    posts:[{id:'post-a',owner:'mei',title:pair('辨认一只鸟时，你会先看哪里？','What do you notice first when identifying a bird?'),body:pair('我正在练习先观察体形，再看颜色。大家觉得哪些特征最有帮助？','I am learning to notice shape before colour. Which features help you most?'),attachment:publicPart(records[0]),available:true,replies:[{owner:'lin',body:pair('可以先留意大小、嘴形和姿态。','Start with size, beak shape and posture.')}],likes:12}],
    collect:new Set(['c']),bookmarks:new Set(),likes:new Set(),friends:{lin:'friends',mei:'incoming',yue:'none'},
    map:{x:0,y:0,z:1,filter:'all',date:'all',species:'all',query:'',sheet:null,place:'lake'},collection:'mine',
    notes:[
      {id:'note-a',text:pair('湖畔公园的柳树上，两只白头鹎在互相追逐。','Two light-vented bulbuls chased each other in a willow at Lakeside park.'),created:nowStamp(new Date(Date.now()-2*3600*1000)),place:'lake'},
      {id:'note-b',text:pair('明早想再去听一次杜鹃的叫声。','Try listening for the cuckoo again tomorrow morning.'),created:nowStamp(seedFirst),place:null}
    ],
    quiz:{answers:{
      [dayKey(seedFirst)]:{id:seedQuizFirst.id,choice:seedQuizFirst.answer,correct:true,day:dayKey(seedFirst)},
      [dayKey(seedSecond)]:{id:seedQuizSecond.id,choice:(seedQuizSecond.answer+1)%seedQuizSecond.options.length,correct:false,day:dayKey(seedSecond)}
    }},
    profile:{name:'Baguette',avatar:null,bio:'喜欢在城市公园与湿地间慢慢走，用照片和声音记下每一次相遇。',badges:['first-note','sound-ear']},account:{uid:'4827315',moderation:'approved',suspended:false,reason:'',submitted:null,createdAt:'2026-10-01'},reports:[],preferences:{anonymous:false},forms:{},dirty:new Set(),scenario:'normal',dialog:null,analysisToken:0,saveBusy:false,
    input:null,sound:{recording:false,duration:0,ready:false},selected:'unresolved'};
}
function reset(){clearTimeout(analysisTimer);clearInterval(audioTimer);clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';S=initial();sequence=0;render();}
function bird(color='#856b4b'){
  return `<svg viewBox="0 0 220 150" role="img" aria-label="${T('鸟类示意插画','Illustrative bird artwork')}"><path d="M12 126q90-15 196 0" fill="none" stroke="#a29a75" stroke-width="5"/><path d="m95 110-7 15m25-14-1 13" stroke="#806c4c" stroke-width="3"/><path d="m80 79-44 23 40 5" fill="#5a5546"/><ellipse cx="113" cy="87" rx="47" ry="29" fill="${color}"/><path d="M74 83q38-14 64 17-30 13-64-17" fill="#d0c6a5"/><circle cx="147" cy="60" r="25" fill="${color}"/><path d="m167 59 21 6-23 6" fill="#bd9956"/><path d="M131 44q20-10 31 6l-1 7q-18-13-29-3" fill="#ead9b3"/><circle cx="155" cy="59" r="3.7" fill="#20382f"/><circle cx="156" cy="58" r="1" fill="white"/></svg>`;
}
function art(media,kind=''){
  if(!media)return `<div class="art ${kind}"><span class="tiny">${T('未公开素材','No media shared')}</span></div>`;
  const thumb=kind.includes('thumb');
  if(media?.kind==='sound')return `<div class="art sound-art ${kind}">${icon('sound')}<span class="caption">${thumb?T('声音','Audio'):T('合成示例声音','Synthetic sample sound')}</span></div>`;
  return `<div class="art ${kind}">${media?.url?`<img src="${esc(media.url)}" alt="${T('你选择的照片','Your selected photo')}">`:bird(media?.color)}<span class="caption">${media?.url?(thumb?T('照片','Photo'):T('已选照片','Selected photo')):(thumb?T('示例','Sample'):T('示例插画','Sample illustration'))}</span></div>`;
}
function status(code){return `<span class="pill ${code==='unresolved'?'pending':''}">${code==='unresolved'?sp(code):T('用户选择','User selected')}</span>`;}
function push(name,params={}){S.history.push(clone(S.view));S.view={name,...params};S.dialog=null;render();$('#app').scrollTop=0;}
function replace(name,params={}){S.view={name,...params};S.dialog=null;render();$('#app').scrollTop=0;}
function goTab(tab){S.tab=tab;S.view={name:tab};S.history=[];S.dialog=null;render();$('#app').scrollTop=0;}
function requestLeave(target){
  if(S.dirty.has(S.view.name)){S.dialog={kind:'leave',target};render();return;}
  finishLeave(target);
}
function finishLeave(target){
  if(target?.tab)return goTab(target.tab);
  if(target?.name){const previous=clone(S.view);S.view={name:target.name};S.dialog=null;S.history.push(previous);render();$('#app').scrollTop=0;return;}
  S.view=S.history.pop()||{name:S.tab};S.dialog=null;render();
}
function openShortcutPage(name){
  if(S.dialog)S.dialog=null;
  if(S.view.name===name){render();return;}
  if(name==='quickNote'){if(!S.forms.note?.draftKept)S.forms.note={text:'',place:''};else delete S.forms.note.draftKept;}
  if(S.dirty.has(S.view.name)){S.dialog={kind:'leave',target:{name}};render();return;}
  push(name);
}
function renderSideRail(){
  $('#side-rail').innerHTML=`<button type="button" class="rail-button" data-action="quick-note" aria-label="${T('我的随手记','My quick notes')}" title="${T('我的随手记','My quick notes')}">${icon('note')}<span>${T('随手记','Note')}</span></button>`;
}
function toast(text){clearTimeout(toastTimer);const node=$('#toast');node.textContent=text;node.classList.add('show');toastTimer=setTimeout(()=>node.classList.remove('show'),2800);}
function source(id){return S.records.find(r=>r.id===id&&r.owner==='me');}
function pin(id){return S.pins.find(p=>p.id===id&&p.available);}
function post(id){return S.posts.find(p=>p.id===id&&p.available);}
function currentRecord(){return S.view.kind==='pin'?pin(S.view.id):source(S.view.id);}
function recordRow(r,kind='pin',id=r.id){return `<button type="button" class="record" data-action="record" data-kind="${kind}" data-id="${id}">${art(r.media,'thumb')}<div class="info"><strong>${esc(sp(r.species))}</strong><p>${esc(place(r.location))} · ${when(r.time)}</p><p>${esc(author(r))}${kind==='source'?T(' · 私人记录',' · Private record'):''}</p></div>${icon('arrow')}</button>`;}
function availableBookmarks(){return [...S.bookmarks].map(k=>{const [type,id]=k.split(':');return {type,id,value:type==='pin'?pin(id):post(id)};});}

function mainMap(picker=false){
  const publicPins=S.pins.filter(p=>p.available&& (S.map.date!=='week'||p.time>='2026-10-16') && (S.map.species==='all'||p.species===S.map.species));
  const mine=S.records.filter(r=>r.owner==='me'&&r.privateMarker&&r.location);
  const locs=S.map.filter==='mine'?[]:publicPins;
  const groups={lake:locs.filter(p=>p.location.place==='lake'),wood:locs.filter(p=>p.location.place==='wood')};
  const marker=(id,x,y,label,kind='group',title='')=>`<button type="button" class="map-pin ${kind}" style="left:${x}%;top:${y}%" data-action="map-marker" data-id="${id}" aria-label="${esc(title||label)}">${label}</button>`;
  let markers='';
  if(!picker){
    if(S.map.z<.9&&locs.length)markers+=marker('all',50,38,locs.length,'group',T('展开聚合观察','Expand grouped observations'));
    else for(const [id,rs]of Object.entries(groups))if(rs.length){const pos=id==='lake'?[35,43]:[73,24];markers+=marker(id,...pos,rs.length,'group',L(places[id])+T('观察记录',' observations'));}
    if(S.map.filter!=='public')for(const r of mine)markers+=marker('private-'+r.id,r.location.x,r.location.y,icon('pin'),'mine',T('我的私人标记','My private marker'));
  }
  const chosen=picker?S.forms[S.view.returnTo||'save']:null;
  const selectedPlace=S.map.place;
  return `<div class="map-wrap ${picker?'picker':''}" data-map="true"><div class="map-world" style="--map-zoom:${S.map.z};transform:translate(${S.map.x}px,${S.map.y}px) scale(${S.map.z})"><svg viewBox="0 0 400 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${T('虚构公园示意地图','Illustrative fictional park map')}"><rect width="400" height="640" fill="#e5ecd8"/><path d="M30-20q130 10 105 160t90 180 170 170V-20Z" fill="#d4e2c8"/><path d="M-30 390q100-95 190-25t270 35v105q-130 5-280-50T-30 480Z" fill="#bed9d8"/><path d="M-20 80q120 130 220 100t240 65M10 600q70-160 170-155t250 82M-20 305q105-45 180-17t260 10" fill="none" stroke="#fffdf5" stroke-width="15"/><path d="M70-20q20 160 90 250t160 430" fill="none" stroke="#fffdf5" stroke-width="11"/><g fill="#bbd1ac" opacity=".65"><circle cx="45" cy="171" r="32"/><circle cx="310" cy="100" r="37"/><circle cx="335" cy="291" r="26"/><circle cx="65" cy="520" r="34"/><circle cx="280" cy="545" r="43"/></g><g font-family="Arial,Microsoft YaHei,sans-serif" font-size="11" fill="#7c8c68"><text x="230" y="94">${esc(L(places.wood))}</text><text x="28" y="230">${esc(L(places.lake))}</text><text x="193" y="413" fill="#6d9190">${T('湖面','THE LAKE')}</text></g><circle cx="203" cy="465" r="22" fill="#7198b4" opacity=".16"/><circle cx="203" cy="465" r="7" fill="#7295ae" stroke="white" stroke-width="3"/></svg>${markers}</div><div class="map-top"><form id="map-search" class="map-search">${icon('search')}<input name="placeQuery" value="${esc(S.map.query)}" placeholder="${picker?T('湖畔公园 / 林间小径','Lakeside park / Woodland path'):T('搜地点，找一处新发现','Search a place to explore')}" aria-label="${T('搜索示例地点','Search example places')}"><button class="text-button" type="submit">${T('查找','Find')}</button></form>${!picker?`<div class="chips"><select id="map-filter" aria-label="${T('记录范围','Record visibility')}">${[['all',T('公开与我的','Public + mine')],['public',T('公开鸟讯','Public records')],['mine',T('我的标记','My markers')]].map(([v,t])=>`<option value="${v}" ${S.map.filter===v?'selected':''}>${t}</option>`).join('')}</select><select id="map-date" aria-label="${T('观察日期','Observation date')}"><option value="all">${T('所有日期','All dates')}</option><option value="week" ${S.map.date==='week'?'selected':''}>${T('近七天','Last seven days')}</option></select><select id="map-species" aria-label="${T('鸟种筛选','Species filter')}">${[['all',T('所有鸟种','All species')],...Object.keys(species).map(k=>[k,sp(k)])].map(([v,t])=>`<option value="${v}" ${S.map.species===v?'selected':''}>${t}</option>`).join('')}</select></div>`:''}</div><div class="map-controls">${[['zoom-in','plus',T('放大','Zoom in')],['zoom-out','minus',T('缩小','Zoom out')],['locate','locate',T('回到示例位置','Go to example location')]].map(([a,i,l])=>`<button type="button" data-action="${a}" aria-label="${l}">${icon(i)}</button>`).join('')}</div>${picker?`<div class="crosshair">${icon('pin')}</div><div class="picker-info"><strong>${esc(L(places[selectedPlace]))}</strong><p class="tiny">${T('拖动地图，让标记指向观察位置，再确认。这里使用示意坐标。','Move the map beneath the marker, then confirm. Coordinates are illustrative.')}</p><div class="row">${btn(T('使用示例当前位置','Use example current point'),'pick-current','secondary small')}${btn(T('确认这个位置','Confirm this point'),'pick-confirm','small')}</div></div>`:`<div class="map-legend">● ${T('公开观察','Public')}　◇ ${T('我的私人标记','My private marker')}</div><button type="button" class="map-summary" data-action="map-marker" data-id="${selectedPlace}"><div class="row between"><strong>${esc(L(places[selectedPlace]))}</strong><span class="pill">${groups[selectedPlace]?.length||0} ${T('条记录','records')}</span></div><p>${T('不同日期，不同观察者。点开看看他们留下的线索。','Different dates and observers. Open the evidence they left behind.')}</p></button>`}<div class="map-credit">${T('示意地图 · 虚构地点 · 演示数据','Illustrative map · fictional places · demo data')}</div>${!picker&&S.map.sheet?mapSheet(groups):''}</div>`;
}
function mapSheet(groups){
  const key=S.map.sheet;
  if(key.startsWith('private-'))return '';
  const rs=key==='all'?Object.values(groups).flat():groups[key]||[];
  return `<section class="map-sheet" aria-label="${T('地点观察列表','Place observations')}"><div class="handle"></div><div class="row between"><h2>${key==='all'?T('聚合范围内的观察','Grouped observations'):esc(L(places[key]))}</h2><button type="button" class="icon-button" data-action="sheet-close" aria-label="${T('关闭列表','Close list')}">${icon('close')}</button></div><p class="sub">${rs.length} ${T('条公开观察，按观察日期排列；不是鸟的个体数量。','public observation records, ordered by observation date; not a count of birds.')}</p>${key==='all'?btn(T('放大查看各地点','Zoom into places'),'expand-cluster','secondary small'):''}${rs.slice().sort((a,b)=>b.time.localeCompare(a.time)).map(r=>recordRow(r)).join('')||`<div class="empty">${T('此条件下暂无公开记录','No public records for these filters')}</div>`}</section>`;
}

function collectionPage(){
  const tabs=[['mine',T('我的','Mine')],['friends',T('好友','Friends')],['public',T('公开','Public')],['region',T('区域','Regional')],['saved',T('已保存','Saved')]];
  let body='';
  if(S.collection==='mine'){
    const rs=S.records.filter(r=>r.owner==='me'&&S.collect.has(r.id));
    const codes=[...new Set(rs.map(r=>r.species))];
    body=`<div class="grid">${codes.map(code=>{const group=rs.filter(r=>r.species===code);return `<button class="tile" type="button" data-action="species-collection" data-id="${esc(code)}">${art(group[0].media)}<div class="text"><strong>${esc(sp(code))}</strong><p>${group.length} ${T('次观察 · 仅自己可见','observations · private')}</p>${status(code)}</div></button>`;}).join('')}</div>${rs.length?'':empty(T('还没有加入收藏的观察。保存时可以勾选，也可稍后加入。','No collected observations yet. Add one while saving or afterwards.'))}`;
  }else if(S.collection==='saved')body=bookmarkList();
  else if(S.collection==='region'){
    const f=S.forms.regional||{place:'lake',date:'all'};S.forms.regional=f;
    const rs=S.pins.filter(p=>p.available&&p.location.place===f.place&&(f.date!=='week'||p.time>='2026-10-16'));
    body=`<form data-form="regional">${select(T('选择区域','Choose an area'),'place',Object.keys(places).map(k=>[k,L(places[k])]),f.place)}${select(T('观察日期范围','Observation dates'),'date',[['all',T('所有演示日期','All demo dates')],['week',T('近七天','Last seven days')]],f.date)}</form>${note(T('区域采用示例命名范围。真实边界与数据覆盖仍需调研；此处仅包含公开观察。','Areas use named demonstration boundaries. Real boundaries and coverage need investigation; only public records appear here.'))}<div class="pills"><span class="pill">${rs.length} ${T('条观察','records')}</span><span class="pill">${new Set(rs.filter(r=>r.species!=='unresolved').map(r=>r.species)).size} ${T('个已标注鸟种','labelled species')}</span></div>${rs.map(r=>recordRow(r)).join('')||empty(T('此区域与日期范围暂无记录','No records in this area and date range'))}`;
  }else{
    const ownerIds=S.collection==='friends'?Object.keys(S.friends).filter(k=>S.friends[k]==='friends'):['lin'];
    body=ownerIds.map(uid=>`<button class="record" type="button" data-action="shared-collection" data-id="${uid}"><div class="avatar">${esc(L(users[uid]).slice(0,1))}</div><div class="info"><strong>${esc(L(users[uid]))}${T('的观察收藏','’s observations')}</strong><p>${uid==='mei'?T('好友可见收藏','Friends-only collection'):T('公开收藏','Public collection')}</p></div>${icon('arrow')}</button>`).join('')||empty(T('暂无好友收藏，先去认识一位鸟友吧。','No friend collections yet. Connect with an observer first.'));
  }
  return `<div class="pad"><div class="eyebrow">${T('一点一点，留下羽迹','A growing field notebook')}</div><h1 class="page-title" style="margin-top:10px">${T('我的鸟类收藏','Collection')}</h1><p class="sub">${T('自己的观察，和想要再看一次的发现。','Your encounters, and discoveries worth revisiting.')}</p><div class="tabs">${tabs.map(([id,label])=>`<button type="button" data-action="collection-tab" data-id="${id}" class="${S.collection===id?'on':''}">${label}</button>`).join('')}</div>${body}${S.collection==='mine'?note(T('收藏可以保持私密。加入收藏不要求发布地图或论坛。','A collection can remain private. Collecting never requires map or forum publication.')):''}</div>`;
}
function empty(t){return `<div class="empty">${t}</div>`;}
function errorMessage(code){
  const messages={
    save_failed:pair('保存暂未完成。素材和填写内容已保留，可切换正常情景后重试。','Save did not complete. Evidence and entered details remain; retry under the normal scenario.'),
    missing_location_time:pair('请先确认观察地点与实际观察时间；私人原件仍可保留未知。','Confirm a location and observation time first; the private original can remain incomplete.'),
    publication_failed:pair('发布暂未完成，已保留表单。请稍后重试。','Publication failed. Your form is retained for retry.'),
    empty_post:pair('请写一点帖子内容，草稿仍然保留。','Write some post content; your draft remains available.'),
    post_failed:pair('发帖暂未完成。草稿和所选附件仍在，可重试。','Post failed. The draft and selected attachment are retained for retry.'),
    empty_reply:pair('请输入回复内容','Enter a reply'),reply_failed:pair('回复发送失败，草稿已保留，可重试。','Reply failed. The draft is retained for retry.'),empty_name:pair('显示名称不能为空','Display name cannot be empty'),long_name:pair('昵称最多 20 个字','Nicknames can be at most 20 characters'),long_bio:pair('个人简介最多 80 个字','Bios can be at most 80 characters'),missing_reason:pair('请选择举报原因','Choose a report reason'),community_paused:pair('社区发布、回复与点赞已暂停，请先修改资料并通过审核。','Community posting, replies and likes are paused. Edit your profile and pass review first.'),empty_note:pair('先写一点内容，再保存随手记。','Write something before saving the note.'),missing_choice:pair('请先选择一个答案','Choose an answer first')
  };
  return messages[code]?L(messages[code]):code;
}
function bookmarkList(){
  const entries=availableBookmarks();
  return `<p class="sub">${T('这里是他人内容的书签，不计入本人观察的鸟种。','These bookmarks of others do not count towards my observed species.')}</p>${entries.map(({type,id,value})=>value?(type==='pin'?recordRow(value,'pin',id):`<button class="record" type="button" data-action="post" data-id="${id}"><div class="avatar">${icon('chat')}</div><div class="info"><strong>${esc(L(value.title)||T('讨论帖子','Discussion post'))}</strong><p>${esc(author(value))}</p></div>${icon('arrow')}</button>`):`<div class="record"><div class="info"><strong>${T('原内容已不可用','Original content unavailable')}</strong><p>${T('内容可能已撤回或调整可见范围。','It may have been withdrawn or restricted.')}</p></div><button class="text-button" type="button" data-action="bookmark-remove" data-id="${type}:${id}">${T('移除','Remove')}</button></div>`).join('')||empty(T('还没有保存的内容。点开观察或帖子即可加入书签。','No bookmarks yet. Save an observation or post to revisit it.'))}`;
}
function identifyPage(){
  return `<div class="pad"><div class="row between"><div class="eyebrow">${T('留意一声鸟鸣，一次停留','Notice a call, a fleeting encounter')}</div><button class="text-button" type="button" data-action="history">${T('识别与观察历史','Observation history')}</button></div><h1 class="page-title" style="margin-top:14px">${T('刚刚发现了什么？','What did you find?')}</h1><p class="sub">${T('拍下外观，或留下声音。暂时不知道鸟名，也可以先记录。','Keep a photograph or a sound. You can record it even when the species is uncertain.')}</p><div class="modes">${[['camera',T('相机','Camera'),T('拍摄一张示例照片','Capture a sample photo'),'camera'],['image',T('照片相册','Photo library'),T('选择本地照片或示例','Choose a local photo or sample'),'gallery'],['mic',T('鸟鸣录音','Bird sound'),T('录音与回听流程','Record and review a sound'),'sound'],['video',T('短视频','Short video'),T('候选功能，查看设计说明','Candidate feature; view the design'),'candidate-video']].map(([i,t,d,a])=>`<button class="mode ${a.startsWith('candidate')?'candidate-mode':''}" type="button" data-action="${a}">${icon(i)}<strong>${t}</strong><small>${d}</small></button>`).join('')}</div>${note(T('交互演示：图像与声音结果均为示例，没有连接识别模型。','Interaction demo: photo and audio results are examples; no recognition model is connected.'),'warm')}<button type="button" class="menu" data-action="candidate-live">${icon('scan')}${T('连续相机辅助识别','Continuous camera assistance')}<span class="end">${T('候选','Candidate')} ›</span></button><div class="section-title">${T('最近的私人记录','Recent private records')}</div>${S.records.filter(r=>r.owner==='me').slice(-2).reverse().map(r=>recordRow(r,'source')).join('')}</div>`;
}
function postCard(p){return `<article class="post"><div class="row"><button class="avatar" type="button" data-action="observer" data-id="${p.owner}" aria-label="${T('打开作者主页','Open author profile')}">${avatarInner(p.owner)}</button><div><strong style="font-size:12px">${esc(author(p))}</strong><div class="tiny">${T('观鸟讨论 · 示例内容','Birding discussion · sample content')}</div></div></div><button class="post-open" type="button" data-action="post" data-id="${p.id}"><h3>${esc(L(p.title)||T('一次观察','An observation'))}</h3><p>${esc(L(p.body))}</p>${p.attachment?art(p.attachment.media):''}</button><div class="post-actions"><button type="button" class="${S.likes.has(p.id)?'on':''}" data-action="like" data-id="${p.id}">${icon('heart')}${p.likes+(S.likes.has(p.id)?1:0)}</button><button type="button" data-action="post" data-id="${p.id}">${icon('chat')}${p.replies.length} ${T('回复','replies')}</button><button type="button" class="${S.bookmarks.has('post:'+p.id)?'on':''}" data-action="bookmark-post" data-id="${p.id}">${icon('collection')}${S.bookmarks.has('post:'+p.id)?T('已保存','Saved'):T('保存','Save')}</button></div></article>`;}
function communityPage(){return `<div class="pad"><div class="eyebrow">${T('发现，也可以一起分享','Discoveries are worth sharing')}</div><h1 class="page-title" style="margin-top:10px">${T('鸟友讨论','Discussion')}</h1><p class="sub">${T('一条鸟讯，一个问题，一段观察故事。','A sighting, a question, a story from the field.')}</p>${moderationBanner()}${communityPaused()?'':btn(T('＋ 写一篇帖子','＋ Write a post'),'new-post','secondary wide')}${S.posts.filter(p=>p.available).slice().reverse().map(postCard).join('')}</div>`;}
function profilePage(){
  const mine=S.records.filter(r=>r.owner==='me');
  const lv=currentLevel(),badges=myBadges(),m=S.account.moderation;
  const statePill=S.account.suspended?`<span class="pill suspended">${T('社区功能暂停','Community paused')}</span>`:m==='pending'?`<span class="pill pending">${T('资料审核中','Profile in review')}</span>`:m==='violation'?`<span class="pill suspended">${T('社区功能暂停','Community paused')}</span>`:`<span class="pill">${T('资料已通过审核','Profile approved')}</span>`;
  return `<div class="pad"><div class="row"><div class="avatar large">${S.profile.avatar?`<img src="${esc(S.profile.avatar)}" alt="${T('我的头像','My avatar')}">`:esc(myName().slice(0,1))}</div><div class="profile-id"><h1 style="font-size:21px;margin:0 0 7px">${esc(myName())}</h1><div class="pills">${statePill}<span class="pill">Lv.${lv.level} ${esc(L(lv.name))}</span></div><p class="tiny uid">${T('鸟友号','Bird ID')} <b>${esc(S.account.uid)}</b> · ${T('系统生成，不可修改','System generated, not editable')}</p><button class="text-button" style="display:block;margin-top:4px" type="button" data-action="edit-profile">${T('编辑资料','Edit profile')}</button></div></div><p class="profile-bio">${esc(S.profile.bio||T('还没有个人简介。','No bio yet.'))}</p>${moderationBanner()}<div class="stats"><div><b>${mine.length}</b><span>${T('我的观察','My observations')}</span></div><div><b>${observedSpecies()}</b><span>${T('已标注鸟种','Selected species')}</span></div><div><b>${S.collect.size}</b><span>${T('收藏记录','Collected records')}</span></div></div><p class="tiny">${T('鸟种数按本人观察中已标注的鸟种去重，不含待鉴定记录与他人书签。','Species count deduplicates your selected species, excluding unresolved records and bookmarks of others.')}</p><div class="level-card"><div class="row between"><strong>Lv.${lv.level} · ${esc(L(lv.name))}</strong><span class="tiny">${lv.total} ${T('经验','XP')}</span></div><div class="xp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv.percent}"><i style="width:${lv.percent}%"></i></div><p class="tiny">${lv.next?`${T('距下一等级还需','Next level in')} ${lv.toNext} ${T('经验','XP')}`:T('已达到最高等级','Highest level reached')} · <button class="text-button inline" type="button" data-action="badges">${T('查看规则','View rules')}</button></p></div><div class="row between badge-head"><strong>${T('我的徽章','My badges')}</strong><button class="text-button" type="button" data-action="edit-badges">${T('编辑展示','Edit display')}</button></div><div class="badge-chips">${badges.length?badges.map(b=>`<span class="badge-chip">${icon('leaf')}${esc(L(b.name))}</span>`).join(''):`<span class="tiny">${T('尚未选择展示徽章。','No badges chosen for display yet.')}</span>`}</div>${[['note',T('我的随手记','My quick notes'),'notes'],['clock',T('观察与识别历史','Observation history'),'history'],['collection',T('我的收藏','My collection'),'my-collection'],['collection',T('保存的他人内容','Saved from others'),'saved'],['user',T('我的好友','Friends'),'friends'],['chat',T('私聊与群聊','Private and group chat'),'candidate-chat'],['quiz',T('每日观鸟问答','Daily bird quiz'),'quiz'],['leaf',T('徽章与成长','Badges and progress'),'badges'],['user',T('账号与鸟友号','Account and bird ID'),'account'],['settings',T('设置与缓存','Settings and cache'),'settings']].map(([i,t,a])=>`<button type="button" class="menu" data-action="${a}">${icon(i)}${t}<span class="end">${a.startsWith('candidate')?T('候选','Candidate'):a==='quiz'&&!todayQuizAnswer()?T('待回答','To answer'):''} ›</span></button>`).join('')}${note(T('当前为会话内演示。刷新或重置会清除本次新增的记录与互动。','This is a session-only demonstration. Refreshing or resetting clears new records and interactions.'))}</div>`;
}

function detailPage(){
  const r=currentRecord();if(!r)return unavailable();
  const own=S.view.kind!=='pin';
  return `<div class="pad">${art(r.media,'detail-art')}<div class="row between"><h1 class="page-title">${esc(sp(r.species))}</h1>${status(r.species)}</div><dl class="meta"><dt>${T('观察时间','Observed')}</dt><dd>${when(r.time)}</dd><dt>${T('观察地点','Place')}</dt><dd>${esc(place(r.location))}</dd><dt>${T('公开署名','Attribution')}</dt><dd>${!r.anonymous&&r.owner!=='me'?`<button type="button" class="text-button" data-action="observer" data-id="${r.owner}">${esc(author(r))}</button>`:esc(author(r))}</dd><dt>${T('天气','Weather')}</dt><dd>${esc(L(r.weather)||T('未知','Unknown'))}${r.weather?T('（用户填写）',' (user supplied)'):''}</dd></dl>${r.notes?note(esc(L(r.notes))):''}${own?note(T('这是你的私人原始记录。地图与论坛的公开副本分别管理。','This is your private original. Public map and forum copies are managed separately.')):''}${own&&r.assessment?assessmentDetails(r.assessment):''}<div class="actions">${r.media?.kind==='sound'?btn(T('回听合成示例','Replay synthetic sample'),'play-audio','secondary'):''}${own?`${btn(S.collect.has(r.id)?T('从收藏移除','Remove from collection'):T('加入我的收藏','Add to my collection'),'collect','secondary',`data-id="${r.id}"`)}${btn(T('发布到地图','Publish on map'),'map-publish','',`data-id="${r.id}"`)}${btn(T('用这次观察写帖子','Write a post with this record'),'new-post','quiet',`data-id="${r.id}"`)}${btn(T('编辑记录与管理发布','Edit record and publications'),'manage','quiet',`data-id="${r.id}"`)}${btn(r.privateMarker?T('移除我的私人标记','Remove my private marker'):T('标记在我的地图（仅自己）','Mark on my map privately'),'private-marker','quiet',`data-id="${r.id}"`)}`:btn(S.bookmarks.has('pin:'+r.id)?T('取消保存','Remove bookmark'):T('保存这条观察','Bookmark this observation'),'bookmark-pin','secondary',`data-id="${r.id}"`)}</div></div>`;
}
function assessmentDetails(a){return `<details class="score-guide"><summary>${T('保留的分析来源与候选（示例）','Retained analysis sources and candidates (sample)')}</summary><p>${T('当前鸟名是用户选择；以下保留当时的示例模型输出，不随更名改写。','The current label is user selected. The sample model output below is retained independently of later label changes.')}</p><p>${T('来源模型','Source model')}: ${esc(a.model)}</p>${a.items.length?a.items.map(item=>`<p>${esc(sp(item.species))} · ${T('示例模型分数','Sample model score')} ${esc(item.score)}</p>`).join(''):`<p>${T('当时没有可靠候选','There were no reliable candidates')}</p>`}<p>${a.sourceState==='source-conflict'?T('来源分歧情景；尚未确认鉴定','Source-disagreement scenario; identification remains unconfirmed'):a.sourceState==='source-error'?T('参考来源不可用情景','Reference-unavailable scenario'):T('正常示例情景','Normal sample scenario')}</p></details>`;}
function unavailable(){return `<div class="pad"><h1 class="page-title">${T('内容暂不可用','Content unavailable')}</h1>${empty(T('原内容可能已撤回或调整可见范围。私人原始资料不会在这里显示。','The original may have been withdrawn or restricted. Private source material is not exposed here.'))}${btn(T('返回','Back'),'back','secondary wide')}</div>`;}
function photoPage(camera=false){
  return `<div class="pad"><h1 class="page-title">${camera?T('相机预览','Camera preview'):T('选择照片','Choose a photo')}</h1><p class="sub">${camera?T('此处演示拍照操作，不调用真实相机。','This demonstrates capture without accessing a real camera.'):T('可以选择本地照片。文件只在本次浏览会话内使用，不会上传。','Choose a local image. It stays in this browser session and is not uploaded.')}</p>${art({kind:'photo',color:'#856b4b'},'detail-art')}<div class="actions">${camera?btn(T('拍一张示例照片','Capture sample photo'),'sample-photo'):btn(T('从设备选择照片','Choose image from device'),'choose-file')}${btn(T('使用示例插画','Use sample illustration'),'sample-photo','secondary')}${btn(camera?T('改用相册','Use photo library'):T('查看相机流程','Open camera flow'),camera?'gallery':'camera','quiet')}</div>${note(T('示例图片不会被当作真实物种识别证据。','Sample artwork is not real species-identification evidence.'))}</div>`;
}
function previewPage(){return `<div class="pad"><h1 class="page-title">${T('检查照片','Review the photo')}</h1><p class="sub">${T('确认这张照片后继续，也可以返回重选。','Check the image before continuing, or choose another one.')}</p>${art(S.input?.media,'detail-art')}<div class="actions">${btn(T('分析这张照片','Analyse this photo'),'analyse')}${btn(T('重新选择','Choose another'),'gallery','secondary')}${btn(T('跳过识别，先保存','Skip identification and save'),'skip-identification','quiet')}</div></div>`;}
function soundPage(){
  const f=S.sound;
  return `<div class="pad"><h1 class="page-title">${T('留下鸟鸣线索','Keep an audio clue')}</h1><p class="sub">${T('这里演示录音和回听，使用合成示例声音，不访问真实麦克风。','This demonstrates recording and playback with a synthetic sound; it does not access your microphone.')}</p><div class="audio-preview ${f.recording?'recording':''}"><div class="wave">${Array.from({length:29},(_,i)=>`<i style="height:${12+(i*17%39)}px;animation-delay:${i*.03}s"></i>`).join('')}</div><div class="audio-time" id="audio-time">00:${String(f.duration).padStart(2,'0')}</div><span class="tiny">${f.recording?T('正在演示录音…','Demonstrating recording…'):f.ready?T('示例声音已准备好','Synthetic sample ready'):T('准备开始','Ready to start')}</span></div><div class="actions">${f.recording?btn(T('停止','Stop'),'sound-stop'):btn(f.ready?T('重新录制','Record again'):T('开始示例录音','Start sample recording'),'sound-start')}${f.ready&&!f.recording?`${btn(T('回听示例','Play sample'),'play-audio','secondary')}${btn(T('分析声音','Analyse sound'),'analyse')}${btn(T('先保存为待鉴定','Save unresolved first'),'skip-identification','quiet')}`:''}</div>${note(T('此演示最多显示 5 秒，不代表正式产品的录音时长或识别速度。','The demo shows up to five seconds. This is not a promised product recording limit or identification speed.'),'warm')}</div>`;
}
function analysisPage(){
  if(S.view.outcome==='failed')return `<div class="pad"><h1 class="page-title">${T('这次分析没有完成','Analysis did not finish')}</h1>${note(T('服务暂不可用。你的素材和已填内容仍然保留。','The service is unavailable. Your evidence and entered details are retained.'),'error')}<div class="actions">${btn(T('重试一次','Try again'),'analyse')}${btn(T('先保存为待鉴定','Save unresolved first'),'skip-identification','secondary')}${btn(T('返回检查素材','Review the input'),'review-input','quiet')}</div></div>`;
  return `<div class="processing"><div class="spinner"></div><h2>${T('正在整理识别线索','Reviewing the evidence')}</h2><p class="sub">${T('当前为示例分析流程。你可以取消，素材会保留。','This is a simulated analysis flow. You can cancel and keep the evidence.')}</p>${btn(T('取消分析','Cancel analysis'),'cancel-analysis','quiet wide')}</div>`;
}
function candidatesPage(){
  const report=candidateReport(),ids=report.ids;
  const f=S.forms.candidates||{manual:'',selected:'unresolved'};S.forms.candidates=f;
  return `<div class="pad"><h1 class="page-title">${T('看看可能是哪一种','Compare the possibilities')}</h1>${S.view.empty?note(T('系统暂时没有可靠候选。可以补充素材，或先保存为待鉴定。','The system has no reliable candidates. Add evidence or save unresolved for now.'),'warm'):note(T('候选、分数与排序均为交互示例，没有实际分析你的素材。','Candidates, scores and ranking are demonstrations; your evidence has not been analysed.'),'warm')}${art(S.input?.media,'detail-art')}${!S.view.empty?`<div class="row between"><span class="section-title" style="margin:6px 0">${T('推荐候选 · 示例排序','Suggested candidates · sample ranking')}</span><span class="pill">${T('未校准分数','Uncalibrated scores')}</span></div><p class="tiny">${report.model}</p>${ids.map((id,i)=>`<button type="button" aria-pressed="${f.selected===id}" class="candidate ${f.selected===id?'chosen':''}" data-action="select-candidate" data-id="${id}"><div class="avatar">${i+1}</div><div class="candidate-label"><strong>${esc(sp(id))}</strong><small>${T('示例模型分数','Sample model score')} <b>${report.scores[i]}</b></small></div><span class="radio"></span></button>`).join('')}${report.state==='source-conflict'?note(T('来源建议不一致（模拟）：模型将第一项排在前面，参考检索示例将第二项排在前面。请对照证据，不合成为一个“正确率”。','Sources disagree (simulated): the model ranks the first candidate highest; sample reference retrieval ranks the second highest. Compare the evidence rather than merging scores into “accuracy”.'),'warm'):''}${report.state==='source-error'?note(T('外部参考来源暂不可用（模拟）。示例模型候选仍保留，不表示已经检索了所有来源。','An external reference source is unavailable (simulated). Sample model candidates remain; this does not mean every source was searched.'),'warm'):''}${btn(T('比较相似鸟种与参考来源','Compare species and sources'),'compare-candidates','secondary wide')}${scoreGuide()}`:''}<form data-form="candidates">${field(T('手动更正鸟名（可留空）','Manual species correction (optional)'),'manual',f.manual)}</form><div class="actions">${btn(T('继续，保存观察','Continue to save'),'save-form')}${btn(T('保持待鉴定','Keep unresolved'),'skip-identification','secondary')}${btn(T('返回补充素材','Review the input'),'review-input','quiet')}</div></div>`;
}
function candidateReport(){
  const sound=S.input?.media.kind==='sound';
  return {ids:sound?['cuckoo','tit']:['sparrow','house'],scores:sound?['0.67','0.53']:['0.78','0.61'],model:sound?T('来源：声音模型示例 · 非真实推理','Source: sample audio model · no real inference'):T('来源：图像模型示例 · 非真实推理','Source: sample photo model · no real inference'),state:S.forms.candidates?.sourceState||'normal'};
}
function scoreGuide(){return `<details class="score-guide"><summary>${T('这些分数代表什么？','What do these scores mean?')}</summary><p>${T('这里的数值是界面示例，不是你的照片或声音的实际识别分数。真实产品须区分模型分数、参考相似度与经验证的概率。','These numbers illustrate the interface; they are not scores for your photo or sound. The real product must distinguish model scores, reference similarity and validated probabilities.')}</p><p>${T('0.78 不等于 78% 识别正确概率。不同模型或检索来源的分数不直接相加或取平均；没有分数时明确显示未提供。','0.78 does not establish a 78% chance of a correct identification. Scores from different models or retrieval sources are not directly added or averaged; missing scores stay unavailable.')}</p></details>`;}
function comparisonPage(){
  if(!S.input||!S.forms.candidates)return `<div class="pad">${empty(T('请先选择素材并运行示例分析。','Choose evidence and run a sample analysis first.'))}${btn(T('返回识别入口','Return to Identify'),'identify-home','secondary wide')}</div>`;
  const r=candidateReport(),sound=S.input.media.kind==='sound';
  const features=sound?[
    [T('保留完整声音线索','Keep the full sound clue'),T('本次合成声音不是这些鸟种的参考录音。比较音节、节奏和重复前，需接入已核对的参考声音。','This synthetic sound is not a reference recording of these species. Reviewed reference audio is needed before comparing syllables, rhythm and repetition.')],
    [T('先补充可辨认的片段','Add a useful segment'),T('保留原始录音，记录听到的节奏或重复方式。没有足够线索时，不靠一个高分强选鸟种。','Keep the original recording and note the rhythm or repetition you heard. Do not force a species choice from a high score when evidence is insufficient.')]
  ]:[
    [sp('sparrow'),T('参考描述：成鸟有栗色头顶，白色脸颊上有明显黑斑。需要清楚看到头部才能用于比较。','Reference description: adults have a chestnut cap and a dark spot on the white cheek. A clear view of the head is needed for comparison.')],
    [sp('house'),T('参考描述：繁殖期雄鸟有灰色头顶、浅色脸颊和黑色喉胸斑；雌鸟与幼鸟外观不同，不能套用雄鸟特征。','Reference description: breeding males have a grey crown, pale cheek and dark bib. Females and juveniles differ, so male features cannot be applied to every bird.')]
  ];
  return `<div class="pad"><span class="pill pending">${T('示例对照 · 未确认鉴定','Sample comparison · not confirmed')}</span><h1 class="page-title" style="margin-top:14px">${T('把线索放在一起看','Compare the evidence')}</h1><p class="sub">${T('上方是你的素材；下方是参考说明，不代表这些特征已在素材中被检测到。','Your evidence appears above the reference notes. The notes do not claim these features were detected in your input.')}</p>${art(S.input.media,'detail-art')}<div class="pills">${r.ids.map(id=>`<span class="pill">${esc(sp(id))}</span>`).join('')}</div><div class="section-title">${sound?T('声音比较前需要什么','What sound comparison needs'):T('哪些地方值得比较','Features to inspect')}</div>${features.map(([title,body])=>`<section class="snapshot"><h3>${esc(title)}</h3><p>${esc(body)}</p></section>`).join('')}${!sound?`<p class="tiny">${T('参考说明据 Cornell Lab · All About Birds 人工整理。未复制参考照片。','Reference notes paraphrased from Cornell Lab · All About Birds. Reference photos are not copied.')} <a class="reference-link" href="https://www.allaboutbirds.org/guide/Eurasian_Tree_Sparrow/id" target="_blank" rel="noopener noreferrer">${T('树麻雀资料','Tree sparrow guide')}</a> · <a class="reference-link" href="https://www.allaboutbirds.org/guide/House_Sparrow/id" target="_blank" rel="noopener noreferrer">${T('家麻雀资料','House sparrow guide')}</a></p>`:''}<div class="section-title">${T('来源与可用状态','Sources and availability')}</div><dl class="source-list"><dt>${T('识别模型','Recognition model')}</dt><dd>${r.model}</dd><dt>${T('参考说明','Reference notes')}</dt><dd>${sound?T('尚无核对后的参考录音','Reviewed reference recordings are not connected'):T('两种麻雀的人工整理文字说明可用','Manually curated notes for the two sparrows are available')}</dd><dt>${T('外部数据库 / 搜索','External databases / search')}</dt><dd>${r.state==='source-error'?T('暂不可用（模拟情景）；未执行实际查询','Unavailable (simulated); no real query was made'):r.state==='source-conflict'?T('分歧演示：检索示例优先第二项；没有实际联网检索','Conflict demo: sample retrieval favours candidate two; no online search was run'):T('尚未接入，不显示伪造的检索匹配','Not connected; no fabricated retrieval matches')}</dd><dt>${T('社区参考库','Community reference library')}</dt><dd>${T('尚未接入；用户选择的标签不自动成为已复核样本','Not connected; a user-selected label is not automatically a reviewed example')}</dd><dt>${T('地点与日期','Place and date')}</dt><dd>${T('未用于本次示例排序；缺少这些信息仍可保存','Not used in this sample ranking; you can save without them')}</dd></dl>${note(T('公开分享、允许作为参考样本、允许训练模型是分别决定的用途。这里没有复用私人或未授权的用户素材。','Public sharing, reference-library reuse and model training are separate choices. No private or unauthorised user evidence is reused here.'))}${scoreGuide()}<div class="actions">${btn(T('返回候选并继续选择','Return to candidate selection'),'back')}${btn(T('仍不确定，保存待鉴定','Still unsure: save unresolved'),'skip-identification','secondary')}${btn(T('补充或更换素材','Add or replace evidence'),'review-input','quiet')}</div></div>`;
}
function startSave(editId=null){
  const original=editId?source(editId):null;
  if(original){S.forms.save={id:original.id,species:original.species,time:original.time,location:clone(original.location),weather:L(original.weather),notes:L(original.notes),collect:S.collect.has(original.id),media:clone(original.media),edit:true,candidates:clone(original.candidates)};}
  else if(!S.forms.save||S.forms.save.inputId!==S.input?.id){const f=S.forms.candidates||{};S.forms.save={id:'own-'+(++sequence),inputId:S.input?.id,species:f.manual.trim()||f.selected||'unresolved',time:'',location:null,weather:'',notes:'',collect:false,media:clone(S.input?.media||{kind:'photo'}),candidates:S.input?.media.kind==='sound'?['cuckoo','tit']:['sparrow','house'],edit:false};}
  else if(!S.forms.save.edit){const f=S.forms.candidates||{};S.forms.save.species=f.manual?.trim()||f.selected||'unresolved';}
  S.forms.save.assessment=clone(original?original.assessment||null:S.input?.assessment||null);
  if(!original)S.forms.save.candidates=(S.input?.assessment?.items||[]).map(item=>item.species);
  push('save');
}
function savePage(){
  const f=S.forms.save;
  if(!f)return `<div class="pad">${note(T('这份草稿已丢弃，可以重新选择素材。','This draft was discarded. Choose evidence to start again.'))}${btn(T('回到识别入口','Return to Identify'),'identify-home','secondary wide')}</div>`;
  return `<div class="pad"><h1 class="page-title">${f.edit?T('编辑私人记录','Edit private record'):T('先留在自己的笔记里','Keep it in your notebook')}</h1><p class="sub">${T('只填写你知道的信息。保存不会自动公开。','Enter what you know. Saving does not publish anything.')}</p><form data-form="save">${field(T('鸟名或鉴定状态','Species or identification status'),'species',sp(f.species))}${field(T('实际观察时间（可未知）','Observation time (may be unknown)'),'time',f.time,'datetime-local',T('上传时间不会替代观察时间。发布地图时再确认观察日期。','Upload time does not replace observation time. Confirm an observation date before map publication.'))}<div class="field"><label>${T('观察地点（可留空）','Observation location (optional)')}</label><div class="row">${btn(esc(place(f.location)),'choose-location','secondary small','data-return="save"')}${f.location?btn(T('移除','Remove'),'remove-location','quiet small','data-return="save"'):''}</div></div>${field(T('天气（可留空）','Weather (optional)'),'weather',f.weather,'text',T('手动填写，会标记为用户提供。','Manual entry is labelled user supplied.'))}${textarea(T('观察备注','Observation notes'),'notes',f.notes)}${check(T('同时加入我的收藏','Also add to my collection'),'collect',f.collect)}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(f.edit?T('更新私人记录','Update private record'):T('保存私人观察','Save private observation'),'save-record','wide')}${f.edit?note(T('修改私人原件不会自动更新已有地图或论坛副本。请分别预览并更新发布。','Changes to the private original do not automatically update map or forum copies. Review each publication separately.')):note(T('稍后仍可独立选择发布地图或写论坛帖子。','You can choose map or forum publication separately afterwards.'))}</form></div>`;
}
function historyPage(){return `<div class="pad"><h1 class="page-title">${T('我的观察历史','My observation history')}</h1><p class="sub">${T('私人原始记录，包括暂未鉴定的线索。','Your private originals, including unresolved clues.')}</p>${S.records.filter(r=>r.owner==='me').slice().reverse().map(r=>recordRow(r,'source')).join('')}</div>`;}
function managePage(){
  const r=source(S.view.id);if(!r)return unavailable();
  const pins=S.pins.filter(p=>p.sourceId===r.id&&p.owner==='me'&&p.available),posts=S.posts.filter(p=>p.owner==='me'&&p.attachment?.sourceId===r.id&&p.available);
  return `<div class="pad"><h1 class="page-title">${T('这次观察的去向','Where this observation is used')}</h1>${note(T('私人原件、地图贡献与论坛帖子分别保留、更新和撤回。','The private original, map contribution and forum post are kept, updated and withdrawn separately.'))}<div class="snapshot"><h3>${T('私人原始记录','Private original')} · ${esc(sp(r.species))}</h3><p>${when(r.time)} · ${esc(place(r.location))}</p>${btn(T('编辑私人原件','Edit private original'),'edit-record','secondary small',`data-id="${r.id}"`)}</div><div class="section-title">${T('地图贡献','Map contributions')}</div>${pins.map(p=>`<div class="snapshot"><h3>${esc(sp(p.species))}</h3><p>${when(p.time)} · ${esc(author(p))}</p><div class="row">${btn(T('预览与更新','Preview and update'),'edit-pin','secondary small',`data-id="${p.id}"`)}${btn(T('撤回地图贡献','Withdraw map contribution'),'withdraw-pin','danger small',`data-id="${p.id}"`)}</div></div>`).join('')||empty(T('尚未发布到地图','No map contribution'))}<div class="section-title">${T('论坛帖子','Forum posts')}</div>${posts.map(p=>`<div class="snapshot"><h3>${esc(L(p.title)||T('观察帖子','Observation post'))}</h3><div class="row">${btn(T('编辑帖子','Edit post'),'edit-post','secondary small',`data-id="${p.id}"`)}${btn(T('撤回帖子','Withdraw post'),'withdraw-post','danger small',`data-id="${p.id}"`)}</div></div>`).join('')||empty(T('尚未发布相关帖子','No linked forum post'))}${btn(T('发布新的地图贡献','Publish a map contribution'),'map-publish','quiet wide',`data-id="${r.id}"`)}</div>`;
}

function publicationDefaults(r){return {sourceId:r.id,species:r.species,time:r.time,location:clone(r.location),notes:L(r.notes),weather:L(r.weather),media:clone(r.media),includeNotes:false,includeWeather:false,includeMedia:true,anonymous:S.preferences.anonymous};}
function startPin(id,edit=false){
  const p=edit?pin(id):null,r=edit?source(p?.sourceId):source(id);if(!r)return toast(T('原始记录不可用','Original record unavailable'));
  S.forms.publish=p?{...publicationDefaults(r),...clone(p),notes:L(p.notes),weather:L(p.weather),includeNotes:!!p.notes,includeWeather:!!p.weather,includeMedia:!!p.media,editId:p.id}:publicationDefaults(r);
  push('publish');
}
function publicationPreview(f){return `<div class="snapshot"><h3>${T('将公开的内容','What will be public')}</h3><p>${esc(sp(f.species))} · ${when(f.time)}</p><p>${esc(place(f.location))}</p><p>${T('署名','Attribution')}: ${f.anonymous?T('匿名观鸟者','Anonymous observer'):esc(myName())}</p>${f.includeMedia?art(f.media):''}${f.includeNotes&&f.notes?`<p>${esc(f.notes)}</p>`:''}${f.includeWeather&&f.weather?`<p>${T('天气（用户填写）','Weather (user supplied)')}: ${esc(f.weather)}</p>`:''}</div>`;}
function publishPage(){
  const f=S.forms.publish;
  if(!f)return `<div class="pad">${note(T('发布草稿已丢弃，私人原件仍保留。','Publication draft discarded; the private original remains.'))}${btn(T('查看私人记录','View private records'),'history','secondary wide')}</div>`;
  return `<div class="pad"><h1 class="page-title">${f.editId?T('更新地图贡献','Update map contribution'):T('把这条鸟讯放到地图','Share this sighting on the map')}</h1><p class="sub">${T('确认时间、地点和公开范围。此操作不会发论坛帖子。','Confirm the time, place and public fields. This will not create a forum post.')}</p><form data-form="publish">${field(T('公开鸟名（可为待鉴定）','Public species label (may be unresolved)'),'species',sp(f.species))}${field(T('实际观察时间','Observation time'),'time',f.time,'datetime-local')}<div class="field"><label>${T('公开地点','Public location')}</label>${btn(esc(place(f.location)),'choose-location','secondary small','data-return="publish"')}</div>${textarea(T('可选备注','Optional notes'),'notes',f.notes)}${field(T('可选天气','Optional weather'),'weather',f.weather)}<div class="preview-fields">${check(T('公开素材','Include evidence'),'includeMedia',f.includeMedia)}${check(T('公开备注','Include notes'),'includeNotes',f.includeNotes)}${check(T('公开天气','Include weather'),'includeWeather',f.includeWeather)}${check(T('匿名署名','Anonymous attribution'),'anonymous',f.anonymous)}</div>${f.editId?btn(T('从私人原件更新候选字段','Load updated fields from private original'),'refresh-pin','quiet small'):''}<div id="public-preview">${publicationPreview(f)}</div>${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(f.editId?T('确认更新此地图贡献','Confirm map update'):T('确认发布到地图','Confirm map publication'),'confirm-publish','wide')}${note(T('确认后，上方预览中的地点与素材会出现在公开演示地图。匿名仅隐藏署名，不隐藏地点。','After confirmation, previewed location and evidence appear on the public demo map. Anonymous attribution hides your name, not the location.'))}</form></div>`;
}

function startPost(recordId=null,editId=null){
  if(!editId&&S.forms.compose?.draftKept){delete S.forms.compose.draftKept;S.dirty.add('compose');push('compose');toast(T('已恢复本次会话的帖子草稿','Restored this session’s post draft'));return;}
  const p=editId?post(editId):null;
  S.forms.compose=p?{editId,title:L(p.title),body:L(p.body),recordId:p.attachment?.sourceId||'',attachment:clone(p.attachment),includeMedia:!!p.attachment?.media,includeNotes:!!p.attachment?.notes,includeLocation:!!p.attachment?.location,time:p.attachment?.time||'',species:p.attachment?.species||'unresolved',preserve:true}:{title:'',body:'',recordId:recordId||'',attachment:null,includeMedia:true,includeNotes:false,includeLocation:false,preserve:false};
  if(recordId&&!p)refreshAttachment();
  push('compose');
}
function refreshAttachment(){const f=S.forms.compose,r=source(f.recordId);f.attachment=r?{sourceId:r.id,owner:r.owner,species:r.species,time:r.time,media:clone(r.media),location:clone(r.location),notes:L(r.notes),weather:''}:null;f.preserve=false;}
function composePage(){
  const f=S.forms.compose;
  if(!f)return `<div class="pad">${note(T('这份帖子草稿已丢弃。','This post draft was discarded.'))}${btn(T('重新写帖子','Start a new post'),'new-post','secondary wide')}</div>`;
  return `<div class="pad"><h1 class="page-title">${f.editId?T('编辑帖子','Edit post'):T('写下一次发现','Share a discovery')}</h1><form data-form="compose">${field(T('标题（可留空）','Title (optional)'),'title',f.title)}${textarea(T('帖子内容','Post content'),'body',f.body)}${select(T('关联自己的观察（可选）','Attach my observation (optional)'),'recordId',[['',T('不关联观察','No observation')],...S.records.filter(r=>r.owner==='me').map(r=>[r.id,sp(r.species)+' · '+(r.time?.split('T')[0]||T('日期未知','Unknown date'))])],f.recordId)}${f.attachment?`${note(T('原始记录可以仍为私密。以下只公开你选择的附件字段，不会新增地图贡献。','The original may stay private. Only selected attachment fields become public; no map contribution is created.'))}${check(T('公开附件素材','Include attachment evidence'),'includeMedia',f.includeMedia)}${check(T('公开观察备注','Include observation notes'),'includeNotes',f.includeNotes)}${check(T('公开观察地点','Include observation location'),'includeLocation',f.includeLocation)}${f.editId?btn(T('从私人原件更新附件','Load updated attachment from private original'),'refresh-attachment','quiet small'):''}<div class="snapshot"><h3>${T('附件公开预览','Public attachment preview')}</h3><p>${esc(sp(f.attachment.species))} · ${when(f.attachment.time)}</p>${f.includeMedia?art(f.attachment.media):''}${f.includeNotes&&f.attachment.notes?`<p>${esc(L(f.attachment.notes))}</p>`:''}${f.includeLocation?`<p>${esc(place(f.attachment.location))}</p>`:''}</div>`:''}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(f.editId?T('确认更新帖子','Confirm post update'):T('确认发布帖子','Confirm post publication'),'confirm-post','wide')}</form></div>`;
}
function postPage(){
  const p=post(S.view.id);if(!p)return unavailable();
  const f=S.forms.reply||{body:''};S.forms.reply=f;
  const replyForm=communityPaused()?`${note(T('资料审核未通过，社区回复已暂停。请先修改昵称、头像或简介并重新通过审核。','Community replies are paused until your profile passes review. Edit your nickname, avatar or bio and resubmit.'),'error')}${btn(T('修改资料','Edit profile'),'edit-profile','secondary wide')}`:`<form data-form="reply">${textarea(T('写一条回复','Write a reply'),'body',f.body)}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(T('发送回复','Post reply'),'reply','secondary wide')}</form>`;
  return `<div class="pad">${postCard(p)}${p.attachment?`<div class="snapshot"><h3>${T('关联观察','Attached observation')}</h3><p>${esc(sp(p.attachment.species))} · ${when(p.attachment.time)}</p>${p.attachment.location?`<p>${esc(place(p.attachment.location))}</p>`:''}${p.attachment.notes?`<p>${esc(L(p.attachment.notes))}</p>`:''}<p>${T('原观察者','Original observer')}: ${esc(author(p.attachment))}</p></div>`:''}${p.owner==='me'?`<div class="row">${btn(T('编辑帖子','Edit post'),'edit-post','secondary small',`data-id="${p.id}"`)}${btn(T('撤回帖子','Withdraw post'),'withdraw-post','danger small',`data-id="${p.id}"`)}</div>`:''}<div class="section-title">${T('回复','Replies')} · ${p.replies.length}</div>${p.replies.map(r=>`<div class="reply"><div class="tiny">${esc(communityIdentity(r.owner).name)} ${levelTag(r.owner)}</div>${esc(L(r.body))}</div>`).join('')}${replyForm}<p class="tiny">${T('讨论中的物种建议不会直接覆盖原作者的观察记录。','Species suggestions in replies do not automatically change the owner’s record.')}</p></div>`;
}
function sharedCollectionPage(){
  const uid=S.view.id;
  if(uid==='mei'&&S.friends[uid]!=='friends')return `<div class="pad"><h1 class="page-title">${esc(L(users[uid]))}${T('的收藏','’s collection')}</h1>${empty(T('这是好友可见的收藏，当前没有访问权限。其他私人内容不会显示。','This collection is friends-only and is not accessible to you. Other private content is not shown.'))}${btn(T('查看公开主页','Open public profile'),'observer','secondary wide',`data-id="${uid}"`)}</div>`;
  const rs=S.pins.filter(p=>p.available&&p.owner===uid);
  return `<div class="pad"><h1 class="page-title">${esc(L(users[uid]))}${T('的收藏','’s collection')}</h1><p class="sub">${uid==='mei'?T('好友可见','Friends only'):T('公开收藏','Public collection')} · ${T('演示观察内容','Demo observation content')}</p>${rs.map(r=>recordRow(r)).join('')||empty(T('暂无可访问记录','No accessible records'))}</div>`;
}
function speciesCollectionPage(){const code=S.view.id,rs=S.records.filter(r=>r.owner==='me'&&r.species===code&&S.collect.has(r.id));return `<div class="pad"><h1 class="page-title">${esc(sp(code))}</h1><p class="sub">${T('我的收藏 · 仅自己可见','My collection · private')} · ${rs.length} ${T('次观察','observations')}</p>${rs.map(r=>recordRow(r,'source')).join('')||empty(T('暂无收藏记录','No collected records'))}</div>`;}
function observerPage(){
  const uid=S.view.id;if(uid==='me')return profilePage();
  const state=S.friends[uid]||'none',a=demoAccounts[uid]||{uid:'0000000',level:1,bio:pair('','')},lv=levelSteps[a.level-1];
  return `<div class="pad"><div class="row"><div class="avatar large">${esc(L(users[uid]).slice(0,1))}</div><div><h1 class="page-title" style="margin:0 0 6px">${esc(L(users[uid]))}</h1><div class="pills"><span class="pill">Lv.${lv.level} ${esc(L(lv.name))}</span><span class="pill">${T('示例鸟友','Demo observer')}</span></div><p class="tiny uid">${T('鸟友号','Bird ID')} <b>${esc(a.uid)}</b></p></div></div><p class="profile-bio">${esc(L(a.bio))}</p><div class="actions">${state==='friends'?btn(T('已是好友 · 移除关系','Friends · remove connection'),'friend-remove','quiet',`data-id="${uid}"`):state==='pending'?`${btn(T('好友申请待回应','Friend request pending'),'noop','secondary','disabled')}${btn(T('取消申请','Cancel request'),'friend-cancel','quiet',`data-id="${uid}"`)}`:state==='incoming'?`${btn(T('接受好友申请','Accept friend request'),'friend-accept','',`data-id="${uid}"`)}${btn(T('婉拒申请','Decline request'),'friend-decline','quiet',`data-id="${uid}"`)}`:btn(T('申请添加好友','Request friendship'),'friend-request','',`data-id="${uid}"`)}${btn(T('查看对方分享的收藏','View shared collection'),'shared-collection','secondary',`data-id="${uid}"`)}${btn(T('举报资料','Report profile'),'report','quiet',`data-id="${uid}"`)}</div>${note(T('此处采用双向申请的候选规则，真实消息不会发送。好友关系不会自动公开私人记录。举报仅针对昵称、头像与简介。','This demonstrates a proposed mutual-request model. No real notifications are sent, and friendship does not expose private records. Reports cover the nickname, avatar and bio only.'))}</div>`;
}
function friendsPage(){return `<div class="pad"><h1 class="page-title">${T('我的好友与申请','Friends and requests')}</h1>${['lin','mei','yue'].map(uid=>`<button class="record" type="button" data-action="observer" data-id="${uid}"><div class="avatar">${esc(L(users[uid]).slice(0,1))}</div><div class="info"><strong>${esc(L(users[uid]))}</strong><p>${({friends:T('已是好友','Friends'),incoming:T('对方请求添加你','Incoming request'),pending:T('申请待回应','Request pending'),none:T('可以认识的新鸟友','Suggested observer')})[S.friends[uid]||'none']}</p></div>${icon('arrow')}</button>`).join('')}</div>`;}
function editProfilePage(){const f=S.forms.profile||{name:myName(),avatar:S.profile.avatar,bio:S.profile.bio||''};S.forms.profile=f;return `<div class="pad"><h1 class="page-title">${T('编辑个人资料','Edit my profile')}</h1><form data-form="profile"><div class="field"><label>${T('鸟友号','Bird ID')}</label><div class="uid-box">${esc(S.account.uid)}<span class="tiny">${T('系统统一生成，不可编辑','System generated, not editable')}</span></div></div><div class="field"><label>${T('头像','Avatar')}</label><div class="row"><div class="avatar large">${f.avatar?`<img src="${esc(f.avatar)}" alt="${T('头像预览','Avatar preview')}">`:esc((f.name||'B').slice(0,1))}</div><div class="stack">${btn(T('上传头像','Upload avatar'),'upload-avatar','secondary small','data-form="profile"')}${btn(T('使用示例头像','Use sample avatar'),'sample-avatar','quiet small','data-form="profile"')}</div></div><small>${T('支持 JPG、PNG 或 WebP，2 MB 以内。头像与昵称、简介一起提交审核。','JPG, PNG or WebP up to 2 MB. The avatar is reviewed together with your nickname and bio.')}</small></div><div class="field"><label for="f-name">${T('昵称','Nickname')}</label><input id="f-name" name="name" type="text" maxlength="20" value="${esc(f.name)}"><small>${T('最多 20 个字，将提交审核。','Up to 20 characters; submitted for review.')}</small></div><div class="field"><label for="f-bio">${T('个人简介','Bio')}</label><textarea id="f-bio" name="bio" maxlength="80">${esc(f.bio)}</textarea><small>${T('最多 80 个字，将提交审核。','Up to 80 characters; submitted for review.')}</small></div>${note(T('保存后会先进行机器粗筛，再人工复检。审核完成前，社区中以默认头像和“观鸟者”显示你的内容；若内容违规，社区发布、回复与点赞将暂停，直至修改并通过审核。','Saving sends the profile to automated screening and then a human re-check. Until it completes, the community shows a default avatar and “Observer”. If content violates the rules, community posting, replies and likes are paused until it is edited and approved.'),'warm')}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(T('保存并提交审核','Save and submit for review'),'save-profile','wide')}${btn(T('取消修改','Cancel changes'),'cancel-profile','quiet wide')}</form></div>`;}
function accountPage(){return `<div class="pad"><h1 class="page-title">${T('统一账号与鸟友号','Unified account and bird ID')}</h1><p class="sub">${T('本机观察与社区使用同一个账号，不再区分本机账号和社区账号。','Local observations and the community share one account; there is no separate community account.')}</p><div class="snapshot"><h3>${T('鸟友号','Bird ID')}</h3><p class="uid-line">${esc(S.account.uid)}</p><p>${T('由系统在注册时统一生成，为 7 位数字。鸟友号唯一且不可编辑，注册和编辑资料时都无需填写。','Generated by the system at registration as a seven-digit number. It is unique, cannot be edited, and is never entered during registration or profile editing.')}</p></div><div class="snapshot"><h3>${T('当前资料','Current profile')}</h3><p>${esc(myName())} · Lv.${currentLevel().level} ${esc(L(currentLevel().name))}</p><p>${esc(S.profile.bio||T('还没有个人简介。','No bio yet.'))}</p><p>${T('审核状态','Review status')}: ${reviewStatusText()}</p></div>${moderationBanner()}<div class="actions">${btn(T('编辑资料','Edit profile'),'edit-profile','secondary wide')}${btn(T('审核说明与演示','Review details and demo'),'moderation','quiet wide')}${btn(T('体验注册流程','Walk through registration'),'start-register','quiet wide')}</div>${note(T('注册演示会以新资料覆盖当前会话的演示账号，并生成新的鸟友号；已保存的观察与帖子仍留在本次会话。','The registration demo replaces the demo account in this session and generates a new bird ID; saved observations and posts remain in this session.'))}</div>`;}
function reviewStatusText(){const m=S.account.moderation;return m==='pending'?(S.account.suspended?T('修改已提交，重新审核中；社区功能仍暂停','Edit submitted and under review; community remains paused'):T('机器粗筛与人工复检中','Automated screening and human re-check in progress')):m==='violation'?T('未通过审核，社区功能暂停','Not approved; community paused'):T('已通过审核','Approved');}
function registerPage(){
  const f=S.forms.register||{name:'',avatar:null,bio:''};S.forms.register=f;
  return `<div class="pad"><h1 class="page-title">${T('注册统一账号','Create a unified account')}</h1><p class="sub">${T('一个账号同时用于本机观察与社区，不需要分别注册。','One account covers local observations and the community; no separate sign-up is needed.')}</p><form data-form="register"><div class="field"><label>${T('头像','Avatar')}</label><div class="row"><div class="avatar large">${f.avatar?`<img src="${esc(f.avatar)}" alt="${T('头像预览','Avatar preview')}">`:esc((f.name||T('观','O')).slice(0,1))}</div><div class="stack">${btn(T('上传头像','Upload avatar'),'upload-avatar','secondary small','data-form="register"')}${btn(T('使用示例头像','Use sample avatar'),'sample-avatar','quiet small','data-form="register"')}</div></div><small>${T('支持 JPG、PNG 或 WebP，2 MB 以内。','JPG, PNG or WebP up to 2 MB.')}</small></div><div class="field"><label for="f-name">${T('昵称','Nickname')}</label><input id="f-name" name="name" type="text" maxlength="20" value="${esc(f.name)}"><small>${T('最多 20 个字。注册时无需填写鸟友号，鸟友号将由系统生成。','Up to 20 characters. No bird ID is entered; the system generates it.')}</small></div><div class="field"><label for="f-bio">${T('个人简介（可选）','Bio (optional)')}</label><textarea id="f-bio" name="bio" maxlength="80">${esc(f.bio)}</textarea><small>${T('最多 80 个字。','Up to 80 characters.')}</small></div>${note(T('提交后会先进行机器粗筛，再人工复检。审核完成前，社区中以默认头像和“观鸟者”显示你的内容；若内容违规，社区发布、回复与点赞将暂停，直至修改并通过审核。','After submission, content goes through automated screening and then a human re-check. Until it completes, the community shows a default avatar and “Observer”. If content violates the rules, community posting, replies and likes are paused until it is edited and approved.'),'warm')}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(T('注册并提交审核','Register and submit for review'),'submit-register','wide')}${btn(T('取消','Cancel'),'cancel-register','quiet wide')}</form></div>`;
}
function moderationPage(){
  const m=S.account.moderation,submitted=S.account.submitted;
  const process=[[T('机器粗筛','Automated screening'),T('检查昵称、头像与简介中的明显违规内容。','Flags obvious violations in the nickname, avatar and bio.')],[T('人工复检','Human re-check'),T('对疑似内容与举报进行人工确认，减少误判。','A person confirms flagged content and reports to reduce mistakes.')]];
  return `<div class="pad"><h1 class="page-title">${T('资料审核','Profile review')}</h1><p class="sub">${T('审核对象：昵称、头像与个人简介。鸟友号由系统生成，不参与审核。','In scope: nickname, avatar and bio. The system-generated bird ID is not reviewed.')}</p><div class="snapshot"><h3>${T('当前状态','Current status')}</h3><p><span class="pill ${m==='violation'?'suspended':m==='pending'?'pending':''}">${reviewStatusText()}</span></p>${m==='violation'&&S.account.reason?`<p>${T('原因','Reason')}: ${esc(S.account.reason)}</p>`:''}  <p>${T('社区显示','Community display')}: ${esc(communityIdentity('me').name)} · ${communityIdentity('me').avatar?T('自定义头像','Custom avatar'):T('默认头像','Default avatar')}</p></div><div class="section-title">${T('审核方式','How review works')}</div>${process.map(([title,body],i)=>`<div class="snapshot"><h3>${i+1}. ${title}</h3><p>${body}</p></div>`).join('')}${submitted?`<div class="snapshot"><h3>${T('本次提交的资料','Submitted profile')}</h3><p>${T('昵称','Nickname')}: ${esc(submitted.name)}</p><p>${T('简介','Bio')}: ${esc(submitted.bio||T('（空）','(empty)'))}</p></div>`:''}${m==='approved'?note(T('当前资料已通过审核，社区显示你的昵称和头像。','Your profile is approved; the community shows your nickname and avatar.')):''}${m==='pending'?note(S.account.suspended?T('修改已提交重新审核。审核通过前，社区发布、回复与点赞仍暂停。','Your edit is under review. Posting, replies and likes remain paused until it is approved.'):T('审核完成前，社区中以默认头像和“观鸟者”显示你的内容。你仍可浏览和记录，但社区中的发布与回复会以默认身份出现。','Until review completes, the community shows a default avatar and “Observer”. Browsing and recording stay available, while community posts and replies use the default identity.'),S.account.suspended?'error':'warm'):''}${m==='violation'?note(T('社区发布、回复与点赞已暂停。修改昵称、头像或简介并重新提交，通过审核后自动恢复。','Community posting, replies and likes are paused. Edit the nickname, avatar or bio and resubmit; access resumes after approval.'),'error'):''}<div class="snapshot"><h3>${T('演示控制','Demo controls')}</h3><p>${T('真实审核由机器粗筛与人工复检完成；以下按钮只用于查看状态流转。','Real review uses automated screening plus human re-check; these buttons only demonstrate state transitions.')}</p><div class="row">${btn(T('模拟审核通过','Simulate approval'),'moderation-pass','secondary small')}${btn(T('模拟判定违规','Simulate violation'),'moderation-fail','quiet small')}</div></div><div class="actions">${btn(T('修改资料','Edit profile'),'edit-profile')}${btn(T('账号与鸟友号','Account and bird ID'),'account','secondary')}</div></div>`;
}
function badgesPage(){
  const f=S.forms.badges||{selected:[...S.profile.badges]};S.forms.badges=f;
  const lv=currentLevel();
  return `<div class="pad"><h1 class="page-title">${T('徽章与成长','Badges and progress')}</h1><p class="sub">${T('保留徽章系统，成长积分改为经验与等级。徽章记录你的观鸟足迹，等级由累计经验决定。','Badges remain, while growth points become experience and levels. Badges record your birding footprint; levels come from accumulated experience.')}</p><div class="level-card"><div class="row between"><strong>Lv.${lv.level} · ${esc(L(lv.name))}</strong><span class="tiny">${lv.total} ${T('经验','XP')}</span></div><div class="xp-bar"><i style="width:${lv.percent}%"></i></div><p class="tiny">${lv.next?`${T('距 Lv.','Next Lv.')}${lv.level+1} ${T('还需','in')} ${lv.toNext} ${T('经验','Experience')}`:T('已达到最高等级','Highest level reached')}</p></div><div class="section-title">${T('等级阶梯','Level ladder')}</div><div class="level-list">${levelSteps.map(s=>`<div class="level-row ${s.level===lv.level?'current':''}"><b>Lv.${s.level}</b><span>${esc(L(s.name))}</span><em>${s.min} ${T('经验','XP')}</em></div>`).join('')}</div><div class="snapshot"><h3>${T('经验规则（演示）','Experience rules (demo)')}</h3><p>${T('创建账号 +20；每条私人观察 +30；每个已标注鸟种 +10；每条声音线索 +15；每条地图贡献 +20；每篇帖子 +25；每条回复 +10；每条收藏 +5。经验按当前保留的内容计算；撤回公开内容或取消收藏后，对应经验不再计入。徽章不重复计经验。','Account +20; each private observation +30; each identified species +10; each sound clue +15; each map contribution +20; each post +25; each reply +10; each collected record +5. Experience reflects currently retained content; withdrawing public content or removing a collection stops counting that experience. Badges do not add extra experience.')}</p></div><div class="section-title">${T('徽章','Badges')}</div><p class="tiny">${T('可选择最多 3 枚已获得的徽章展示在个人资料。','Choose up to three earned badges to show on your profile.')}</p><div class="badge-grid">${badgeCatalog.map(b=>{const count=Math.min(b.count(),b.goal),earned=count>=b.goal,chosen=earned&&f.selected.includes(b.id);return `<button type="button" class="badge-card ${earned?'earned':'locked'} ${chosen?'chosen':''}" data-action="toggle-badge" data-id="${b.id}" ${earned?'':'disabled'}><span class="badge-mark">${icon('leaf')}</span><strong>${esc(L(b.name))}</strong><span class="tiny">${esc(L(b.hint))}</span><span class="tiny">${earned?T('已获得','Earned'):`${count}/${b.goal}`}${chosen?` · ${T('展示中','Shown')}`:''}</span></button>`;}).join('')}</div>${btn(T('保存展示徽章','Save displayed badges'),'save-badges','wide')}${btn(T('取消','Cancel'),'cancel-badges','quiet wide')}</div>`;
}
function noteCard(n,canDelete=true){
  return `<article class="note-card"><p class="note-text">${esc(noteText(n))}</p><div class="row between note-meta"><span class="tiny">${when(n.created)}${n.place?` · ${esc(place({place:n.place}))}`:''}</span>${canDelete?`<button type="button" class="text-button" data-action="delete-note" data-id="${n.id}">${T('删除','Delete')}</button>`:''}</div></article>`;
}
function quickNotePage(){
  const f=S.forms.note||{text:'',place:''};S.forms.note=f;
  const recent=[...S.notes].sort((a,b)=>b.created.localeCompare(a.created)).slice(0,2);
  return `<div class="pad"><div class="row between"><h1 class="page-title" style="margin:0">${T('我的随手记','My quick notes')}</h1><span class="pill">${T('仅自己可见','Private')}</span></div><p class="sub">${T('想到就记：一句话、一个地点，或一条还没确认的线索。保存后会回到刚才的页面。','Jot it down: a sentence, a place, or a clue you have not confirmed. Saving returns to the page you came from.')}</p><form data-form="note"><div class="field"><label for="f-text">${T('记下此刻','What did you notice?')}</label><textarea id="f-text" name="text" class="quick-text" autofocus placeholder="${T('例如：湖边的柳树上，有两只白头鹎在追逐。','For example: two light-vented bulbuls chasing each other in a willow by the lake.')}">${esc(f.text||'')}</textarea></div>${select(T('地点（可选）','Place (optional)'),'place',[['',T('不添加地点','No place')],['lake',L(places.lake)],['wood',L(places.wood)]],f.place)}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(T('保存并返回','Save and return'),'save-note','wide')}${btn(T('保存并查看全部','Save and view all'),'save-note-list','secondary wide')}${btn(T('取消','Cancel'),'cancel-note','quiet wide')}</form>${note(T('随手记只保存在本机，不计入公开地图和社区，也不产生经验。','Quick notes stay on this device, are not published to the map or community, and earn no experience.'))}${recent.length?`<div class="row between section-title"><span>${T('最近记录','Recent notes')}</span><button class="text-button" type="button" data-action="notes">${T('全部','All')} ›</button></div>${recent.map(n=>noteCard(n,false)).join('')}`:''}</div>`;
}
function notesPage(){
  const list=[...S.notes].sort((a,b)=>b.created.localeCompare(a.created));
  return `<div class="pad"><div class="row between"><h1 class="page-title" style="margin:0">${T('我的随手记','My quick notes')}</h1><span class="pill">${T('仅自己可见','Private')}</span></div><p class="sub">${list.length?`${list.length} ${T('条记录，按时间倒序。','notes, newest first.')}`:T('还没有随手记。','No quick notes yet.')}</p>${btn(T('＋ 记一条随手记','＋ New quick note'),'quick-note','secondary wide')}<div class="note-list">${list.map(n=>noteCard(n)).join('')||empty(T('在任意页面点右侧的「随手记」按钮即可快速记下。','Use the Note button on the right edge of any screen to jot something down.'))}</div>${note(T('随手记不会被公开，也不计入观察统计与经验；需要长期保存的观察请走「即刻识别 → 私人记录」。','Quick notes are never published and do not count towards observation statistics or experience. Use Identify → private record for observations you want to keep.'))}</div>`;
}
function quizPage(){
  const q=todayQuestion(),ans=todayQuizAnswer(),stats=quizStats(),f=S.forms.quiz||{choice:null};S.forms.quiz=f;
  const chosen=ans?ans.choice:f.choice,answered=!!ans;
  return `<div class="pad"><div class="row between"><h1 class="page-title" style="margin:0">${T('每日观鸟问答','Daily bird quiz')}</h1><span class="pill ${answered?'':'pending'}">${answered?T('今日已完成','Done today'):T('今日 1 题','1 question')}</span></div><p class="sub">${T('每天 1 题，答对 +10 经验；累计参与与答对次数还能解锁徽章。','One question a day. A correct answer earns 10 XP; cumulative participation and correct answers unlock badges.')}</p><div class="quiz-stats"><div><b>${stats.days}</b><span>${T('累计参与','Days joined')}</span></div><div><b>${stats.correct}</b><span>${T('累计答对','Correct')}</span></div><div><b>${stats.correct*10}</b><span>${T('问答经验','Quiz XP')}</span></div></div><div class="snapshot quiz-card"><div class="row between"><span class="pill">${T('今日题目','Question of the day')}</span><span class="tiny">${esc(dayKey())}</span></div><h3>${esc(L(q.q))}</h3><div class="quiz-options">${q.options.map((o,i)=>{const isChosen=chosen===i,isCorrect=answered&&i===q.answer,isWrong=answered&&isChosen&&i!==q.answer;return `<button type="button" class="quiz-option ${isCorrect?'correct':''} ${isWrong?'wrong':''} ${isChosen&&!answered?'chosen':''}" data-action="pick-answer" data-id="${i}" ${answered?'disabled':''} aria-pressed="${isChosen}"><span class="quiz-letter">${'ABCD'[i]}</span><span>${esc(L(o))}</span></button>`;}).join('')}</div>${answered?`<div class="quiz-result ${ans.correct?'ok':'no'}"><strong>${ans.correct?T('回答正确','Correct'):T('回答错误','Not quite')}</strong><p>${ans.correct?T('+10 经验已计入。','10 XP has been added.'):T('今天的机会已用完，明天再来。','The attempt is used; come back tomorrow.')}</p><p class="tiny">${esc(L(q.explain))}</p></div>`:`${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${btn(T('提交答案','Submit answer'),'submit-quiz','wide')}`}</div>${answered?'':note(T('每天只有 1 题，提交后当天不能重答。','There is only one question per day and no retry after submitting.'))}<div class="actions">${btn(T('查看徽章与经验','View badges and XP'),'badges','secondary wide')}${btn(T('我的随手记','My quick notes'),'notes','quiet wide')}</div></div>`;
}
function reportPage(){
  const uid=S.view.id,a=demoAccounts[uid]||{uid:'',bio:pair('','')};
  const f=S.forms.report||{field:'nickname',reason:'offensive',details:''};S.forms.report=f;
  const fields=[['nickname',T('昵称','Nickname')],['avatar',T('头像','Avatar')],['bio',T('个人简介','Bio')]];
  const reasons=[['offensive',T('不当或冒犯性内容','Offensive content')],['impersonation',T('冒充他人','Impersonation')],['spam',T('广告或骚扰','Spam or harassment')],['other',T('其他','Other')]];
  return `<div class="pad"><h1 class="page-title">${T('举报资料','Report profile')}</h1><p class="sub">${T('可举报其他鸟友的昵称、头像或个人简介。举报会先经过机器粗筛，再进入人工复检。','Report another observer’s nickname, avatar or bio. Reports go through automated screening and then a human re-check.')}</p><div class="snapshot"><h3>${T('被举报的账号','Reported account')}</h3><p>${esc(L(users[uid]))} · ${T('鸟友号','Bird ID')} ${esc(a.uid)}</p><p>${esc(L(a.bio))}</p></div><form data-form="report">${select(T('举报内容','Content reported'),'field',fields,f.field)}${select(T('举报原因','Reason'),'reason',reasons,f.reason)}${textarea(T('补充说明（可选）','Details (optional)'),'details',f.details)}${f.error?`<div class="form-error" role="alert">${esc(errorMessage(f.error))}</div>`:''}${note(T('请勿在举报中填写他人的私人信息。演示不会发送真实举报。','Do not include anyone’s private information. This demo does not send a real report.'))}${btn(T('提交举报','Submit report'),'submit-report','wide')}${btn(T('取消','Cancel'),'cancel-report','quiet wide')}</form></div>`;
}
function settingsPage(){const f=S.forms.preferences||{anonymous:S.preferences.anonymous};S.forms.preferences=f;return `<div class="pad"><h1 class="page-title">${T('设置与缓存','Settings and cache')}</h1><form data-form="preferences">${check(T('今后地图发布默认匿名署名','Default future map contributions to anonymous attribution'),'anonymous',f.anonymous)}${btn(T('保存偏好','Save preference'),'save-preferences','secondary wide')}</form>${note(T('此偏好仅影响今后的发布表单，不会改写或撤回既有公开内容。','This affects future publication forms only. Existing public content is not changed or withdrawn.'))}<button type="button" class="menu" data-action="permissions">${icon('locate')}${T('定位与输入权限说明','Location and input permission guide')}<span class="end">›</span></button><button type="button" class="menu" data-action="cache">${icon('settings')}${T('缓存管理','Cache management')}<span class="end">›</span></button></div>`;}
function cachePage(){return `<div class="pad"><h1 class="page-title">${T('管理可重新获取的缓存','Manage recoverable cache')}</h1>${note(T('本原型只演示确认流程，不删除设备文件。','This prototype only demonstrates the confirmation flow; it does not delete device files.'))}<div class="snapshot"><h3>${T('可清理内容（示例）','Disposable items (example)')}</h3><p>${T('可重新获取的缩略图与临时预览。','Recoverable thumbnails and temporary previews.')}</p><h3 style="margin-top:15px">${T('不会清理','Protected from clearing')}</h3><p>${T('仅存一份的原始照片、声音、私人观察和未同步资料。','Unique original images, sounds, private observations and unsynchronised files.')}</p></div>${btn(T('预览清理并确认','Review and confirm clearing'),'cache-confirm','secondary wide')}</div>`;}
function permissionsPage(){return `<div class="pad"><h1 class="page-title">${T('权限与可选路径','Permissions and alternatives')}</h1>${note(T('本演示不请求真实定位、相机或麦克风权限。','This demonstration does not request real location, camera or microphone permissions.'))}<div class="snapshot"><h3>${T('未开启定位','Without location permission')}</h3><p>${T('仍然可以搜索示例地点、拖动地图，并手动选择观察位置。','Search example places, move the map and select an observation point manually.')}</p></div><div class="snapshot"><h3>${T('相机或麦克风不可用','Camera or microphone unavailable')}</h3><p>${T('照片可以改用相册；声音线索可稍后补录。已输入的内容保持可用。','Use the photo library instead of the camera, or add sound later. Entered content stays available.')}</p></div>${btn(T('手动浏览地图','Browse map manually'),'home-manual','secondary wide')}</div>`;}
function deniedPage(){const forWhat=S.view.forWhat;return `<div class="pad"><h1 class="page-title">${T('这个输入暂不可用','This input is unavailable')}</h1>${note(forWhat==='camera'?T('相机权限未开启，可以改用照片相册。','Camera permission is unavailable. You can use the photo library instead.'):forWhat==='sound'?T('麦克风权限未开启，可以改用照片，或稍后补录。','Microphone permission is unavailable. Use a photo or add sound later.'):T('定位不可用，仍可手动浏览与选点。','Location is unavailable. Browse and choose a point manually.'),'warm')}<div class="actions">${forWhat==='location'?(S.view.returnTo?btn(T('继续手动选点','Choose a point manually'),'manual-picker'):btn(T('手动浏览地图','Browse map manually'),'home-manual')):btn(T('改用相册照片','Use photo library'),'gallery')}${btn(T('返回','Back'),'back','quiet')}</div></div>`;}
const candidates={
  video:[pair('短视频识别','Short video identification'),pair('拟保留视频预览、抽帧图像与音轨、分路候选和人工复核。时长、文件限制与处理方案尚未确认。本轮没有连接视频分析。','The proposed design includes video preview, selected frames and audio, separate candidates and user review. Clip limits and processing are unresolved; video analysis is not connected.')],
  live:[pair('连续相机辅助识别','Continuous camera assistance'),pair('拟展示稳定的检测提示、拍摄按钮与静态照片降级入口。检测到鸟不等于确定鸟种，手机取帧与推理尚未验证。','The proposed design includes stable detection hints, capture and a still-photo fallback. Detecting a bird does not establish a species; phone capture and inference are unverified.')],
  chat:[pair('私聊与群聊','Private and group conversations'),pair('保留会话列表、对话、成员和输入设计方向。消息存储、群权限与通知需要独立设计，本轮不发送真实消息。','Conversation lists, threads, participants and composing remain candidate designs. Message history, group permissions and notifications need separate scope; no real messages are sent.')],
  badges:[pair('徽章与成长','Badges and progress'),pair('候选方向：把认真记录与学习变成一座逐渐生长的观鸟庭院。下方是讨论用概念，尚未接入积分或游戏。','Candidate direction: grow a bird garden through thoughtful recording and learning. The concept below is for discussion; points and gameplay are not connected.')]
};
function growthConcept(){
  const steps=[
    [T('01 · 留下线索','01 · Keep a clue'),T('保存自己的观察，记录一种体形、行为或声音线索。待鉴定也能参与，私人记录同样有效。','Save your own observation and note a shape, behaviour or sound clue. Unresolved and private records can participate.')],
    [T('02 · 学会辨认','02 · Learn a feature'),T('复习嘴形、姿态或鸟鸣小题，查看解释后再试。不把模型候选当作已确认事实。','Try a short beak, posture or bird-call question, read the explanation and retry. Model candidates are not confirmed facts.')],
    [T('03 · 点亮庭院','03 · Grow the garden'),T('完成小任务可获得“羽叶”，逐步点亮植物与装饰；不把发现稀有鸟设为获奖条件。','Small tasks could earn “feather leaves” to unlock plants and decorations, without rewarding rare-bird sightings.')]
  ];
  return `<div class="section-title">${T('观鸟庭院 · 候选概念','Bird garden · proposed concept')}</div>${steps.map(([title,body])=>`<div class="snapshot"><h3>${title}</h3><p>${body}</p></div>`).join('')}${note(T('规则待讨论：同一记录不重复计奖；不按发帖、点赞或稀有鸟数量排名；不要求公开精确地点；不设置断签惩罚。','Rules to discuss: no repeat reward for the same record, no ranking by posts, likes or rare species, no requirement to share precise locations, and no penalty for missed days.'))}`;
}
function candidatePage(){const [title,body]=candidates[S.view.id]||candidates.video;return `<div class="pad"><span class="pill pending">${T('候选功能','Candidate feature')}</span><h1 class="page-title" style="margin-top:15px">${esc(L(title))}</h1><p class="sub">${esc(L(body))}</p>${S.view.id==='badges'?growthConcept():''}${btn(T('返回当前原型','Return to the prototype'),'back','secondary wide')}</div>`;}

function confirmPage(){
  const d=S.dialog;
  if(d.kind==='leave')return `<div class="pad"><h1 class="page-title">${T('保留刚才填写的内容？','Keep what you entered?')}</h1><p class="sub">${T('可以暂存这份演示草稿后离开，也可以丢弃本页修改。','Keep this session draft before leaving, or discard the changes on this page.')}</p><div class="actions">${btn(T('保留草稿并离开','Keep draft and leave'),'leave-keep')}${btn(T('丢弃修改并离开','Discard changes and leave'),'leave-discard','danger')}${btn(T('继续编辑','Continue editing'),'dialog-cancel','quiet')}</div></div>`;
  if(d.kind==='cache')return `<div class="pad"><h1 class="page-title">${T('确认清理缓存示例','Confirm example cache clearing')}</h1><p class="sub">${T('仅模拟清理可重新获取的预览缓存。原始资料和观察记录保留。','Only simulate clearing recoverable preview cache. Original evidence and observation records remain.')}</p><div class="actions">${btn(T('确认模拟清理','Confirm simulated clearing'),'cache-done')}${btn(T('取消','Cancel'),'dialog-cancel','quiet')}</div></div>`;
  if(d.kind==='note')return `<div class="pad"><h1 class="page-title">${T('删除这条随手记？','Delete this quick note?')}</h1><p class="sub">${T('删除后无法恢复。观察记录、收藏与经验不受影响。','This cannot be undone. Observations, collections and experience are unaffected.')}</p><div class="actions">${btn(T('确认删除','Delete note'),'confirm-delete-note','danger')}${btn(T('保留','Keep it'),'dialog-cancel','quiet')}</div></div>`;
  return `<div class="pad"><h1 class="page-title">${d.kind==='pin'?T('撤回这条地图贡献？','Withdraw this map contribution?'):T('撤回这篇帖子？','Withdraw this post?')}</h1><p class="sub">${d.kind==='pin'?T('此地图副本将不再公开。私人原始记录与独立论坛帖子仍保留。','This map copy becomes unavailable. The private original and independent forum posts remain.'):T('此帖子将不再公开。私人原始记录与独立地图贡献仍保留。','This post becomes unavailable. The private original and independent map contributions remain.')}</p><div class="actions">${btn(T('确认撤回','Confirm withdrawal'),'withdraw-confirm','danger')}${btn(T('保留内容','Keep this content'),'dialog-cancel','quiet')}</div></div>`;
}

const storyIndex=[
 ['MAP-01',pair('浏览附近或指定区域','Explore an area'),'home'],['MAP-02',pair('查看地点观察','Inspect place observations'),'home'],['MAP-03',pair('确认观察位置','Confirm observation location'),'history'],['MAP-04',pair('地图发布与撤回','Publish and withdraw map contributions'),'history'],['MAP-05',pair('补充观察信息','Add observation context'),'history'],
 ['ID-01',pair('拍照或选择照片','Provide a photo'),'identify'],['ID-02',pair('录音与回听','Record and review sound'),'identify'],['ID-04',pair('复核候选与待鉴定','Review candidates and unresolved'),'identify'],['REC-01',pair('私人保存与回看','Save privately and revisit'),'history'],['REC-02',pair('识别失败后继续记录','Keep evidence after analysis failure'),'identify'],
 ['COL-01',pair('整理自己的收藏','Organise my collection'),'collection'],['COL-02',pair('好友与公开收藏','Browse shared collections'),'collection'],['COL-03',pair('区域观察集合','Explore a regional collection'),'collection'],['COL-04',pair('保存他人内容','Bookmark others'),'collection'],['COM-01',pair('论坛发布与管理','Publish and manage a post'),'community'],['COM-02',pair('阅读与回复','Read and respond'),'community'],['SOC-01',pair('好友申请与回应','Connect with observers'),'friends'],['USR-01',pair('个人资料与活动','Review and edit my profile'),'profile'],['USR-02',pair('设置与缓存','Manage settings and cache'),'settings']
];
function scenarioHelp(){
  const guides={
    normal:pair('按正常示例流程体验。结果是示例，不会调用真实模型。','Follow the normal sample flow. Results are examples, without a real model call.'),
    'no-candidates':pair('下一次分析后不提供可靠候选；应能保留素材并保存待鉴定。','The next analysis has no reliable candidates; keep the evidence and save unresolved.'),
    'analysis-error':pair('下一次点击分析时显示服务失败；应能重试或保存待鉴定。','The next analysis shows a service failure; retry or save unresolved.'),
    'save-error':pair('点击保存私人观察时失败；已有记录数不增加，表单保留。','Saving a private observation fails; the record count stays unchanged and the form remains.'),
    'publish-error':pair('发布地图、帖子或回复时失败；检查草稿保留且公开计数不增加。','Map, post or reply publication fails; check that drafts remain and public counts do not increase.'),
    denied:pair('下一次使用相机、录音或定位时不可用；检查替代输入或手动浏览。','The next camera, sound or location action is unavailable; check alternative input or manual browsing.'),
    'source-conflict':pair('重新分析素材后，候选页与比较页演示模型和参考检索建议不一致。','Analyse evidence again to see model/reference disagreement on candidate and comparison screens.'),
    'source-error':pair('重新分析素材后，参考来源显示模拟不可用；仍可比较已有线索并保存。','Analyse evidence again to simulate an unavailable reference source; existing evidence can still be compared and saved.')
  };
  return T('评阅工具：切换后继续执行对应操作，已有页面不会自动跳转。','Review tool: select a preset, then perform its action; the current page does not automatically change.')+' '+L(guides[S.scenario]||guides.normal);
}
function reviewPanel(){
  const scenarioOptions=[['normal',T('正常示例流程','Normal sample flow')],['no-candidates',T('分析后无可靠候选','No reliable candidates')],['analysis-error',T('分析服务失败','Analysis service failure')],['save-error',T('私人保存失败','Private save failure')],['publish-error',T('发布或回复失败','Publication or reply failure')],['denied',T('权限不可用','Permission unavailable')],['source-conflict',T('来源建议分歧（示例）','Sources disagree (sample)')],['source-error',T('参考来源不可用（示例）','Reference unavailable (sample)')]];
  return `<div class="mobile-label" style="display:none">${T('羽迹 · 交互演示','Bird Assistant · Prototype')}</div><div class="eyebrow">${T('软件工程课程项目','Software engineering project')}</div><h1>${T('羽迹','Bird Assistant')}<br><span style="font-size:.64em">${T('把每次发现留下来','Keep every encounter')}</span></h1><p class="description">${T('一个可以点击的手机竖屏原型。先探索，再记录。收藏与公开分享，由自己决定。','A clickable portrait prototype. Explore, record and decide separately what to collect or share.')}</p><div class="tools"><button type="button" data-action="lang" data-id="zh" class="${lang==='zh'?'selected':''}">中文</button><button type="button" data-action="lang" data-id="en" class="${lang==='en'?'selected':''}">English</button><button type="button" data-action="reset">${T('重置演示','Reset demo')}</button><button type="button" class="size-switch" data-action="compact">${compact?T('标准屏幕','Standard screen'):T('紧凑屏幕','Compact screen')}</button></div><h2 class="scenario-label">${T('评阅情景','Review scenario')}</h2><select id="scenario" aria-label="${T('评阅情景','Review scenario')}">${scenarioOptions.map(([v,t])=>`<option value="${v}" ${S.scenario===v?'selected':''}>${t}</option>`).join('')}</select><p class="scenario-help">${scenarioHelp()}</p><h2>${T('本次演示中的变化','Changes in this session')}</h2><div class="checklist"><div class="stat"><b>${S.records.filter(r=>r.owner==='me').length}</b>${T('私人观察','Private observations')}</div><div class="stat"><b>${S.pins.filter(p=>p.available).length}</b>${T('公开地图贡献','Public map contributions')}</div><div class="stat"><b>${S.posts.filter(p=>p.available).length}</b>${T('公开帖子','Public posts')}</div><div class="stat"><b>${observedSpecies()}</b>${T('本人已标注鸟种','My selected species')}</div><div class="stat"><b>${S.notes.length}</b>${T('我的随手记','My quick notes')}</div><div class="stat"><b>${todayQuizAnswer()?'✓':'—'}</b>${T('今日问答','Daily quiz')}</div></div><details id="story-details"><summary>${T('19 个故事入口与评阅提示','19 story entry points and review guide')}</summary><div class="story-list">${storyIndex.map(([id,title,target])=>`<button type="button" data-action="story-entry" data-id="${target}" data-story="${id}"><strong>${id}</strong> ${esc(L(title))}</button>`).join('')}</div></details><div class="review-mode">${T('建议依次体验：私人保存 → 加入收藏 → 地图发布 → 论坛发布 → 分别撤回。对照计数，检查它们是否保持独立。','Try private save → collection → map publication → forum publication → separate withdrawals. Compare the counts to check their independence.')}</div><p class="footnote">${T('示意地图、合成示例声音、模拟识别和演示身份。数据仅在本次会话保留。没有真实账号服务或对外消息。','Illustrative map, synthetic sample sound, simulated identification and demo identity. Data lives only in this session. No real account service or outbound messages.')}<br>${T('团队提交用中文，英文副本保持同一组故事编号。','The team copy uses Chinese; the English copy keeps the same story IDs.')}<br><a class="download-link" href="bird-assistant-prototype-offline-v0.5.html" download>${T('下载离线原型','Download the offline prototype')}</a></p>`;
}
const pageTitles={home:()=>T('首页','Home'),collection:()=>T('收藏','Collection'),identify:()=>T('即刻识别','Identify'),community:()=>T('讨论','Discussion'),profile:()=>T('我的','Profile'),history:()=>T('观察历史','History'),record:()=>T('观察详情','Observation'),camera:()=>T('相机','Camera'),gallery:()=>T('选择照片','Photo library'),photo:()=>T('照片预览','Photo preview'),sound:()=>T('鸟鸣录音','Bird sound'),analysis:()=>T('分析','Analysis'),candidates:()=>T('复核候选','Review candidates'),comparison:()=>T('比较线索','Compare evidence'),save:()=>T('私人记录','Private record'),location:()=>T('确认位置','Confirm location'),publish:()=>T('地图发布','Map publication'),compose:()=>T('写帖子','Compose post'),post:()=>T('帖子详情','Post'),manage:()=>T('记录管理','Manage record'),speciesCollection:()=>T('我的收藏','My collection'),sharedCollection:()=>T('分享的收藏','Shared collection'),observer:()=>T('鸟友主页','Observer'),friends:()=>T('好友','Friends'),editProfile:()=>T('编辑资料','Edit profile'),badges:()=>T('徽章与成长','Badges and progress'),account:()=>T('账号与鸟友号','Account and bird ID'),register:()=>T('注册账号','Register'),moderation:()=>T('资料审核','Profile review'),report:()=>T('举报资料','Report profile'),quickNote:()=>T('随手记','Quick note'),notes:()=>T('我的随手记','My quick notes'),quiz:()=>T('每日问答','Daily quiz'),settings:()=>T('设置','Settings'),cache:()=>T('缓存管理','Cache'),permissions:()=>T('权限说明','Permissions'),denied:()=>T('权限不可用','Permission unavailable'),candidate:()=>T('候选功能','Candidate feature'),saved:()=>T('已保存','Saved')};
const mains=['home','collection','identify','community','profile'];
function content(){
  if(S.dialog)return confirmPage();
  const handlers={home:()=>mainMap(),collection:collectionPage,identify:identifyPage,community:communityPage,profile:profilePage,record:detailPage,camera:()=>photoPage(true),gallery:()=>photoPage(false),photo:previewPage,sound:soundPage,analysis:analysisPage,candidates:candidatesPage,comparison:comparisonPage,save:savePage,location:()=>mainMap(true),history:historyPage,manage:managePage,publish:publishPage,compose:composePage,post:postPage,speciesCollection:speciesCollectionPage,sharedCollection:sharedCollectionPage,observer:observerPage,friends:friendsPage,editProfile:editProfilePage,badges:badgesPage,account:accountPage,register:registerPage,moderation:moderationPage,report:reportPage,quickNote:quickNotePage,notes:notesPage,quiz:quizPage,settings:settingsPage,cache:cachePage,permissions:permissionsPage,denied:deniedPage,candidate:candidatePage,saved:()=>`<div class="pad"><h1 class="page-title">${T('保存的内容','Saved content')}</h1>${bookmarkList()}</div>`};
  return (handlers[S.view.name]||identifyPage)();
}
function renderApp(){
  const name=S.view.name,focused=!mains.includes(name)||!!S.dialog;
  $('.phone').classList.toggle('focused',focused);
  $('.phone').classList.toggle('compact',compact);
  $('.phone').setAttribute('aria-label',T('观鸟助手手机原型','Bird Assistant phone prototype'));
  $('#nav').setAttribute('aria-label',T('主导航','Main navigation'));
  $('#app-header').innerHTML=focused?`<button type="button" class="back" data-action="back">${icon('back')}${esc((pageTitles[name]||pageTitles.home)())}</button><span class="badge">${T('交互演示','Prototype')}</span>`:`<div class="brand">${icon('leaf')}${T('羽迹','Bird Assistant')}</div><span class="capsule">••• <span style="border-left:1px solid #dbe2d7;padding-left:10px">◉</span></span>`;
  $('#app').innerHTML=content();
  $('#nav').innerHTML=[['home',T('首页','Home'),'home'],['collection',T('收藏','Collection'),'collection'],['identify',T('识别','Identify'),'scan'],['community',T('讨论','Discussion'),'chat'],['profile',T('我的','Profile'),'user']].map(([id,t,i])=>`<button type="button" class="${id===S.tab?'active ':''}${id==='identify'?'central':''}" data-action="nav" data-id="${id}" ${id===S.tab?'aria-current="page"':''}>${id==='identify'?`<span class="orb">${icon(i)}</span>`:icon(i)}<span>${t}</span></button>`).join('');
  renderSideRail();
  bindMap();
}
function renderReview(){const open=$('#story-details')?.open;$('#review').innerHTML=reviewPanel();$('#review').setAttribute('aria-label',T('原型评阅','Prototype review'));if(open&&$('#story-details'))$('#story-details').open=true;}
function render(){document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.title=T('羽迹 · 观鸟助手交互原型','Bird Assistant · Interactive prototype');renderReview();renderApp();}

function startAnalysis(){
  if(!S.input)return;
  if(S.input.media.kind==='sound'&&!S.sound.ready){toast(T('请先停止并检查声音','Stop and review the sound first'));return;}
  clearTimeout(analysisTimer);const token=++S.analysisToken;push('analysis');
  analysisTimer=setTimeout(()=>{if(token!==S.analysisToken||S.view.name!=='analysis')return;if(S.scenario==='analysis-error')replace('analysis',{outcome:'failed'});else{S.forms.candidates=S.forms.candidates||{manual:'',selected:'unresolved'};S.forms.candidates.sourceState=['source-error','source-conflict'].includes(S.scenario)?S.scenario:'normal';const report=candidateReport();S.input.assessment={demo:true,model:S.input.media.kind==='sound'?'demo-audio-v1':'demo-photo-v1',sourceState:report.state,items:S.scenario==='no-candidates'?[]:report.ids.map((species,i)=>({species,score:report.scores[i]}))};replace('candidates',{empty:S.scenario==='no-candidates'});}},650);
}
function skipIdentification(){S.forms.candidates={...(S.forms.candidates||{}),manual:'',selected:'unresolved'};startSave();}
function saveRecord(){
  const f=S.forms.save;if(S.saveBusy)return;
  if(S.scenario==='save-error'){f.error='save_failed';renderApp();return;}
  S.saveBusy=true;
  const code=normaliseSpecies(f.species),existing=source(f.id);
  const r={id:f.id,owner:'me',species:code,time:f.time,location:clone(f.location),weather:f.weather.trim(),notes:f.notes.trim(),media:clone(f.media),uploaded:existing?.uploaded||'2026-10-22T10:00',candidates:clone(existing?.candidates||f.candidates||[]),assessment:clone(existing?.assessment||f.assessment||null),privateMarker:existing?.privateMarker||false};
  if(existing)S.records[S.records.findIndex(x=>x.id===r.id)]=r;else S.records.push(r);
  f.collect?S.collect.add(r.id):S.collect.delete(r.id);
  f.error='';S.dirty.delete('save');S.saveBusy=false;
  replace('record',{kind:'source',id:r.id});toast(T('已留在私人观察中','Saved to your private observations'));
}
function normaliseSpecies(value){
  const text=String(value||'').trim();
  if(!text)return 'unresolved';
  for(const [code,names]of Object.entries(species))if(code===text||Object.values(names).some(n=>n.toLowerCase()===text.toLowerCase()))return code;
  return text;
}
function confirmPublish(){
  const f=S.forms.publish;
  if(!f.location||!f.time){f.error='missing_location_time';renderApp();return;}
  if(S.scenario==='publish-error'){f.error='publication_failed';renderApp();return;}
  const p={id:f.editId||'pin-'+(++sequence),owner:'me',sourceId:f.sourceId,species:normaliseSpecies(f.species),time:f.time,location:clone(f.location),media:f.includeMedia?clone(f.media):null,notes:f.includeNotes?f.notes.trim():'',weather:f.includeWeather?f.weather.trim():'',anonymous:f.anonymous,available:true};
  if(f.editId){const i=S.pins.findIndex(x=>x.id===f.editId);S.pins[i]=p;}else S.pins.push(p);
  S.dirty.delete('publish');S.map.sheet=null;replace('manage',{id:f.sourceId});toast(T('地图贡献已发布，论坛未变化','Map contribution published; forum unchanged'));
}
function confirmPost(){
  const f=S.forms.compose;
  if(!f.body.trim()){f.error='empty_post';renderApp();return;}
  if(S.scenario==='publish-error'){f.error='post_failed';renderApp();return;}
  let attachment=f.attachment?clone(f.attachment):null;
  if(attachment){if(!f.includeMedia)attachment.media=null;if(!f.includeNotes)attachment.notes='';if(!f.includeLocation)attachment.location=null;}
  const previous=f.editId?post(f.editId):null;
  const p={id:f.editId||'post-'+(++sequence),owner:'me',title:f.title.trim(),body:f.body.trim(),attachment,available:true,replies:previous?.replies||[],likes:previous?.likes||0};
  if(f.editId){S.posts[S.posts.findIndex(x=>x.id===f.editId)]=p;}else S.posts.push(p);
  S.dirty.delete('compose');delete f.draftKept;replace('post',{id:p.id});toast(T('帖子已发布，地图未变化','Post published; map unchanged'));
}
function playAudio(){
  try{
    audioContext=audioContext||new (window.AudioContext||window.webkitAudioContext)();audioContext.resume();
    const now=audioContext.currentTime;
    for(let i=0;i<6;i++){const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),start=now+i*.23;
      oscillator.type='sine';oscillator.frequency.setValueAtTime(1300+(i%3)*450,start);oscillator.frequency.exponentialRampToValueAtTime(2400-(i%2)*600,start+.12);
      gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.08,start+.02);gain.gain.exponentialRampToValueAtTime(.0001,start+.16);
      oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(start);oscillator.stop(start+.18);
    }
    toast(T('播放合成示例声音，非真实鸟鸣录音','Playing a synthetic sample, not a real bird recording'));
  }catch{toast(T('当前浏览器无法播放示例，记录流程仍可继续','Sample playback is unavailable in this browser; you can continue recording.'));}
}
function beginSound(){
  clearInterval(audioTimer);S.sound={recording:true,duration:0,ready:false};S.input={id:'input-'+(++sequence),media:{kind:'sound',duration:0}};delete S.forms.save;delete S.forms.candidates;renderApp();
  audioTimer=setInterval(()=>{S.sound.duration++;const n=$('#audio-time');if(n)n.textContent='00:'+String(S.sound.duration).padStart(2,'0');if(S.sound.duration>=5)stopSound();},1000);
}
function stopSound(){clearInterval(audioTimer);S.sound.recording=false;S.sound.duration=Math.max(1,S.sound.duration);S.sound.ready=true;S.input.media.duration=S.sound.duration;renderApp();}

document.addEventListener('click',event=>{
  const b=event.target.closest('[data-action]');if(!b||b.disabled)return;
  const a=b.dataset.action,id=b.dataset.id;
  if(a==='lang'){lang=id;clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';render();return;}
  if(a==='compact'){compact=!compact;render();return;}
  if(a==='identify-home'){goTab('identify');return;}
  if(a==='reset'){reset();return;}
  if(a==='nav'){requestLeave({tab:id});return;}
  if(a==='quick-note'){openShortcutPage('quickNote');return;}
  if(a==='quiz'){openShortcutPage('quiz');return;}
  if(a==='notes'){openShortcutPage('notes');return;}
  if(a==='back'){if(S.dialog){S.dialog=null;render();return;}if(S.view.name==='analysis'){S.analysisToken++;clearTimeout(analysisTimer);}if(S.sound.recording)stopSound();requestLeave(null);return;}
  if(a==='leave-keep'||a==='leave-discard'){
    const target=S.dialog.target,name=S.view.name;
    const formKey=({editProfile:'profile',settings:'preferences',post:'reply',quickNote:'note'})[name]||name;
    if(a==='leave-discard')delete S.forms[formKey];
    else if(S.forms[formKey])S.forms[formKey].draftKept=true;
    S.dirty.delete(name);finishLeave(target);return;
  }
  if(a==='dialog-cancel'){S.dialog=null;render();return;}
  if(a==='story-entry'){const tab=id;if(mains.includes(tab))goTab(tab);else push(tab);if(b.dataset.story==='COL-03'){S.collection='region';render();}if(b.dataset.story==='COL-04'){S.collection='saved';render();}if(b.dataset.story==='COL-02'){S.collection='friends';render();}return;}
  if(a==='sheet-close'){S.map.sheet=null;renderApp();return;}
  if(a==='map-marker'){
    if(id.startsWith('private-'))push('record',{id:id.slice(8),kind:'source'});
    else {S.map.sheet=id;S.map.place=id==='all'?S.map.place:id;renderApp();}return;
  }
  if(a==='expand-cluster'){S.map.z=1.3;S.map.sheet=null;renderApp();return;}
  if(a==='zoom-in'||a==='zoom-out'){S.map.z=Math.max(.7,Math.min(2.5,S.map.z+(a==='zoom-in'?.2:-.2)));renderApp();return;}
  if(a==='locate'){
    if(S.scenario==='denied')push('denied',{forWhat:'location',returnTo:S.view.returnTo});else{S.map.x=0;S.map.y=0;S.map.place='lake';renderApp();toast(T('已回到示例当前位置','Returned to example current position'));}return;
  }
  if(a==='home-manual'){goTab('home');return;}
  if(a==='record'){push('record',{id,kind:b.dataset.kind});return;}
  if(a==='collection-tab'){S.collection=id;renderApp();return;}
  if(a==='species-collection'){push('speciesCollection',{id});return;}
  if(a==='shared-collection'){push('sharedCollection',{id});return;}
  if(a==='history'){push('history');return;}
  if(a==='my-collection'){S.collection='mine';goTab('collection');return;}
  if(a==='saved'){push('saved');return;}
  if(a==='camera'||a==='sound'){
    if(S.scenario==='denied')push('denied',{forWhat:a});else push(a);return;
  }
  if(a==='gallery'){push('gallery');return;}
  if(a==='choose-file'){$('#photo-input').click();return;}
  if(a==='sample-photo'){S.input={id:'input-'+(++sequence),media:{kind:'photo',color:'#856b4b'}};delete S.forms.candidates;delete S.forms.save;push('photo');return;}
  if(a==='sound-start'){beginSound();return;}
  if(a==='sound-stop'){stopSound();return;}
  if(a==='play-audio'){playAudio();return;}
  if(a==='analyse'){startAnalysis();return;}
  if(a==='cancel-analysis'){S.analysisToken++;clearTimeout(analysisTimer);replace(S.input?.media.kind==='sound'?'sound':'photo');return;}
  if(a==='review-input'){replace(S.input?.media.kind==='sound'?'sound':'photo');return;}
  if(a==='compare-candidates'){push('comparison');return;}
  if(a==='select-candidate'){S.forms.candidates={...(S.forms.candidates||{}),selected:id,manual:''};renderApp();return;}
  if(a==='skip-identification'){skipIdentification();return;}
  if(a==='save-form'){startSave();return;}
  if(a==='save-record'){saveRecord();return;}
  if(a==='choose-location'){
    if(S.scenario==='denied')push('denied',{forWhat:'location',returnTo:b.dataset.return});else push('location',{returnTo:b.dataset.return});return;
  }
  if(a==='manual-picker'){const target=S.view.returnTo;if(!target||!S.forms[target]){goTab('home');return;}replace('location',{returnTo:target});return;}
  if(a==='remove-location'){S.forms[b.dataset.return].location=null;S.dirty.add(b.dataset.return);renderApp();return;}
  if(a==='pick-current'||a==='pick-confirm'){
    const target=S.view.returnTo||'save';let loc;
    if(a==='pick-current')loc={place:'lake',x:51,y:72,source:'demo-current'};
    else {const world=$('.map-world');loc={place:S.map.place,x:Math.max(4,Math.min(96,50-S.map.x/(world.clientWidth*S.map.z)*100)),y:Math.max(4,Math.min(96,50-S.map.y/(world.clientHeight*S.map.z)*100)),source:'selected',custom:true};}
    S.forms[target].location=loc;S.dirty.add(target);S.view=S.history.pop()||{name:target};render();return;
  }
  if(a==='collect'){S.collect.has(id)?S.collect.delete(id):S.collect.add(id);render();toast(T('收藏状态已更新，公开内容未变化','Collection updated; public content unchanged'));return;}
  if(a==='private-marker'){const r=source(id);if(!r.location){toast(T('先编辑记录并补充地点，再创建私人标记。','Add a location in the record editor before making a private marker.'));return;}r.privateMarker=!r.privateMarker;renderApp();return;}
  if(a==='map-publish'){startPin(id);return;}
  if(a==='edit-pin'){startPin(id,true);return;}
  if(a==='refresh-pin'){
    const f=S.forms.publish,r=source(f.sourceId);Object.assign(f,{species:r.species,time:r.time,location:clone(r.location),notes:L(r.notes),weather:L(r.weather),media:clone(r.media)});S.dirty.add('publish');renderApp();return;
  }
  if(a==='confirm-publish'){confirmPublish();return;}
  if(a==='manage'){push('manage',{id});return;}
  if(a==='edit-record'){startSave(id);return;}
  if(a==='new-post'){if(communityPaused()){push('moderation');toast(T('社区发布已暂停，请先修改资料并通过审核','Community posting is paused until your profile passes review'));return;}startPost(id||null);return;}
  if(a==='edit-post'){if(communityPaused()){push('moderation');toast(T('社区编辑已暂停，请先修改资料并通过审核','Community editing is paused until your profile passes review'));return;}startPost(null,id);return;}
  if(a==='refresh-attachment'){refreshAttachment();S.dirty.add('compose');renderApp();return;}
  if(a==='confirm-post'){confirmPost();return;}
  if(a==='post'){push('post',{id});return;}
  if(a==='like'){if(communityPaused()){toast(T('社区点赞已暂停，请先修改资料并通过审核','Community likes are paused until your profile passes review'));return;}S.likes.has(id)?S.likes.delete(id):S.likes.add(id);renderApp();return;}
  if(a==='bookmark-pin'||a==='bookmark-post'){const key=(a==='bookmark-pin'?'pin:':'post:')+id;S.bookmarks.has(key)?S.bookmarks.delete(key):S.bookmarks.add(key);render();toast(S.bookmarks.has(key)?T('已保存为书签，不计入本人观察的鸟种','Bookmarked; personal species count unchanged'):T('已取消书签','Bookmark removed'));return;}
  if(a==='bookmark-remove'){S.bookmarks.delete(id);renderApp();return;}
  if(a==='reply'){
    const f=S.forms.reply,p=post(S.view.id);
    if(communityPaused()){f.error='community_paused';renderApp();return;}
    if(!f.body.trim()){f.error='empty_reply';renderApp();return;}
    if(S.scenario==='publish-error'){f.error='reply_failed';renderApp();return;}
    p.replies.push({owner:'me',body:f.body.trim()});S.forms.reply={body:''};S.dirty.delete('post');renderApp();return;
  }
  if(a==='withdraw-pin'||a==='withdraw-post'){S.dialog={kind:a==='withdraw-pin'?'pin':'post',id};render();return;}
  if(a==='withdraw-confirm'){
    const d=S.dialog,entry=d.kind==='pin'?pin(d.id):post(d.id);if(entry)entry.available=false;S.dialog=null;
    if(S.view.name==='post')replace('community');else render();toast(T('已撤回该公开副本，私人原件仍保留','Public copy withdrawn; private original retained'));return;
  }
  if(a==='observer'){push('observer',{id});return;}
  if(a==='friends'){push('friends');return;}
  if(a==='friend-request'||a==='friend-cancel'||a==='friend-remove'||a==='friend-accept'||a==='friend-decline'){
    S.friends[id]=a==='friend-request'?'pending':a==='friend-accept'?'friends':'none';render();toast(T('演示关系已更新，未发送真实通知','Demo connection updated; no real notification sent'));return;
  }
  if(a==='edit-profile'){if(!S.forms.profile?.draftKept)S.forms.profile={name:myName(),avatar:S.profile.avatar,bio:S.profile.bio||''};else {delete S.forms.profile.draftKept;S.dirty.add('editProfile');}push('editProfile');return;}
  if(a==='upload-avatar'){S.avatarForm=b.dataset.form||'profile';$('#avatar-input').click();return;}
  if(a==='sample-avatar'){const key=b.dataset.form||'profile';S.forms[key]=S.forms[key]||{};S.forms[key].avatar='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#dae7ce"/><circle cx="50" cy="50" r="30" fill="#67895a"/><path d="m25 36 11-20 8 18m12 0 10-18 10 20" fill="#67895a"/><circle cx="39" cy="47" r="11" fill="#f4eccf"/><circle cx="62" cy="47" r="11" fill="#f4eccf"/><circle cx="39" cy="47" r="4"/><circle cx="62" cy="47" r="4"/><path d="m46 60 5 9 5-9" fill="#b98b4d"/></svg>`);S.dirty.add(key==='register'?'register':'editProfile');renderApp();return;}
  if(a==='save-profile'){
    const f=S.forms.profile;
    if(!f.name.trim()){f.error='empty_name';renderApp();return;}
    if(f.name.trim().length>20){f.error='long_name';renderApp();return;}
    if((f.bio||'').trim().length>80){f.error='long_bio';renderApp();return;}
    S.profile={name:f.name.trim(),avatar:f.avatar,bio:(f.bio||'').trim(),badges:S.profile.badges};
    S.account={...S.account,moderation:'pending',reason:'',submitted:{name:S.profile.name,avatar:S.profile.avatar,bio:S.profile.bio}};
    delete S.forms.profile;S.dirty.delete('editProfile');replace('profile');toast(T('资料已提交审核；审核完成前社区使用默认身份','Profile submitted for review; the community uses a default identity until approved'));return;
  }
  if(a==='cancel-profile'){S.dirty.delete('editProfile');delete S.forms.profile;finishLeave(null);return;}
  if(a==='badges'||a==='edit-badges'){if(!S.forms.badges?.draftKept)S.forms.badges={selected:[...S.profile.badges]};else {delete S.forms.badges.draftKept;S.dirty.add('badges');}push('badges');return;}
  if(a==='toggle-badge'){
    const f=S.forms.badges||{selected:[...S.profile.badges]};S.forms.badges=f;
    const bd=badgeCatalog.find(x=>x.id===id);if(!bd||bd.count()<bd.goal)return;
    if(f.selected.includes(id))f.selected=f.selected.filter(x=>x!==id);
    else if(f.selected.length>=3){toast(T('最多展示 3 枚徽章','Show up to three badges'));return;}
    else f.selected.push(id);
    S.dirty.add('badges');renderApp();return;
  }
  if(a==='save-badges'){
    const f=S.forms.badges;if(!f){replace('profile');return;}
    const earned=new Set(earnedBadges().map(b=>b.id));
    S.profile.badges=f.selected.filter(x=>earned.has(x)).slice(0,3);
    delete S.forms.badges;S.dirty.delete('badges');replace('profile');toast(T('个人资料展示的徽章已更新','Profile badges updated'));return;
  }
  if(a==='cancel-badges'){delete S.forms.badges;S.dirty.delete('badges');replace('profile');return;}
  if(a==='account'){push('account');return;}
  if(a==='moderation'){push('moderation');return;}
  if(a==='moderation-pass'){S.account={...S.account,moderation:'approved',suspended:false,reason:'',submitted:null};render();toast(T('演示：资料审核已通过','Demo: profile approved'));return;}
  if(a==='moderation-fail'){S.account={...S.account,moderation:'violation',suspended:true,reason:T('昵称或简介包含不当内容（示例）','Nickname or bio contains inappropriate content (sample)')};render();toast(T('演示：资料被判违规，社区功能暂停','Demo: profile flagged; community paused'));return;}
  if(a==='start-register'){if(!S.forms.register?.draftKept)S.forms.register={name:'',avatar:null,bio:''};else {delete S.forms.register.draftKept;S.dirty.add('register');}push('register');return;}
  if(a==='cancel-register'){delete S.forms.register;S.dirty.delete('register');finishLeave(null);return;}
  if(a==='submit-register'){
    const f=S.forms.register;
    if(!f.name.trim()){f.error='empty_name';renderApp();return;}
    if(f.name.trim().length>20){f.error='long_name';renderApp();return;}
    if((f.bio||'').trim().length>80){f.error='long_bio';renderApp();return;}
    const uid=String(1000000+Math.floor(Math.random()*9000000));
    S.profile={name:f.name.trim(),avatar:f.avatar,bio:(f.bio||'').trim(),badges:earnedBadges().slice(0,2).map(b=>b.id)};
    S.account={uid,moderation:'pending',suspended:false,reason:'',submitted:{name:S.profile.name,avatar:S.profile.avatar,bio:S.profile.bio},createdAt:'2026-10-22'};
    delete S.forms.register;S.dirty.delete('register');replace('moderation');toast(T('注册完成，鸟友号已由系统生成；资料已提交审核','Registered; the system generated your bird ID and submitted the profile for review'));return;
  }
  if(a==='report'){if(!S.forms.report?.draftKept)S.forms.report={field:'nickname',reason:'offensive',details:''};else {delete S.forms.report.draftKept;S.dirty.add('report');}push('report',{id});return;}
  if(a==='submit-report'){
    const target=S.view.id,f=S.forms.report;
    if(!f.reason){f.error='missing_reason';renderApp();return;}
    S.reports.push({target,field:f.field,reason:f.reason,details:(f.details||'').trim(),at:'2026-10-22'});
    delete S.forms.report;S.dirty.delete('report');replace('observer',{id:target});toast(T('举报已提交，将先机器粗筛再人工复检','Report submitted for automated screening and human re-check'));return;
  }
  if(a==='cancel-report'){delete S.forms.report;S.dirty.delete('report');finishLeave(null);return;}
  if(a==='save-note'||a==='save-note-list'){
    const f=S.forms.note||{},text=(f.text||'').trim();
    if(!text){S.forms.note={...f,error:'empty_note'};renderApp();return;}
    S.notes.unshift({id:'note-'+(++sequence),text,created:nowStamp(),place:f.place||null});
    delete S.forms.note;S.dirty.delete('quickNote');S.dirty.delete('notes');
    if(a==='save-note-list'){replace('notes');}else{finishLeave(null);}
    toast(T('已记下，可在「我的随手记」回看','Saved; find it in My quick notes'));return;
  }
  if(a==='cancel-note'){delete S.forms.note;S.dirty.delete('quickNote');finishLeave(null);return;}
  if(a==='delete-note'){S.dialog={kind:'note',id};render();return;}
  if(a==='confirm-delete-note'){
    const d=S.dialog;S.notes=S.notes.filter(n=>n.id!==d.id);S.dialog=null;render();toast(T('已删除这条随手记','Quick note deleted'));return;
  }
  if(a==='pick-answer'){
    if(todayQuizAnswer())return;
    S.forms.quiz={choice:Number(id)};renderApp();return;
  }
  if(a==='submit-quiz'){
    const q=todayQuestion(),key=dayKey();
    if(S.quiz.answers[key])return;
    const choice=S.forms.quiz?.choice;
    if(choice===null||choice===undefined||Number.isNaN(choice)){S.forms.quiz={...(S.forms.quiz||{}),error:'missing_choice'};renderApp();return;}
    const before=new Set(earnedBadges().map(b=>b.id));
    const correct=choice===q.answer;
    S.quiz.answers[key]={id:q.id,choice,correct,day:key};
    const unlocked=earnedBadges().filter(b=>!before.has(b.id));
    delete S.forms.quiz;render();
    if(unlocked.length)toast(T('已解锁徽章：','Badge unlocked: ')+unlocked.map(b=>L(b.name)).join(T('、',', ')));
    else toast(correct?T('回答正确，+10 经验','Correct, +10 XP'):T('回答错误，今天的机会已用完','Not quite; the attempt is used'));
    return;
  }
  if(a==='settings'){push('settings');return;}
  if(a==='permissions'){push('permissions');return;}
  if(a==='save-preferences'){S.preferences.anonymous=!!S.forms.preferences.anonymous;S.dirty.delete('settings');toast(T('已保存，仅影响今后发布','Saved for future publications only'));return;}
  if(a==='cache'){push('cache');return;}
  if(a==='cache-confirm'){S.dialog={kind:'cache'};render();return;}
  if(a==='cache-done'){
    S.dialog=null;if(S.scenario==='publish-error'){toast(T('模拟清理失败，观察与原始资料未变化','Simulated clearing failed; records and originals are unchanged'));}else toast(T('模拟清理完成，观察与原始资料未变化','Simulated clearing complete; records and originals are unchanged'));render();return;
  }
  if(a.startsWith('candidate-')){push('candidate',{id:a.slice(10)});return;}
});

document.addEventListener('input',event=>{
  const input=event.target,form=input.closest('[data-form]');if(!form||!input.name)return;
  const key=form.dataset.form;S.forms[key] ||= {};
  S.forms[key][input.name]=input.type==='checkbox'?input.checked:input.value;
  const viewName=key==='profile'?'editProfile':key==='preferences'?'settings':key==='reply'?'post':key==='note'?'quickNote':key;
  S.dirty.add(viewName);
  if(key==='publish'&&$('#public-preview'))$('#public-preview').innerHTML=publicationPreview(S.forms.publish);
});
document.addEventListener('change',event=>{
  const input=event.target;
  if(input.id==='scenario'){S.scenario=input.value;renderReview();toast(T('评阅情景已切换；已有内容仍然保留','Review scenario changed; existing content is retained'));return;}
  if(['map-filter','map-date','map-species'].includes(input.id)){S.map[input.id.slice(4)]=input.value;S.map.sheet=null;renderApp();return;}
  const form=input.closest('[data-form]');if(!form)return;
  const key=form.dataset.form;S.forms[key] ||= {};S.forms[key][input.name]=input.type==='checkbox'?input.checked:input.value;
  if(key==='regional'){renderApp();return;}
  if(key==='report'){S.dirty.add('report');return;}
  if(key==='note'){S.dirty.add('quickNote');return;}
  if(key==='compose'&&input.name==='recordId'){refreshAttachment();renderApp();return;}
  if((key==='publish'||key==='compose')&&input.type==='checkbox'){S.dirty.add(key);renderApp();return;}
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  if(event.target.id==='map-search'){
    const q=new FormData(event.target).get('placeQuery').trim();S.map.query=q;
    const lower=q.toLowerCase(),id=/林|wood/i.test(q)?'wood':/湖|lake|park/i.test(q)?'lake':null;
    if(!id){toast(T('可试搜“湖畔公园”或“林间小径”，也可直接拖动地图。','Try “Lakeside park” or “Woodland path”, or move the map manually.'));return;}
    S.map.place=id;S.map.x=id==='wood'?-70:45;S.map.y=id==='wood'?95:20;S.map.z=1.2;if(S.view.name==='home')S.map.sheet=id;renderApp();
  }
});
$('#photo-input').addEventListener('change',event=>{
  const file=event.target.files[0];if(!file)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>6*1024*1024){toast(T('本次原型支持 6 MB 以内的 JPG、PNG 或 WebP 图片。请重选，原内容仍保留。','This prototype accepts JPG, PNG or WebP images up to 6 MB. Choose another; previous content remains.'));event.target.value='';return;}
  const reader=new FileReader();reader.onload=()=>{S.input={id:'input-'+(++sequence),media:{kind:'photo',url:reader.result}};delete S.forms.candidates;delete S.forms.save;push('photo');};reader.onerror=()=>toast(T('图片读取失败，请重选','Could not read the image; choose another'));reader.readAsDataURL(file);event.target.value='';
});
$('#avatar-input').addEventListener('change',event=>{
  const file=event.target.files[0];if(!file)return;
  const key=S.avatarForm==='register'?'register':'profile';
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2*1024*1024){toast(T('头像支持 2 MB 以内的 JPG、PNG 或 WebP 图片。请重选，原资料仍保留。','Avatars must be JPG, PNG or WebP up to 2 MB. Choose another; your profile is unchanged.'));event.target.value='';return;}
  const reader=new FileReader();
  reader.onload=()=>{S.forms[key]=S.forms[key]||{};S.forms[key].avatar=reader.result;S.dirty.add(key==='register'?'register':'editProfile');renderApp();toast(T('头像已选择；保存资料后与昵称、简介一起提交审核','Avatar selected; it is submitted with your nickname and bio when you save'));};
  reader.onerror=()=>toast(T('头像读取失败，请重选','Could not read the avatar; choose another'));
  reader.readAsDataURL(file);event.target.value='';
});

function bindMap(){
  document.querySelectorAll('[data-map]').forEach(el=>{
    const pointers=new Map();let base=null;
    const world=()=>el.querySelector('.map-world');
    const apply=()=>{const node=world();if(node){node.style.transform=`translate(${S.map.x}px,${S.map.y}px) scale(${S.map.z})`;node.style.setProperty('--map-zoom',S.map.z);}};
    const rebase=()=>{const ps=[...pointers.values()];base=ps.length>=2?{distance:Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y),z:S.map.z}:ps.length?{x:ps[0].x,y:ps[0].y,mx:S.map.x,my:S.map.y}:null;};
    el.addEventListener('pointerdown',e=>{if(e.target.closest('button,input,select,.map-sheet,.picker-info'))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});el.setPointerCapture(e.pointerId);rebase();});
    el.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!base)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const ps=[...pointers.values()];if(ps.length>=2&&base.distance){const distance=Math.hypot(ps[0].x-ps[1].x,ps[0].y-ps[1].y);S.map.z=Math.max(.7,Math.min(2.5,base.z*distance/base.distance));}else if(ps.length===1&&base.x!==undefined){S.map.x=Math.max(-220,Math.min(220,base.mx+e.clientX-base.x));S.map.y=Math.max(-240,Math.min(240,base.my+e.clientY-base.y));}apply();});
    const finish=e=>{if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);rebase();if(!pointers.size)renderApp();};
    el.addEventListener('pointerup',finish);el.addEventListener('pointercancel',finish);
    el.addEventListener('wheel',e=>{if(e.target.closest('.map-sheet'))return;e.preventDefault();S.map.z=Math.max(.7,Math.min(2.5,S.map.z+(e.deltaY<0?.1:-.1)));apply();},{passive:false});
  });
}
reset();
