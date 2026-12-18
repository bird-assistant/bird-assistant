type Host={data?:{uiOverlayOpen?:boolean};setData:(value:Record<string,unknown>)=>void};
const owners=new WeakMap<object,Host>();
const stacks=new WeakMap<Host,Set<object>>();
// A child observer can run inside its parent page's setData. Publish the
// final lock after that update, including when one sheet replaces another.
const queued=new WeakSet<Host>();
function publish(page:Host){
  if(queued.has(page))return;
  const flush=()=>{
    queued.delete(page);
    const open=!!stacks.get(page)?.size;
    if((page as Host & {_unloaded?:boolean})._unloaded)return;
    if(page.data?.uiOverlayOpen!==open)page.setData({uiOverlayOpen:open});
  };
  if(typeof wx==='undefined'||!wx.nextTick)return flush();
  queued.add(page);wx.nextTick(flush);
}
/** A buried layer closing must not release another layer's scroll lock. */
export function modalLayer(owner:object,visible:boolean){
  const page=owners.get(owner);
  if(page){
    if(visible)return;
    owners.delete(owner);
    const stack=stacks.get(page);
    if(stack?.delete(owner)&&!stack.size)publish(page);
    return;
  }
  if(!visible||typeof getCurrentPages!=='function')return;
  const pages=getCurrentPages(),host=pages[pages.length-1];
  if(!host||typeof host.setData!=='function')return;
  const stack=stacks.get(host)||new Set<object>();
  stacks.set(host,stack);owners.set(owner,host);stack.add(owner);
  if(stack.size===1)publish(host);
}
