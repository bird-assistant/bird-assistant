/** Actionable server states; a missing endpoint must not look like an empty bird result. */
export function finderFailure(error:unknown){
 const value=error as {statusCode?:number;code?:string};
 if(value?.statusCode===404)return '当前服务尚未提供地图AI找鸟，可继续查看公开记录与记录分布。';
 if(value?.code==='NOT_CONFIGURED')return '找鸟AI服务尚未配置，可继续查看公开记录与记录分布。';
 if(value?.statusCode===401||value?.statusCode===403)return '请到「我的」检查登录状态；公开记录与记录分布仍可使用。';
 if(value?.statusCode===429)return '找鸟AI正忙或本小时额度已用完，请稍后重试。';
 if(value?.code==='PROVIDER_AUTH'||value?.code==='MODEL_UNAVAILABLE')return '联网检索的模型或授权尚未就绪，请维护者核对业务空间和模型权限。';
 if(value?.code==='PROVIDER_INPUT')return '检索服务未接受查询参数，请维护者核对模型和搜索选项。';
 if(value?.code==='TIMEOUT'||value?.statusCode===504)return '联网检索超时，公开记录仍可查看。请稍后再试。';
 if(value?.code==='FINDER_NO_SOURCES')return '这次没有取得可核验的公开来源，未生成找鸟建议。可重试或查看记录分布。';
 if(value?.code==='FINDER_OUTPUT')return '这次地点或引用未通过核验，未展示不可靠建议。请重试。';
 if(value?.code==='FINDER_FRESHNESS')return '当前服务尚不支持近30天网页筛选。可切回综合资料查询，或等待服务更新。';
 if(value?.code==='FINDER_TIME')return '请选择未来七天内的有效出发日期与时刻。';
 if(value?.code==='FINDER_PROTECTED')return '保护鸟种仅提供一般生境资料，不检索具体地点。';
 if(value?.code==='FINDER_CAPABILITY')return '找鸟AI服务状态暂不能核验，可重试或查看公开记录。';
 return '找鸟AI连接或检索未完成，可重试；公开记录与记录分布仍可使用。';
}
