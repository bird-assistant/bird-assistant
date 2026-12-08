# 0.4.91找鸟依据与近期网页合同

保留既有登录、保护物种、配额、并发2、粗化中心、天气／历史／公共地点及人工地点采用。未部署生产、未改环境变量或用户数据。旧版接口说明保留为历史：[BIRD-FINDER-20261203](BIRD-FINDER-20261203.md)。

## 输入／能力

`GET /api/v1/map/find-birds-capabilities`仍为只读、需登录、no-store。新增`sourceFreshness:1`与`evidenceLedger:1`，其他v1能力保留。

`POST /api/v1/map/find-birds`新增可选`sourceWindow:"all"|"recent30"`，默认all。原有version、中心、日期时刻、半径、speciesIds与forceRefresh保持边界；未知值422且不调用提供方。旧客户端可继续省略sourceWindow。

all沿用DashScope原生`search_strategy:"max"`，不带freshness；recent30用`"turbo"`＋`freshness:30`。官方文档只为turbo说明freshness生效：<https://help.aliyun.com/en/model-studio/web-search>。强制检索与真实来源回执保留，禁止重定向，45秒及180000字节响应上限保留；结构化依据使输出上限由2600增加至4000token，小时配额／并发不变。真实费用与质量仍需提供方验收。

## 逐条依据

提供方每候选可附evidence数组，缺省空，最多3条。每条：kind为habitat／season／local-record／access；text非空、去首尾空白、最多180字符；speciesIds最多5且必须属于该候选明确关联的本次目标，除access外不能为空；sourceIndices为1–100中的整数（非bool），最多3个且不重复，必须属于该候选的实际检索来源。候选父引用最多5个且不重复。

响应将每条变为应用生成id、kind、text、speciesIds和sourceIds，不接受模型URL／坐标。引用归属结构合法不能验证网页是否支持这句话；UI须明确AI整理、核对原文／鸟况，并显示未提供的生境／季节／本地记录覆盖。一般生境不是本地出现证明，引用不是校准概率。

## 时效与缓存

响应回显sourceWindow；实际上游检索完成时写generatedAt及各来源retrievedAt。publishedAt保持null：不从URL、模型文字或检索时钟推断发表／目击日期。近期网页可能转载旧记录，不等于近期目击。

账户隔离的120秒结果缓存把sourceWindow纳入键，复用时保持原generatedAt／retrievedAt；forceRefresh、保护物种检查、配额及范围校验保留。客户端近期请求必须取得匹配回执；旧服务只兼容默认模式，不能静默退回综合检索。网页保守去重计数不代表独立来源。

## 就绪与验证

新增`miniprogram/scripts/service-readiness.mjs`：8项固定生产域名、有界只读GET；需要认证或能力兼容都不代表实际操作成功，不输出token／账号／原始响应。`node miniprogram/scripts/finder-http.mjs`从团队根目录运行真实回环HTTP＋实际编译客户端，使用受控模型／天气，不访问外部提供方。后台CI已纳入。

本轮新后台920通过、57跳过、88.01%覆盖，新增19个Finder用例；双方客户端分别1583／1585完整检查。真实DashScope证据质量、当前本地鸟况、实际托管、真机／两设备、合并及Upload仍单独待验；公开探测不可达不是生产故障证明。
