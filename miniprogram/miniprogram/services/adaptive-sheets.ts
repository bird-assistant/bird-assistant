import {EditorViewport} from './editor-viewport';
/** Measure the content, then give the native scroll-view a bounded pixel height. */
type SheetPage={data:Record<string,unknown>;setData:(values:Record<string,unknown>,done?:()=>void)=>void};
type Measured={height:number;dataset?:{sheetId?:string}};
const schedules=new WeakMap<object,()=>void>();
const cleanups=new WeakMap<object,()=>void>();
export function sheetBodyHeight(content:number,header:number,viewport:number,top=0,fraction=.52,gap=56){
  const available=Math.max(40,Math.min(viewport*fraction,viewport-top-gap)-header);
  return Math.floor(Math.min(available,Math.max(64,Number.isFinite(content)?content:64)));
}
/** Keep the assistant usable above a keyboard in short windows, retaining status-bar clearance. */
export function assistantSheetHeight(content:number,header:number,viewport:number,top=0,keyboard=false){return sheetBodyHeight(content,header,viewport,top,keyboard?Math.min(.96,Math.max(.78,(header+52)/Math.max(1,viewport))):.52,keyboard?8:56);}
/** Reserve one scrollport for all group tabs. Short lists must not move the tab row. */
export function groupSheetHeight(header:number,viewport:number,top=0){
  return sheetBodyHeight(440,header,viewport,top,viewport<420?.78:.62,12);
}
export function fitAdaptiveSheets(page:object){schedules.get(page)?.();}
export function stopAdaptiveSheets(page:object){cleanups.get(page)?.();cleanups.delete(page);schedules.delete(page);}
export function installAdaptiveSheets(page:SheetPage,visible:()=>boolean=()=>true,stableInputs:readonly string[]=[]){
  if(schedules.has(page)||typeof wx.createSelectorQuery!=='function')return;
  // Only fixed-height inputs belong here. Auto-height fields still need layout measurements.
  const stable=new Set(stableInputs);
  const original=page.setData.bind(page);let queued=false,measuring=false,again=false,keyboard=0;
  const viewport=new EditorViewport();if(typeof wx.getWindowInfo==='function')viewport.measure(wx.getWindowInfo());
  const schedule=()=>{
    if(!schedules.has(page)||!visible())return;
    if(measuring){again=true;return;}if(queued)return;queued=true;
    wx.nextTick(()=>{
      queued=false;if(!schedules.has(page)||!visible())return;measuring=true;
      const keyboardAtQuery=page.data.aiKeyboardOpen;
      const query=wx.createSelectorQuery().in(page as WechatMiniprogram.Page.Instance<WechatMiniprogram.IAnyObject,WechatMiniprogram.IAnyObject>);
      if(typeof query.selectAll!=='function'){measuring=false;return;}
      query.selectAll('.sheet-measure').fields({size:true,dataset:true});
      query.selectAll('.sheet-header-fixed').fields({size:true,dataset:true});
      if(page.data.journalPicker||page.data.aiPagePreview)query.selectAll('.sheet-footer-fixed').fields({size:true,dataset:true});
      query.exec((rows:Measured[][])=>{
        measuring=false;if(!schedules.has(page)||!visible())return;
        if(keyboardAtQuery!==page.data.aiKeyboardOpen){again=false;schedule();return;}
        const bodies=rows?.[0]||[],headers=rows?.[1]||[];
        const window=wx.getWindowInfo();const heights={...(page.data.sheetHeights as Record<string,number>||{})};let changed=false;
        for(const body of bodies){const id=body.dataset?.sheetId;if(!id)continue;
          // Fixed chrome may include an action row after the scroll-view.
          const header=(headers.find(item=>item.dataset?.sheetId===id)?.height||72)
            +(rows?.[2]?.find(item=>item.dataset?.sheetId===id)?.height||0);
          // Some Android versions resize windowHeight for the keyboard, others overlay it.
          // Never subtract the keyboard twice, and include the body's safe-area padding.
          const typing=id==='journal0'&&page.data.aiKeyboardOpen===true;
          const visibleHeight=typing&&typeof page.data.aiAvailable==='number'
            ?page.data.aiAvailable+(window.statusBarHeight||0)+8:viewport.keyboardChanged(keyboard,window);
          const height=id==='socialSettings'&&page.data.group?groupSheetHeight(header,visibleHeight,window.statusBarHeight||0):
            id==='profilePortraits'?sheetBodyHeight(body.height,header,visibleHeight,Number(page.data.socialHeaderHeight)||72,.82,8):
            id==='community2'?sheetBodyHeight(body.height,header,visibleHeight,window.statusBarHeight||0,.78,12):
            typing?sheetBodyHeight(body.height,header,visibleHeight,window.statusBarHeight||0,.98,8):
            id==='journal0'&&page.data.aiCreation&&!keyboard?sheetBodyHeight(body.height,header,visibleHeight,window.statusBarHeight||0,.86,16):
            id==='journal0'?assistantSheetHeight(body.height,header,visibleHeight,window.statusBarHeight||0,keyboard>0):sheetBodyHeight(body.height,header,visibleHeight,window.statusBarHeight||0,id==='journal2'&&page.data.cropOpen?.82:visibleHeight<420?.62:.52,12);
          if(heights[id]!==height){heights[id]=height;changed=true;}
        }
        const finish=()=>{if(again){again=false;schedule();}};
        if(changed)original({sheetHeights:heights},()=>{
          const field=page.data.aiFocused;
          if(page.data.aiKeyboardOpen&&typeof field==='string'&&field&&schedules.has(page)){
            original({aiScroll:''},()=>{if(schedules.has(page)&&page.data.aiFocused===field)original({aiScroll:field});});
          }
          finish();
        });else finish();
      });
    });
  };
  schedules.set(page,schedule);
  const keyboardChanged=(event:{height:number})=>{keyboard=Math.max(0,event.height);schedule();};
  wx.onKeyboardHeightChange?.(keyboardChanged);
  cleanups.set(page,()=>wx.offKeyboardHeightChange?.(keyboardChanged));
  page.setData=(values,done)=>{
    const layoutChanged=Object.keys(values).some(key=>!stable.has(key)&&!Object.is(page.data[key],values[key]));
    original(values,()=>{done?.();if(layoutChanged)schedule();});
  };
  schedule();
}

/** Short modal windows use the full screen rather than reserving obscured navigation. */
export function modalBottomInset(height:number,bottom:number){return Number.isFinite(height)&&height<420?0:Math.max(0,Number.isFinite(bottom)?bottom:0);}
