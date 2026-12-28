// Host check of the actual bundled catalogue. Browser interaction is covered
// separately in offline_guide.py and navigation_motion.py.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const assets = path.resolve(__dirname, '../.build/assets');
const read = name => fs.readFileSync(path.join(assets, name), 'utf8');
const birds = JSON.parse(read('birds.json'));
const kit = new Function(read('field-kit.js') + '\nreturn FieldKit')();
const index = new Function('birds','document', read('field-pages.js') + '\nreturn BirdIndex')(birds,{addEventListener(){}});
const all = index.all();
const labels = new Map(all.map(b => [b.id, [b.name, b.english, b.scientific,
    b.order, kit.orderName(b.order), b.family, kit.familyName(b.family)].join(' ').toLowerCase()]));
assert.equal(labels.size, birds.length);
assert.equal(index.find('Ardea cinerea').name, '苍鹭');
assert.equal(index.find('鸳鸯').scientific, 'Aix galericulata');
assert.equal(kit.familyName('Anatidae'), '鸭科');
const catalogue = (q, family='', count=40) => kit.atlasView(all,'catalogue',[],q,family,count);
const tree = catalogue('');
assert.equal(tree.total, birds.length);
assert.equal(tree.matches, birds.length);
assert.equal(tree.flat,false);
assert.equal(tree.familyCount, new Set(birds.map(row=>row[3]).filter(Boolean)).size);
const size = rows => rows.reduce((n,g) => n+g.count,0);
assert.equal(size(tree.groups), all.length);
for(const g of tree.groups){
    assert.equal(g.count,size(g.families));
    assert.ok(g.families.every(f=>!f.rows.length && !f.open));
}
const opened = catalogue('', 'Anatidae', 3).groups.flatMap(g=>g.families).filter(f=>f.open);
assert.equal(opened.length,1);
assert.ok(opened[0].more);
assert.deepEqual(opened[0].rows.map(b=>b.id),all.filter(b=>b.family==='Anatidae').slice(0,3).map(b=>b.id));
const tests = ['a','i','鸳','鸳鸯','鸟','鸭','翠','苍鹭','鸭科','duck','king','Aix','Aix galericulata',
    '  ANATIDAE  ','雁形目','1','???',...birds.filter((_,i)=>i%48===0).map(b=>b[0])];
for(const q of tests){
    const expected = all.filter(b=>labels.get(b.id).includes(q.trim().toLowerCase())).map(b=>b.id);
    const v = catalogue(q);
    assert.equal(v.matches, expected.length,q);
    const result = v.groups[0].families[0];
    assert.deepEqual(result.rows.map(b=>b.id),expected.slice(0,40),q);
    assert.equal(result.more,expected.length>40,q);
    assert.deepEqual(catalogue(q,'',all.length).groups[0].families[0].rows.map(b=>b.id),expected,q);
}
for(const shelf of ['saved','recent']){
    const ids = ['鸳鸯','苍鹭','普通翠鸟'].map(name=>index.find(name).id);
    const v=kit.atlasView(all,shelf,['removed',...ids],'','',40);
    assert.deepEqual(v.groups[0].families[0].rows.map(b=>b.id),ids);
}
console.log(all.length,'birds,',tree.familyCount,'families,',tests.length,
    'ordered searches, family expansion, pagination, bookmarks and history passed');
