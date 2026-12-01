/** Stable names prevent a catalogue insertion/reorder from changing existing artwork. */
export const BADGE_ART:Record<string,string>={
  '初次记录':'0','五步足迹':'1','观鸟笔记家':'2','社区贡献者':'3','热心鸟友':'4','收藏家':'5',
  '三类辨识':'6','社区分享者':'7','地图引路人':'8','庭院常青':'9','每日一问':'10','三日不辍':'11','识鸟小达人':'12',rank:'progress'
};
for(const name of Object.keys(BADGE_ART))BADGE_ART[name]='/field/assets/badges/'+BADGE_ART[name]+'.png';
