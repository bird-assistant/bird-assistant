import {sessionRevision} from './community';
// One-shot handoffs carry only a local ID; original media stay in their existing stores.
let reviewId='',composeId='';
let profileHistory=false;
export function queueProfileHistory(value=true){profileHistory=value;}
export function takeProfileHistory(){const value=profileHistory;profileHistory=false;return value;}
export function queueObservationReview(id:string){reviewId=id;}
export function takeObservationReview(){const id=reviewId;reviewId='';return id;}
export function queuePostDraft(id:string){composeId=id;}
export function takePostDraft(){const id=composeId;composeId='';return id;}

let bookForward:{id:string;title:string;revision:number}|null=null;
export function queueBookForward(id:string,title:string){if(!/^book_[0-9a-f]{32}$/.test(id)||typeof title!=='string'||title.length>1000)throw Error('共享手帐信息无效。');bookForward={id,title,revision:sessionRevision()};}
export function takeBookForward(){const value=bookForward;bookForward=null;return value?.revision===sessionRevision()?value:null;}
