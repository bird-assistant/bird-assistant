type Host={setData:(value:Record<string,unknown>)=>void};
const owners=new WeakMap<object,Host>();
const stacks=new WeakMap<Host,Set<object>>();
/** A buried layer closing must not release another layer's scroll lock. */
export function modalLayer(owner:object,visible:boolean){
  const page=owners.get(owner);
  if(page){
    if(visible)return;
    owners.delete(owner);
    const stack=stacks.get(page);
    if(stack?.delete(owner)&&!stack.size)page.setData({uiOverlayOpen:false});
    return;
  }
  if(!visible||typeof getCurrentPages!=='function')return;
  const pages=getCurrentPages(),host=pages[pages.length-1];
  if(!host||typeof host.setData!=='function')return;
  const stack=stacks.get(host)||new Set<object>();
  stacks.set(host,stack);owners.set(owner,host);stack.add(owner);
  if(stack.size===1)host.setData({uiOverlayOpen:true});
}
