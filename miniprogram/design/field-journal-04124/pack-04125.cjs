const fs=require('fs'),{execFileSync:run}=require('child_process'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex');
const raw='design/field-journal-04124/field-sky-04125.png',icon='design/field-journal-04124/field-icons-04125.png',source='design/field-journal-04124/inventory.json',list=JSON.parse(fs.readFileSync(source));
for(const [key,atlas,idx,size,colors] of [['moon',raw,0,436,28],['sun',raw,1,440,24],['cloudlet',raw,2,452,24],['pencil-field',icon,0,72,24],['refresh-field',icon,1,72,24],['contacts-field',icon,2,88,24],['settings-field',icon,3,80,24]]){
const x=idx%2*627,y=Math.floor(idx/2)*627,part=['-crop','627x627+'+x+'+'+y,'+repage'],fmt=(...args)=>run('convert',[atlas,...part,...args],{maxBuffer:8000000});
const [left,top,cw,ch]=fmt('-alpha','extract','-threshold','10%','-trim','-format','%X %Y %w %h','info:').toString().split(' ').map(Number);
let l=Math.max(0,left-4),t=Math.max(0,top-4),r=Math.min(627,left+cw+4),b=Math.min(627,top+ch+4),side=Math.min(size,Math.max(r-l,b-t)),w=Math.round((r-l)*side/Math.max(r-l,b-t)),h=Math.round((b-t)*side/Math.max(r-l,b-t));
const art=atlas===raw, file='miniprogram/'+(art?'journal/assets/decorations':'assets/icons')+'/'+key+'.png';
let buf=fmt('-crop',(r-l)+'x'+(b-t)+'+'+l+'+'+t,'+repage','-filter','Lanczos','-resize',w+'x'+h+'!','-depth','8','rgba:-');
run('./design/field-journal-04124/pack',[w,h,colors,file],{input:buf,env:{...process.env,OMP_NUM_THREADS:1}});
const out=fs.readFileSync(file);console.log(key,w,h,out.length);
if(art){
 let row=list.find(a=>a.id===key);Object.assign(row,{sheet:'field-sky-04125',crop:[l+x,t+y,r+x,b+y],width:w,height:h,palette:colors,bytes:out.length,sha256:hash(out)});
 const code='miniprogram/services/journal-appearance.ts';
 fs.writeFileSync(code,fs.readFileSync(code,'utf8').replace(new RegExp("(id:'"+key+"',name:'[^']+',)width:\\d+,height:\\d+"),'$1width:'+w+',height:'+h));
}
}
fs.writeFileSync(source,JSON.stringify(list,null,2)+'\n')
