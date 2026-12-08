export type AssistGoal={task:'polish'|'concise'|'story'|'bilingual';maxBodyChars:number;keepTypography:boolean};
export const assistGoalChoices=[
 {id:'custom',label:'自定要求',detail:'沿用下方自己的调整要求。',limit:240},
 {id:'polish',label:'保留原意润色',detail:'整理语句，不补写观察事实。',limit:240},
 {id:'concise',label:'精简观察记录',detail:'压缩重复表达，保留待确认信息。',limit:120},
 {id:'story',label:'连贯图文叙述',detail:'整理前后顺序，不合并不同经历。',limit:400},
 {id:'bilingual',label:'中英对照',detail:'整理成中英两段，仍需核对译文。',limit:400}
];
export const assistLengthChoices=[120,240,400,600];
export function validAssistGoal(value:any):value is AssistGoal{return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3&&Object.keys(value).every(k=>['task','maxBodyChars','keepTypography'].includes(k))&&assistGoalChoices.some(g=>g.id!=='custom'&&g.id===value.task)&&assistLengthChoices.includes(value.maxBodyChars)&&typeof value.keepTypography==='boolean';}
export function assistGoalInstructions(goal:AssistGoal){return (assistGoalChoices.find(g=>g.id===goal.task)?.detail||'整理所选文字。')+'保留原意与不确定性，不添加没有提供的鸟种、时间、地点、天气或经历。'+(goal.task==='bilingual'?'正文包含中文与英文对照，保留相同的事实限定。':'保持原文语言。');}
export function assistGoalSummary(goal:AssistGoal){return assistGoalChoices.find(g=>g.id===goal.task)!.label+'；每段正文最多'+goal.maxBodyChars+'字（含中英、标点与换行）；'+(goal.keepTypography?'保留字体与字号':'可在所选范围内建议字体与字号，仍需预览');}
