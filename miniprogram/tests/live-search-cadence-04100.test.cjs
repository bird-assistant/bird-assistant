const {test}=require('node:test');
const assert=require('node:assert/strict');
const {LiveSampling}=require('../.test-build/services/live-sampling.js');

test('empty scenes and lost-only predictions keep searching instead of becoming a stable target',()=>{
 for(const targets of [[],[{id:1,appearance:'lost'}]]){
  const sampling=new LiveSampling();for(let n=0;n<12;n++)sampling.feedback(targets);
  assert.equal(sampling.interval('wait',200),1800);assert.equal(sampling.interval('quick',200),1000);
 }
});

test('a stable visible target still saves work, and a real loss immediately restores search cadence',()=>{
 const sampling=new LiveSampling(),target={id:1,appearance:'confirmed'};
 for(let n=0;n<6;n++)sampling.feedback([target]);assert.equal(sampling.interval('wait',200),4000);
 sampling.feedback([{...target,appearance:'lost'}]);assert.equal(sampling.interval('wait',200),1800);
 for(let n=0;n<6;n++)sampling.feedback([target]);assert.equal(sampling.interval('quick',200),1600);
 sampling.feedback([]);assert.equal(sampling.interval('quick',200),1000);
});

test('a replacement target must become stable independently of the previous identity',()=>{
 const sampling=new LiveSampling();for(let n=0;n<6;n++)sampling.feedback([{id:1,appearance:'confirmed'}]);
 sampling.feedback([{id:2,appearance:'confirmed'}]);assert.equal(sampling.interval('wait',200),1800);
});
