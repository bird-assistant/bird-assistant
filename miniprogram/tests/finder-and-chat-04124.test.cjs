const {test}=require('node:test');
const assert=require('node:assert/strict');
const {environment,build,host,tap}=require('./helpers/received-books.cjs');
for(const screen of ['chat','group']){
 test(screen+' cursor sends both keys, sorts ties, restores the anchor and respects an exact 60-row last page',async t=>{
  environment();wx.setNavigationBarTitle=()=>{};const api=build('services/community');api.setSession(true);
  const p=host('field/social'),request=[];p._visible=true;Object.assign(p.data,{screen,self:'me',id:'peer',registered:true,threadView:true});
  p.measureMessages=()=>{};p.refreshThumbnails=async()=>{};p._stickToLatest=false;
  const timestamp='2026-12-13T10:00:00.000+00:00';
  const lines=Array.from({length:120},(_,i)=>({created:timestamp,id:'msg_'+String(i).padStart(3,'0'),body:'观察',sender:'me'}));
  t.mock.method(api,'api',async path=>{
    if(path.endsWith('/friends'))return {items:[]};
    if(path.includes('/members/'))return {profile:{nickname:'鸟友'}};
    request.push(path);const older=path.includes('?');
    return {name:'鸟友',members:[],items:(older?lines.slice(0,60):lines.slice(60)).reverse(),hasMore:!older};
  });
  await p.refresh();assert.equal(p.data.earlier,true);assert.equal(p.data.lines[0].id,'msg_060');
  await p.refresh(true);assert.equal(p.data.earlier,false);assert.equal(p.data.lines.length,120);assert.deepEqual(p.data.lines.map(l=>l.id),lines.map(l=>l.id));
  const query=new URL(request[1],'https://example.invalid').searchParams;
  assert.equal(query.get('before_id'),'msg_060');assert.equal(query.get('before'),timestamp);assert.equal(p.data.chatScrollTarget,'chat-line-msg_060');
 });
}

function example(){
 const site=(latitude,latest)=>({displayLocation:{latitude,longitude:116},km:latitude===40?1:5,records:1,latest,placeName:latitude===40?'湖畔':'林缘'});
 const birds=[{id:'sparrow',name:'麻雀'},{id:'magpie',name:'喜鹊'},{id:'swan',name:'黑天鹅'}];
 const places=[[site(41,'2026-12-13')],[site(40,'2026-12-09'),site(41,'2026-12-12')],[site(40,'2026-11-29')]];
 const rows=birds.map((b,i)=>({...b,error:'',limited:false,places:places[i]}));
 return {birds,rows,mode:'ai',compareOpen:true,_active:true,radius:30,periodIndex:1};
}
function finder(){
 environment();const p=host('travel/components/bird-finder',true);
 Object.assign(p.data,example());p.events=[];p.triggerEvent=(key,value)=>p.events.push({key,value});p.project();return p;
}
test('public comparison ranks the weaker supporting date, priority reverses it and leaves marker IDs stable',()=>{
 const p=finder();const first=()=>p.data.comparison.sites[0],priority={currentTarget:{dataset:{sort:'priority',id:'swan'}}};
 assert.equal(first().name,'林缘');assert.equal(first().oldest,'2026-12-12');assert.equal(p.data.areas[0].name,'湖畔');
 assert.equal(p.events.at(-1).value.markers[0].id,5000);p.sortSites(priority);
 assert.equal(first().name,'湖畔');assert.match(first().details[2],/2026-11-29/);assert.equal(p.data.birds.length,3);
 p.sortSites(priority);assert.equal(first().name,'林缘');p.sortSites(tap('sort','near'));assert.equal(first().name,'湖畔');
 p.selectMarker(5001);assert.equal(p.events.at(-1).value.name,'林缘');assert.equal(p.data.origin.latitude,39.92);
});
test('all targets constrains the map and list together, partial matches remain recoverable',()=>{
 const p=finder();p.sortSites(tap('sort','all'));
 assert.equal(p.data.comparison.partial,true);assert.equal(p.data.comparison.best,2);
 assert.equal(p.data.areas.length,0);assert.equal(p.events.at(-1).value.markers.length,0);
 p.sortSites(tap('sort','all'));assert.equal(p.data.areas.length,2);
 p.data.rows[0].places.push({...p.data.rows[2].places[0],latest:'2026-12-01'});
 p.sortSites(tap('sort','all'));assert.equal(p.data.comparison.total,1);assert.equal(p.data.areas[0].name,'湖畔');
 p.data.only='sparrow';p.project();assert.equal(p.data.comparison.targets,1);assert.equal(p.data.comparison.total,2);
});
test('failed and truncated species remain unknown, impossible dates never rank first or leak into the comparison',()=>{
 const p=finder();p.data.rows[0].places[0].latest='2026-02-30';p.project();
 assert.equal(p.data.comparison.sites[0].name,'湖畔');assert.match(p.data.comparison.sites[1].details[0],/日期未注明/);
 p.data.rows[0].error='secret-url';p.data.rows[2].limited=true;p.project();
 assert.equal(p.data.comparison.incomplete,true);
 const entry=p.data.comparison.sites.find(v=>v.name==='林缘');
 assert.match(entry.details[2],/未在前50区/);assert.match(entry.details[0],/未读取/);assert.doesNotMatch(JSON.stringify(entry),/secret/);
});
test('exploring and restoring a manually folded filter leaves the pinned origin alone until confirmation',()=>{
 const p=finder();const before={...p.data.origin};p.data.topFolded=true;p.explore(true);assert.equal(p.data.exploring,true);
 p.searchHere();assert.equal(p.events.length,1);p.explore(false);assert.equal(p.data.exploring,false);assert.equal(p.data.explored,true);
 assert.equal(p.data.topFolded,true);assert.equal(p.data.resultsFolded,false);assert.deepEqual(p.data.origin,before);
 p.searchHere();assert.equal(p.events.at(-1).key,'originrequest');
});
for(const failAt of [1,2])test('Finder identifies failed request '+failAt+' and public comparison stays available without another request',async t=>{
 const p=finder();const api=build('services/community');let calls=0;
 t.mock.method(api,'api',async()=>{if(++calls===failAt)throw {statusCode:503};return {version:1,configured:true};});
 await p.askAi();assert.equal(calls,failAt);assert.match(p.data.adviceNotice,failAt===1?/服务检查/:/网页检索/);
 p.showEvidence(tap('panel','public'));assert.equal(p.data.comparison.total,2);assert.equal(calls,failAt);
});
