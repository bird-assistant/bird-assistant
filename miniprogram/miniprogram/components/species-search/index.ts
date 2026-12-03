import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {speciesSearch} from '../../services/species-search';
const searches=new WeakMap<object,ReturnType<typeof speciesSearch>>();
const guideVisits=new WeakSet<object>();
Component({
  properties:{placeholder:{type:String,value:'输入中文名、英文名或学名'},selectedIds:{type:Array,value:[] as string[]},showGuide:{type:Boolean,value:false},inlineResults:{type:Boolean,value:false},compact:Boolean,maxResultsHeight:{type:Number,value:240},retainResultsOnHide:Boolean},
  data:{...themeData(),availableHeight:240,above:false,query:'',matches:[] as Array<{id:string;name?:string;english?:string;scientific?:string;chosen?:boolean}>,searching:false,searchError:'',searchMore:false,listHeight:220},
  observers:{maxResultsHeight(){this.resizeResults();}},
  lifetimes:{attached(){bindTheme(this);searches.set(this,speciesSearch(state=>{if(searches.has(this))this.setData({...state,listHeight:Math.min(this.data.availableHeight,Math.max(54,state.matches.length*54+(state.searchMore||state.searchError?42:0))),matches:state.matches.map(row=>({...row,chosen:(this.data.selectedIds as string[]).includes(row.id)}))});}));this.resizeResults();},detached(){unbindTheme(this);const query=searches.get(this);searches.delete(this);query?.close();}},
  pageLifetimes:{
    hide(){if(!this.data.retainResultsOnHide&&!guideVisits.has(this))searches.get(this)?.close();},
    show(){guideVisits.delete(this);},
    resize(){this.resizeResults();}
  },
  methods:{
    resizeResults(){const height=wx.getWindowInfo().windowHeight,cap=Math.max(54,Math.min(240,Number(this.data.maxResultsHeight)||240));this.setData({availableHeight:cap,listHeight:Math.min(cap,Math.max(54,this.data.matches.length*54))});
      if(typeof wx.createSelectorQuery==='function')wx.createSelectorQuery().in(this).select('.search-field').boundingClientRect(rect=>{
        if(!searches.has(this))return;const box=rect as WechatMiniprogram.BoundingClientRectCallbackResult;if(!box)return;
        const below=height-box.bottom-66,above=box.top-100,up=below<120&&above>below;
        const available=Math.max(54,Math.min(cap,Math.floor(up?above:below)));this.setData({above:this.data.inlineResults?false:up,availableHeight:available,listHeight:Math.min(available,Math.max(54,this.data.matches.length*54+(this.data.searchMore||this.data.searchError?42:0)))});
      }).exec();},
    input(event:WechatMiniprogram.CustomEvent<{value:string}>){this.setData({query:event.detail.value});this.resizeResults();searches.get(this)?.input(event.detail.value);},
    search(){void searches.get(this)?.search(this.data.query);},
    more(){void searches.get(this)?.more();},
    clear(){this.setData({query:''});searches.get(this)?.close();},
    close(){searches.get(this)?.close();wx.hideKeyboard?.({fail:()=>{}});},
    openGuide(event:WechatMiniprogram.TouchEvent){
      const id=event.currentTarget.dataset.id;
      if(!this.data.showGuide||guideVisits.has(this)||!this.data.matches.some(bird=>bird.id===id))return;
      guideVisits.add(this);
      wx.navigateTo({
        url:'/field/hub/index?screen=species&id='+encodeURIComponent(id),
        fail:()=>{
          guideVisits.delete(this);
          wx.showToast({title:'鸟种资料暂时无法打开',icon:'none'});
        }
      });
    },
    select(event:WechatMiniprogram.TouchEvent){const id=String(event.currentTarget.dataset.id);if((this.data.selectedIds as string[]).includes(id))return;
      const row=this.data.matches.find(item=>item.id===id);if(!row)return;
      this.triggerEvent('select',{id:row.id,name:row.name||row.english||row.scientific||'',scientific:row.scientific||''});this.clear();wx.hideKeyboard?.({fail:()=>{}});}
  }
});
