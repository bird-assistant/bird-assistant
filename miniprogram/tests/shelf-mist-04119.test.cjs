const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {paperSharePose,paperCloudBounds}=require('../.test-build/services/paper-gesture.js');
const template=readFileSync('miniprogram/pages/journal/index.wxml','utf8');
function alpha(part){
  const element=template.split('<view ').find(node=>node.split('>')[0].includes('class="'+part));
  const exp=element?.split('opacity:{{')[1]?.split('}}')[0];
  assert.ok(exp,part+' must have an opacity binding');
  return new Function('paperFog','return ('+exp+')');
}
test('shelf underlay and links follow the live drag through the midpoint in either direction',()=>{
  const mist=alpha('library-mist'),links=alpha('library-shelf-links'),title=alpha('library-heading');
  const b=paperCloudBounds(85,148,191,217),values=[];
  for(let i=0;i<=200;i++){
    const f=paperSharePose(i/1000,217+320*.6,240,320,b.top,b.bottom).fog;
    assert.equal(mist(f),f);
    assert.equal(links(f),title(f));
    if(values.length)assert.ok(Math.abs(values.at(-1)-mist(f))<.03);
    values.push(mist(f));
  }
  assert.equal(values[0],0);assert.equal(values.at(-1),1);
  for(const f of values.reverse()){
    assert.equal(mist(f),f);
    assert.equal(links(f),Math.max(0,1-f*2));
  }
  assert.equal(mist(undefined),0);
});
