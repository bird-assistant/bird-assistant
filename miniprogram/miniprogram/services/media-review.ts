export function mediaReviewLayout(width:number,height:number){
  const split=width>=760&&height>=380;
  return {mediaSplit:split,mediaPaneHeight:Math.max(0,height),mediaMainWidth:split?Math.round(width>=1000?width*2/3:width/2):width};
}
export function audioTime(value:number){const seconds=Math.max(0,Math.floor(Number.isFinite(value)?value:0));return Math.floor(seconds/60).toString().padStart(2,'0')+':'+(seconds%60).toString().padStart(2,'0');}
