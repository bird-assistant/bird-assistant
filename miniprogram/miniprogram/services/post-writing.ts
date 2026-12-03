export const POST_WRITING_PURPOSES=['润色现有文字','写观鸟分享','整理鉴定求助'];
export interface PostWritingInput {title:string;body:string;instructions:string;purpose:number;image:string;includeImage:boolean;pictures?:Array<{id:string;path:string;label:string}>;}

/** Provider-neutral request preparation only; no model call or automatic publishing. */
export function postWritingBrief(input:PostWritingInput) {
  const purpose=POST_WRITING_PURPOSES[input.purpose]||POST_WRITING_PURPOSES[1];
  if(!input.title.trim()&&!input.body.trim()&&!input.instructions.trim())throw new Error('先写一点观察、疑问或写作要求，帮助保留你的原意。');
  if(input.purpose===0&&!input.title.trim()&&!input.body.trim())throw new Error('润色需要已有标题或正文，也可以切换为写观鸟分享。');
  const pictures=input.pictures||(input.includeImage&&input.image?[{id:'post-photo',path:input.image,label:'用户明确勾选的帖子照片'}]:[]);
  if(pictures.length>4)throw new Error('已选择 '+pictures.length+' 张照片，每次最多关联 4 张。请取消多余照片后再生成。');
  if(new Set(pictures.map(p=>p.id)).size!==pictures.length||pictures.some(p=>!p.path))throw new Error('所选照片已变化，请重新选择。');
  return {version:1,purpose,title:input.title,body:input.body,instructions:input.instructions.trim(),pictures,images:pictures.map(p=>p.path),evidenceMode:pictures.length?'selected_images':'text_only',rules:['只整理已有事实；未提到不等于未发生，不补写体色、喙形、飞行、停留时长、鸣叫或观察条件。','没有关联照片时不得声称看到了照片；有关联照片也不能从静态图推断经过、时间或声音。','保留可能、疑似、无法确认等不确定性，不把候选鸟种写成确认结果。','默认自然简洁，字数是上限；不为凑长度增加细节，不用诗句、华丽比喻或对仗标题。','返回待核对的标题与正文，由用户确认采用；不自动发布。']};
}
