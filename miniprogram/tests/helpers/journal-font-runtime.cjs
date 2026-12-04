const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const assetIndex=require('../../.test-build/services/journal-assets-index.js');
const catalog=require('../../.test-build/services/journal-font-catalog.js');
function fontRuntime({loaded=false,failRegistration=()=>false,missing=false,quota=false,files=new Map()}={}){
 const reads=[],registrations=[],warnings=[],downloads=[],assets=new Map(),legacy=new Map();
 for(const face of Object.values(catalog.journalFontCatalog)){
  const folder=path.join(root,'design/journal-fonts',face.root,'assets');
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json')));
  for(const part of manifest.parts){
   const name=part.decodedSha256+'-'+part.family+(face.root==='typography'?'.otf':'.ttf');
   assets.set(name,path.join(folder,part.asset));
   if(loaded)legacy.set(`/user/journal-fonts-v1/${face.root}-${assetIndex.journalAssets[face.root+'.zip'][1].slice(0,16)}/${part.asset}`,path.join(folder,part.asset));
  }
 }
 const disk={
  accessSync(file){if(!files.has(file)&&!legacy.has(file))throw Error('ENOENT');},
  readCompressedFile(options){reads.push(options.filePath);options.success({data:Uint8Array.from(zlib.brotliDecompressSync(fs.readFileSync(legacy.get(options.filePath)))).buffer});},
  getFileInfo({filePath,success}){const data=files.get(filePath);success({size:data.length,digest:crypto.createHash('sha256').update(data).digest('hex')});},
  readFile(options){reads.push(options.filePath);options.success({data:files.get(options.filePath).toString('base64')});},
  mkdirSync(){if(quota)throw Error('storage quota exceeded');},
  copyFileSync(from,to){files.set(to,files.get(from));},renameSync(from,to){files.set(to,files.get(from));files.delete(from);},unlinkSync(file){files.delete(file);}
 };
 const wx={env:{USER_DATA_PATH:'/user'},getFileSystemManager:()=>disk,arrayBufferToBase64:bytes=>Buffer.from(bytes).toString('base64'),
  downloadFile({url,success,fail}){downloads.push(url);const name=path.basename(url),source=assets.get(name);if(missing||!source)return fail(Error('offline'));const file='/tmp/'+name;files.set(file,zlib.brotliDecompressSync(fs.readFileSync(source)));success({statusCode:200,tempFilePath:file});},
  loadFontFace(options){registrations.push(options);if(failRegistration(options)||(missing&&options.source.includes('https://')))options.fail(Error('registration failed'));else options.success({status:'loaded'});}};
 const modules={'./vision-network':{businessOrigin:()=>'https://example.test'},'./native-deadline':require('../../.test-build/services/native-deadline.js'),'./journal-assets-index':assetIndex,'./journal-font-catalog':catalog};
 for(const name of ['journal-remote-assets','journal-fonts']){
  const exports={};vm.runInNewContext(fs.readFileSync(path.join(root,'.test-build/services',name+'.js'),'utf8'),{exports,require:key=>modules[key],wx,setTimeout,clearTimeout,console:{warn:(...args)=>warnings.push(args)}});modules['./'+name]=exports;
 }
 return {fonts:modules['./journal-fonts'],wx,reads,registrations,warnings,downloads,files,get packageCalls(){return downloads.length;}};
}
module.exports={fontRuntime};
