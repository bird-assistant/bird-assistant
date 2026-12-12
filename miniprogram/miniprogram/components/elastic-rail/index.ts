import {clearElasticTabs,elasticTabStyle,moveElasticTab} from '../../services/elastic-tabs';
const shown=new WeakMap<object,{index:number,count:number}>();
Component({
  properties:{index:Number,count:Number},
  data:{position:''},
  lifetimes:{
    attached(){this.selectRail(true);},
    detached(){shown.delete(this);clearElasticTabs(this);}
  },
  pageLifetimes:{hide(){clearElasticTabs(this);}},
  observers:{'index,count'(){if(shown.has(this))this.selectRail(false);}},
  methods:{
    selectRail(reset:boolean){
      const n=Math.max(1,this.data.count),i=Math.max(0,Math.min(n-1,this.data.index));
      const prev=shown.get(this);
      if(reset||!prev||n!==prev.count){
        clearElasticTabs(this);
        this.setData({position:elasticTabStyle(i,i,n,true)});
      }else if(i!==prev.index)moveElasticTab(this,'position',prev.index,i,n);
      shown.set(this,{index:i,count:n});
    }
  }
});
