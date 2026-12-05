import {themeData,bindTheme,unbindTheme} from '../../services/theme';
import {forumBook} from '../../services/forum';
import {navigate} from '../../services/navigation';
Component({properties:{book:{type:Object,value:null}},data:{...themeData()},lifetimes:{attached(){bindTheme(this);},detached(){unbindTheme(this);}},methods:{open(){const b=forumBook(this.data.book);if(b&&(b.available||b.loginRequired))navigate({url:'/journal/received/index?remote='+b.id});}}});
