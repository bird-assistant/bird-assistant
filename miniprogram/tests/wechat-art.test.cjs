const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadCanvasImage}=require('../.test-build/services/canvas.js');

const root='https://api.auroraliu.cn:8080/journal-assets/v1/ui-0123456789abcdef/';
const canvas={createImage:()=>({set src(path){this.path=path;this.onload();}})};

test('journal export shares one download for built-in art and skips private paths',async t=>{
  const urls=[];
  global.wx={getImageInfo({src,success}){urls.push(src);success({path:'wxfile://tmp/texture'});}};
  t.after(()=>delete global.wx);
  const src=root+'journal/assets/textures/fiber.png';
  const images=await Promise.all([loadCanvasImage(canvas,src),loadCanvasImage(canvas,src)]);
  assert.deepEqual(images.map(image=>image.path),['wxfile://tmp/texture','wxfile://tmp/texture']);
  for(const file of ['wxfile://mine','/assets/icons/leaf.png',root+'journal/assets/textures/../private.png',
    'https://example.org/journal/assets/textures/fiber.png']){
    assert.equal((await loadCanvasImage(canvas,file)).path,file);
  }
  assert.deepEqual(urls,[src]);
});

test('a failed artwork download can be retried on the next export',async t=>{
  const src=root+'journal/assets/decorations/tape.png';
  global.wx={getImageInfo({fail}){fail(Error('offline'));}};
  t.after(()=>delete global.wx);
  await assert.rejects(loadCanvasImage(canvas,src),/offline/);
  wx.getImageInfo=({success})=>success({path:'wxfile://tmp/tape'});
  assert.equal((await loadCanvasImage(canvas,src)).path,'wxfile://tmp/tape');
});
