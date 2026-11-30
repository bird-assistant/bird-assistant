let epoch=0,cached:{revision:number;value:any;at:number}|null=null;
let job:{revision:number;promise:Promise<any>}|null=null;
export function invalidateIdentity(){epoch++;cached=null;job=null;}
/** UI identity only; all mutations and protected media still authorize through the server. */
export function cachedIdentity(revision:number,load:()=>Promise<any>){
  if(cached?.revision===revision&&Date.now()-cached.at<30000)return Promise.resolve(cached.value);
  if(job?.revision===revision)return job.promise;
  const token=epoch,promise=load().then(value=>{if(token===epoch)cached={revision,value,at:Date.now()};return value;}).finally(()=>{if(job?.promise===promise)job=null;});
  job={revision,promise};return promise;
}
