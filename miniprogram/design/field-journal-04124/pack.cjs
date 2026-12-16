const fs=require('fs'),{execFileSync:exec}=require('child_process'),crypto=require('crypto'),sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const sets={habitat:['leaf','sprig','fern','ginkgo','flower','blossom'],marsh:['grass','branch','feather','butterfly','stamp','postmark'],sky:['cloudlet','sun','moon','star','waves','compass'],birds:['tape','frame','label','tit','egret','swallow']};
const size=Number(process.argv[2]),colors=Number(process.argv[3]),dest='pack-'+size+'-'+colors;fs.mkdirSync(dest,{recursive:true});
const report=[];let sum=0;
for(const [name,keys] of Object.entries(sets)){
 const src=name+'.png';
 const input=exec('convert',[src,'-depth','8','rgba:-'],{maxBuffer:8000000});if(input.length!==1024*1536*4)throw Error(src);
 keys.forEach((key,i)=>{
 const x=i%2*512,y=Math.floor(i/2)*512,lo=(key==='compass'?983:y),hi=key==='star'?983:y+512;
 let l=1024,t=1536,r=0,b=0;
 for(let u=x;u<x+512;u++)for(let v=lo;v<hi;v++){if(input[(v*1024+u)*4+3]<48)continue;l=Math.min(l,u);t=Math.min(t,v);r=Math.max(r,u);b=Math.max(b,v);}
 const crop=[Math.max(x,l-3),Math.max(lo,t-3),Math.min(x+512,r+4),Math.min(hi,b+4)],cw=crop[2]-crop[0],ch=crop[3]-crop[1];
 const dim=Math.min(size,Math.max(cw,ch)),w=Math.round(cw*dim/Math.max(cw,ch)),h=Math.round(ch*dim/Math.max(cw,ch));
 const rgba=exec('convert',[src,'-crop',cw+'x'+ch+'+'+crop[0]+'+'+crop[1],'+repage','-filter','Lanczos','-resize',w+'x'+h+'!','-depth','8','rgba:-'],{maxBuffer:2000000});
 const file=dest+'/'+key+'.png';let palette=colors;if (fs.existsSync('palettes.json'))palette=JSON.parse(fs.readFileSync('palettes.json'))[key]||colors;
 exec('./pack',[w,h,palette,file],{input:rgba,env:{...process.env,OMP_NUM_THREADS:'1'}});
 const bytes=fs.statSync(file).size;sum+=bytes;
 report.push({id:key,sheet:name,crop,width:w,height:h,palette,bytes,sha256:sha(file)});console.log(key,crop,cw,ch,w,h,palette,bytes);
 })
}
fs.writeFileSync(dest+'/inventory.json',JSON.stringify(report,null,2)+'\n');console.log('TOTAL',sum);
