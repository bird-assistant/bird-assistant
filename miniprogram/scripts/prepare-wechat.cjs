'use strict';
// Included at the root of the compiled handoff ZIP. Only the AppID is read
// from the old project. Leave both the old project and its private config alone.
const fs=require('node:fs'),path=require('node:path');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function prepare(old,root=__dirname){
 if(!old)throw Error('请指定原微信项目的目录或 project.config.json 文件。');
 const file=fs.statSync(old).isDirectory()?path.join(old,'project.config.json'):old;
 const {appid}=json(file);
 if(!/^wx[0-9a-f]{16}$/i.test(appid))throw Error('原项目没有正式小程序 AppID。请确认选择了正确的项目。');
 const config=json(path.join(root,'project.config.template.json'));
 const app=path.join(root,'miniprogram');
 if(!fs.existsSync(path.join(app,'app.js'))||!fs.existsSync(path.join(app,'personal/transfer/index.js')))throw Error('请先完整解压迁移包。');
 const output=path.join(root,'project.config.json');
 fs.writeFileSync(output,JSON.stringify({...config,appid},null,2)+'\n',{flag:'wx'});
 return root;
}
if(require.main===module){
 try{console.log('请在微信开发者工具导入目录',prepare(process.argv[2]));}
 catch(e){console.error(e.code==='EEXIST'?'已存在项目配置，未覆盖。请检查已配置的 AppID。':e.message);process.exitCode=1;}
}
module.exports=prepare;
