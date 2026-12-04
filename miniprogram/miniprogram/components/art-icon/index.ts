import {renderedIconStyle} from '../../services/rendered-icons';
Component({properties:{kind:{type:String,value:'more'},size:{type:Number,value:20},tone:{type:String,value:'ink'}},data:{frame:renderedIconStyle('more')},observers:{kind(kind:string){this.setData({frame:renderedIconStyle(kind)});}}});
