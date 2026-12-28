"""Sample account responses for offline screen and publication tests."""
from pathlib import Path

here = Path(__file__).parent
seed = (here/'visual.py').read_text().split('seed = """')[1].split('"""')[0]
seed = seed.replace("post.camera=", """post.channel='post';post.avatar='bird-kingfisher';post.frame='whiteeye';post.memberId='bird_'+'2'.repeat(32);post.status='approved';post.camera=""").replace(
    "{publicName:'林间'", "{id:'reply_'+'4'.repeat(32),avatar:'bird-greattit',publicName:'林间'").replace(
    'Field.query=', 'window.publicSample=post; Field.query=')
account = """
() => {
 const me='bird_'+'1'.repeat(32),peer='bird_'+'2'.repeat(32),room='group_'+'3'.repeat(32);
 const note=(i,sender,body)=>({id:'msg_'+String(i).repeat(32),sender,body,created:'2026-12-26T15:0'+i+':00Z'});
 const a=note(1,peer,'刚才在西岸拍到了两只鸳鸯！');
 const b=note(2,me,'是芦苇旁边那一对吗？');
 const c=note(3,peer,'对。明早还想再去看看，你来吗？');
 const d=note(4,peer,'等太阳出来，水面应该会很好看。');
 b.reply={id:a.id,body:a.body,nickname:'南枝'};
 a.reactions=[{emoji:'love',mine:false,count:1}];
 let bytes=2570000;
 Field.storageSummary=()=>JSON.stringify({photos:8490220,clips:11623000,index:65748,exports:bytes});
 Field.clearExports=()=>{bytes=0};
 window.logOps=[];Field.logout=()=>window.disconnected=true;
 Field.social=(op,q,t)=>{
   const v=JSON.parse(q);window.logOps.push([op,v]);
   const value={
    pair:{id:me,profile:{nickname:'听风',avatar:'bird-robin',frame:'finch'}},
    inbox:{items:[{...d,peer,profile:{nickname:'南枝',avatar:'bird-kingfisher',frame:'whiteeye'},unread:2}]},
    groups:{items:[{state:'joined',name:'水木清华 · 周末观鸟',id:room,lastMessage:note(1,me,'明早在南门集合。'),unread:3}]},
    friends:{items:[{id:'bird_'+'d'.repeat(32),nickname:'沿着荷塘走到图书馆的小小观鸟人',relationship:'friends'}]},
    mine:{items:[publicSample]},bookmarks:{items:[{...publicSample,bookmarked:true}]},
    thread:{items:window.incoming?[a,b,c,d,note(7,peer,'湖边见！')]:[a,b,c,d],hasMore:false},
    read:{read:true},send:{id:'msg_'+'a'.repeat(32)},reply:{status:'pending'},
    react:{reactions:v.emoji?[{emoji:v.emoji,mine:true,count:1}]:[]},
    preview:{id:'preview_'+'e'.repeat(32),display:{post:{title:v.title,body:v.body}}},
    publish:{items:[{status:'pending'}]},replyLike:{liked:v.on,likes:Number(v.on)},report:{received:true},
    like:{reactions:v.on?['like']:[],likes:Number(v.on)},
    bookmark:{reactions:v.on?['bookmark']:[],bookmarked:v.on}
   }[op];
   if(!value)throw Error(op);
   setTimeout(()=>receive('account'+t,JSON.stringify(window.deny?{error:401}:{result:value})),window.delay||14);
 };
}
"""
