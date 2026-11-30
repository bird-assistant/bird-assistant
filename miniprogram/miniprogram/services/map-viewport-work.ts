/** Share one bounded native viewport read across overlapping map events. Network work stays independent. */
export class MapViewportWork<T> {
  private running?:Promise<T>;
  read(work:()=>Promise<T>):Promise<T>{
    if(this.running)return this.running;
    let result:Promise<T>;try{result=work();}catch(error){return Promise.reject(error);}
    const task=result.finally(()=>{if(this.running===task)this.running=undefined;});
    this.running=task;return task;
  }
  clear(){this.running=undefined;}
}
