/** Stable names prevent a catalogue insertion/reorder from changing existing artwork. */
export const BADGE_ART:Record<string,string>={
  '初次记录':'0','五步足迹':'1','观鸟笔记家':'2','社区贡献者':'3','热心鸟友':'4','收藏家':'5',
  '三类辨识':'6','社区分享者':'7','地图引路人':'8','庭院常青':'9','每日一问':'10','三日不辍':'11','识鸟小达人':'12',rank:'progress'
};
for(const name of Object.keys(BADGE_ART))BADGE_ART[name]='/field/assets/badges/'+BADGE_ART[name]+'.png';
const newBirds:Record<string,string>={'初次记录':'mandarin-duck','五步足迹':'bar-headed-goose','观鸟笔记家':'great-spotted-woodpecker','社区贡献者':'red-crowned-crane','热心鸟友':'common-kingfisher','收藏家':'mute-swan','三类辨识':'peregrine-falcon','社区分享者':'common-tern','地图引路人':'black-faced-spoonbill','庭院常青':'little-egret'};
for(const name of Object.keys(newBirds))BADGE_ART[name]='/field/assets/badges-v2/'+newBirds[name]+'.png';
