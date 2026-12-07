/** Actionable server states; a missing endpoint must not look like an empty bird result. */
export function finderFailure(error:unknown){
 const value=error as {statusCode?:number;code?:string};
 if(value?.statusCode===404)return '地图AI找鸟暂不可用。';
 if(value?.code==='NOT_CONFIGURED')return '地图AI找鸟暂不可用。';
 if(value?.statusCode===401||value?.statusCode===403)return '请到「我的」检查登录状态。';
 if(value?.statusCode===429)return '找鸟AI繁忙或额度已用完，请稍后重试。';
 if(value?.code==='FINDER_NO_SOURCES')return '未找到可靠公开来源，生成建议失败。';
 if(value?.code==='FINDER_OUTPUT')return '建议核验失败，请重试。';
 if(value?.code==='FINDER_TIME')return '请选择未来七天内的有效出发日期与时刻。';
 if(value?.code==='FINDER_PROTECTED')return '保护鸟种仅提供一般生境资料，不检索具体地点。';
 if(value?.code==='FINDER_CAPABILITY')return '找鸟AI服务不可用，请重试。';
 return '找鸟AI连接失败，请重试。';
}
