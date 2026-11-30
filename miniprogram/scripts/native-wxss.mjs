/** WeChat isolated components reject element, ID and attribute selectors even when web CSS accepts them. */
export function assertNativeWxss(source,path='component.wxss'){
  const blocks=[];
  for(const match of source.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]*)[{}]/g)){
    if(match[0].endsWith('}')){blocks.pop();continue;}
    const selector=match[1].trim();
    if(!selector)continue;
    const keyframe=blocks.at(-1)==='keyframes',atRule=selector.startsWith('@');
    const valid=keyframe?selector.split(',').every(part=>/^(?:from|to|\d+(?:\.\d+)?%)$/.test(part.trim())):atRule||selector.split(',').every(part=>{
      if(/[#[\]]/.test(part))return false;
      const rest=part.replace(/\.[a-zA-Z_][\w-]*/g,'').replace(/::?[\w-]+(?:\([^)]*\))?/g,'').replace(/[\s>+~]/g,'');
      return !rest;
    });
    if(!valid)throw new Error('Unsupported native component selector in '+path+': '+selector);
    blocks.push(/^@(?:-webkit-)?keyframes\s/.test(selector)?'keyframes':'rule');
  }
}
