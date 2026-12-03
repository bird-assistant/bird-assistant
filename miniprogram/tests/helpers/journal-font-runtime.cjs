const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'../..');
function fontRuntime({loaded=false,failRegistration=()=>false,missing=false}={}){
 const exports={},packages=new Set(loaded?['typography','typography-hand','typography-brush','typography-running','typography-cursive']:[]),reads=[],registrations=[],warnings=[];let packageCalls=0;
 const localRequire=file=>{if(file==='./journal-font-catalog')return require('../../.test-build/services/journal-font-catalog.js');throw new Error('Unexpected synchronous import: '+file);};
 localRequire.async=async file=>{const match=file.match(/^\.\.\/(typography(?:-hand|-brush|-running|-cursive)?)\/ready\.js$/);if(!match)throw new Error('Wrong font marker path: '+file);packageCalls++;packages.add(match[1]);};
 const wx={getFileSystemManager:()=>({readCompressedFile(options){
  reads.push(options.filePath);const file=options.filePath.replace(/^\//,'');
  if(missing||!packages.has(file.split('/')[0])){options.fail({errMsg:'readCompressedFile:fail ENOENT'});return;}
  try{const data=zlib.brotliDecompressSync(fs.readFileSync(path.join(root,'miniprogram',file)));options.success({data:Uint8Array.from(data).buffer});}catch(error){options.fail(error);}
 }}),arrayBufferToBase64:bytes=>Buffer.from(bytes).toString('base64'),loadFontFace(options){registrations.push(options);failRegistration(options)?options.fail({errMsg:'loadFontFace:fail test rejection'}):options.success({status:'loaded'});}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'.test-build/services/journal-fonts.js'),'utf8'),{exports,require:localRequire,wx,setTimeout,clearTimeout,console:{warn:(...args)=>warnings.push(args)}});
 return {fonts:exports,wx,reads,registrations,warnings,packages,get packageCalls(){return packageCalls;}};
}
module.exports={fontRuntime};
