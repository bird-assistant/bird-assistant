()=>{
 const key=(letter,ext='jpg')=>'local/'+letter.repeat(36)+'.'+ext;
 const clip=(type,letter,format,duration)=>({type,src:key(letter,format),
   media:{version:1,format,duration,start:0,end:duration,loop:false,muted:false,title:'湖畔',poster:type==='video'?key('c'):undefined}});
 const note=(i,title,a)=>({id:'n'+i,title,body:'冬至清晨',date:dateNow(),rev:1,folder:'冬日',tags:'',attachments:[a]});
 patch({memos:[note(1,'西岸的鸳鸯',{type:'photo',src:key('a')}),note(2,'翠鸟入水',clip('video','b','mp4',8)),
  note(3,'荷塘晨鸣',clip('audio','d','m4a',42)),note(4,'清晨的枝头',{type:'photo',src:key('c')}),note(5,'湖边散步',clip('audio','e','wav',78))]});
 render();
}
