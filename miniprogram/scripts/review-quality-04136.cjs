// Offline estimate. Install miniprogram-ci@2.1.31 and esbuild@0.25.12 in an
// isolated tools directory on NODE_PATH. Never import local IDE configuration.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const es=require('esbuild'),ci=require('miniprogram-ci');
const source=path.resolve(__dirname,'../miniprogram');
async function review(){
  const out=process.argv[2]&&path.resolve(process.argv[2]);
  if(!out||fs.existsSync(out))throw Error('Specify a new JSON output file.');
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'bird-quality-'));
  const cwd=process.cwd();
  try{
    const cfg=require('../project.config.template.json');
    fs.writeFileSync(path.join(base,'project.config.json'),JSON.stringify({...cfg,appid:'touristappid'}));
    for(let file of fs.readdirSync(source,{recursive:true})){
      const from=path.join(source,file);
      if(!fs.lstatSync(from).isFile())continue;
      let data=fs.readFileSync(from);
      if(file.endsWith('.ts')){
        data=es.transformSync(data.toString(),{loader:'ts',format:'cjs',minify:true,target:'es2020',charset:'utf8'}).code;
        file=file.replace(/\.ts$/,'.js');
      }else if(file.endsWith('.wxss')){
        try{data=es.transformSync(data.toString(),{loader:'css',minify:true,charset:'utf8'}).code;}
        catch{console.warn('Counting raw WXSS bytes',file);}
      }else if(file.endsWith('.wxml'))data=data.toString().trim().replace(/>\s+</g,'><');
      else if(file.endsWith('.json'))data=JSON.stringify(JSON.parse(data));
      const dest=path.join(base,'miniprogram',file);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,data,{flag:'wx'});
    }
    process.chdir(base);
    const project=new ci.Project({appid:'touristappid',type:'miniProgram',projectPath:base,privateKey:'offline-quality-scan-only'});
    const checks=await ci.checkCodeQuality(project);
    fs.writeFileSync(out,JSON.stringify(checks,null,2)+'\n',{flag:'wx'});
    console.log('Estimate only',checks.filter(c=>!c.success).map(c=>c.name));
    return checks.some(c=>!c.success)?1:0;
  }finally{
    process.chdir(cwd);
    fs.rmSync(base,{recursive:true,force:true});
  }
}
review().then(code=>process.exit(code),err=>{console.error(err);process.exit(2);});
