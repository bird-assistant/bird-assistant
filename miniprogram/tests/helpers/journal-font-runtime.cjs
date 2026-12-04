const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'../..');
const {journalAssets}=require('../../.test-build/services/journal-assets-index.js');
function fontRuntime({loaded=false,failRegistration=()=>false,missing=false}={}){
 const reads=[],registrations=[],warnings=[],installed=new Map(),downloads=[];
 const archives=Object.keys(journalAssets).filter(name=>name.endsWith('.zip'));
 const folders=new Map(archives.map(name=>['/user/journal-fonts-v1/'+name.slice(0,-4)+'-'+journalAssets[name][1].slice(0,16),name.slice(0,-4)]));
 if(loaded)for(const [folder,face] of folders)installed.set(folder,face);
 const disk={getFileInfo({filePath,success}){const entry=journalAssets[path.basename(filePath)];success({size:entry[0],digest:entry[1]});},
  mkdirSync(){},unlinkSync(){},accessSync(folder){if(!installed.has(folder))throw Error('missing');},
  unzip({zipFilePath,targetPath,success}){installed.set(targetPath,path.basename(zipFilePath,'.zip'));success();},
  renameSync(from,to){installed.set(to,installed.get(from));installed.delete(from);},rmdirSync(folder){installed.delete(folder);},
  readCompressedFile(options){reads.push(options.filePath);const face=installed.get(path.dirname(options.filePath));
   if(!face)return options.fail({errMsg:'readCompressedFile:fail ENOENT'});
   const packed=fs.readFileSync(path.join(root,'design/journal-fonts',face,'assets',path.basename(options.filePath)));
   options.success({data:Uint8Array.from(zlib.brotliDecompressSync(packed)).buffer});
  }};
 const wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>disk,
  downloadFile({url,success,fail}){const name=archives.find(name=>url.endsWith('/'+journalAssets[name][1]+'-'+name));downloads.push(name);if(missing||!name)fail(Error('offline'));else success({statusCode:200,tempFilePath:'/tmp/'+name});},
  arrayBufferToBase64:bytes=>Buffer.from(bytes).toString('base64'),loadFontFace(options){registrations.push(options);failRegistration(options)?options.fail(Error('registration failed')):options.success({status:'loaded'});}};
 const modules={'./vision-network':{businessOrigin:()=>'https://example.test'},'./native-deadline':require('../../.test-build/services/native-deadline.js'),'./journal-assets-index':{journalAssets},'./journal-font-catalog':require('../../.test-build/services/journal-font-catalog.js')};
 for(const name of ['journal-remote-assets','journal-fonts']){
  const exports={};vm.runInNewContext(fs.readFileSync(path.join(root,'.test-build/services',name+'.js'),'utf8'),{exports,require:key=>modules[key],wx,setTimeout,clearTimeout,console:{warn:(...args)=>warnings.push(args)}});modules['./'+name]=exports;
 }
 return {fonts:modules['./journal-fonts'],wx,reads,registrations,warnings,get packageCalls(){return downloads.length;}};
}
module.exports={fontRuntime};
