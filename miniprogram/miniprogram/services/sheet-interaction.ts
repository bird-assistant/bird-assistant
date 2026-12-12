import {modalLayer} from './modal-layer';
type Host={data:{open?:boolean;interactionSession?:number};setData:(v:Record<string,unknown>)=>void};
type Event={currentTarget:{dataset:Record<string,unknown>}};
const states=new WeakMap<object,{visible:boolean;active:boolean;session:number}>();
function state(host:Host){let s=states.get(host);if(!s){s={visible:true,active:true,session:0};states.set(host,s);}return s;}
/** One visible owner per rendered sheet. A queued event cannot address its replacement. */
export function renewSheet(host:Host){const s=state(host);modalLayer(host,s.visible&&s.active&&!!host.data.open);if(s.active)host.setData({interactionSession:++s.session});}
export function sheetVisibility(host:Host,visible:boolean,detach=false){const s=state(host);s.visible=visible;if(detach){s.active=false;modalLayer(host,false);}else renewSheet(host);}
export function sheetAction(host:Host,event?:Event){const s=state(host);return s.active&&s.visible&&!!host.data.open&&(!event||Number(event.currentTarget.dataset.session)===s.session);}
