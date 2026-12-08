Component({properties:{state:{type:Object,value:{}}},methods:{
 action(event:WechatMiniprogram.TouchEvent){const d=event.currentTarget.dataset;this.triggerEvent('action',{action:d.action,id:d.id,index:d.index===undefined?undefined:Number(d.index),value:d.value});},
 instructions(event:WechatMiniprogram.CustomEvent<{value:string}>){this.triggerEvent('action',{action:'instructions',value:event.detail.value});},
 notes(event:WechatMiniprogram.CustomEvent<{value:string}>){this.triggerEvent('action',{action:'notes',value:event.detail.value});}
}});
