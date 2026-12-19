export const papers=[{id:'plain',name:'素纸'},{id:'fiber',name:'纤维纸'},{id:'botanical',name:'植物手记'},{id:'pressed',name:'压花纸页'},{id:'parchment',name:'旧纸札记'},{id:'wash',name:'淡彩边缘'},{id:'linen',name:'细织纹'},{id:'grid',name:'方格纸'},{id:'dots',name:'点阵纸'},{id:'ruled',name:'横线纸'}];
export const paperColors=['#f5efdf','#eee8da','#ffffff','#edf1e8','#f2e6e0','#e8edf1','#f6f1e9','#f2eee6','#e5e9df','#f0e8d7','#e8e3ed','#e5edeb'];
export function paperSource(id?:string){return id&&id!=='plain'&&papers.some(p=>p.id===id)?'/journal/assets/textures/'+id+'.png':'';}
