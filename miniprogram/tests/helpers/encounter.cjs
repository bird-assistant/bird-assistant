const crypto=require('node:crypto');
const {environment,build,OWNER,OTHER}=require('./editable-sync.cjs');
const evidence=build('encounter/services/evidence'),files=build('encounter/services/files');
const principal='e'.repeat(64),digest=s=>crypto.createHash('sha256').update(s).digest('hex');
function candidate(id='passer',rank=1,score=.72,kind='photo'){return {rank,speciesId:id,scientificName:id==='passer'?'Passer montanus':'Parus minor',name:id==='passer'?'树麻雀':'远东山雀',score,scoreType:kind==='audio'?'birdnet_confidence':'relative_similarity',scoreText:String(score),mapped:true};}
function native(id,kind='photo',c=[candidate('passer',1,.72,kind)]){return {analysisId:'analysis-'+id,kind,state:c.length?'candidate':'unknown',reason:'controlled-fixture',candidates:c,subjects:kind==='audio'?[]:[{rank:1,state:c.length?'candidate':'unknown',reason:'controlled',box:{x1:.1,y1:.1,x2:.5,y2:.8},candidates:c}],model:{name:kind==='photo'?'controlled-vision':'controlled-audio',backend:'controlled',revision:'fixture',catalogVersion:'AviList-test'},example:false};}
function source(id,kind='photo',c){const originalSha=digest('raw-'+id),uploadSha=digest('upload-'+id);return {id,kind,name:id,path:'/user/source-'+id,originalPath:'/user/source-'+id,bytes:100,originalSha,uploadSha,selected:true,target:kind==='photo'?1:null,result:native(id,kind,c),binding:{version:1,client_reference:'ref-'+id,source_sha256:uploadSha,principal_sha256:principal},error:'',capturedAt:'',sessionId:''};}
function setup(handler=()=>({status:200,body:{}})){const e=environment(handler);e.fs.copyFile=o=>queueMicrotask(()=>{try{e.fs.copyFileSync(o.srcPath,o.destPath);o.success();}catch(err){o.fail(err);}});return e;}
const blank=sources=>({version:1,owner:OWNER,origin:'https://sync.test',title:'原稿题目',note:'手写判断仍待核对',linked:false,sources});
const rawPhoto=()=>Buffer.concat([Buffer.from([255,216,255,224]),Buffer.alloc(123)]);

module.exports={source,native,candidate,setup,principal,blank,rawPhoto,digest};
