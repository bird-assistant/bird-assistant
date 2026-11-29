const {test}=require('node:test');
const assert=require('node:assert/strict');
const {atlasView}=require('../.test-build/field/services/recorded-atlas.js');

const birds=[
  ['tree','麻雀','Eurasian Tree Sparrow','Passer montanus','Passeriformes','Passeridae'],
  ['house','家麻雀','House Sparrow','Passer domesticus','Passeriformes','Passeridae'],
  ['duck','绿头鸭','Mallard','Anas platyrhynchos','Anseriformes','Anatidae'],
].map(([id,name,english,scientific,order,family])=>({id,name,english,scientific,order,family,records:2,credit:'',license:''}));

test('the catalogue indexes orders and expands only the selected family with distinct genus counts',()=>{
  const view=atlasView(birds,'catalogue',[],'','Passeridae',1);
  assert.deepEqual(view.groups.map(order=>order.count),[2,1]);
  assert.equal(view.groups[0].families[0].label,'雀科');
  assert.equal(view.groups[0].families[0].genera,1);
  assert.deepEqual(view.groups[0].families[0].rows.map(bird=>bird.id),['tree']);
  assert.equal(view.groups[0].families[0].more,true);
  assert.deepEqual(atlasView(birds,'catalogue',[],'','',30).groups[1].families[0].rows,[]);
});

test('search and local shelves can only return members of the recorded catalogue',()=>{
  for(const query of ['绿头','mallard',' ANAS ','鸭科']){
    const view=atlasView(birds,'catalogue',[],query,'',30);
    assert.deepEqual(view.groups[0].families[0].rows.map(bird=>bird.id),['duck']);
  }
  for(const shelf of ['recent','saved']){
    const view=atlasView(birds,shelf,['withdrawn','house','duck'],'','',30);
    assert.deepEqual(view.groups[0].families[0].rows.map(bird=>bird.id),['house','duck']);
    assert.equal(atlasView([],shelf,['withdrawn'],'','',30).matches,0);
  }
});
