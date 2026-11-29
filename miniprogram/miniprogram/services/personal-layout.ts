/** Measured available windows, independent of device or fold marketing names. */
export function personalLayout(width:number,height:number){
  width=Number.isFinite(width)?Math.max(0,width):390;height=Number.isFinite(height)?Math.max(0,height):650;
  const split=width>=760&&height>=380;
  return {personalSplit:split,personalShort:height<380,personalHeight:height,personalRailWidth:split?Math.round(width>=1000?width/3:width*.36):width};
}
export function messageClock(value:unknown){if(typeof value!=='string')return '';const stamp=Date.parse(value);return Number.isFinite(stamp)?new Date(stamp+8*3600000).toISOString().slice(11,16):'';}
