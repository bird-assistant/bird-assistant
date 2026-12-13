// The transient notice never marks a draft saved or changes the underlying error.
const timers=new WeakMap<object,ReturnType<typeof setTimeout>>();
function stopNotice(owner:object){const t=timers.get(owner);if(t!==undefined)clearTimeout(t);timers.delete(owner);}
Component({
 properties:{message:String,dark:Boolean},
 data:{visible:false},
 lifetimes:{attached(){this.showNotice();},detached(){stopNotice(this);}},
 observers:{message(){this.showNotice();}},
 pageLifetimes:{hide(){stopNotice(this);this.setData({visible:false});}},
 methods:{
  showNotice(){
   stopNotice(this);
   const message=this.data.message;
   this.setData({visible:!!message});
   if(!message)return;
   const timer=setTimeout(()=>{
    if(timers.get(this)!==timer)return;
    timers.delete(this);this.setData({visible:false});
   },5000);
   timers.set(this,timer);
  }
 }
});
