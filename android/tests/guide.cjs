// Optional host-only equivalence test. Measures catalogue filtering and sorting,
// excluding DOM rendering, image loading, the Android bridge and the first run.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const assets = path.resolve(__dirname,'../.build/assets');
const birds = JSON.parse(fs.readFileSync(path.join(assets,'birds.json'),'utf8'));
const source = fs.readFileSync(path.join(assets,'app.js'),'utf8');
const start = source.indexOf('function results(){');
const end = source.indexOf(' return `<small>找到', start);
assert(start >= 0 && end > start);
const photo = source.split('\n').filter(l=>/^const (examples|fieldPhotos|birdPhoto)=/.test(l)||
    l.includes('fieldPhotos.set(')).join('\n');
assert(photo.includes('fieldPhotos.set('));
const results = source.slice(start,end)+'return list;}';
const current = new Function('birds',photo+'\nlet catalogue,search;'+results+
    'return q=>{search=q;return results()}')(birds);
const birdPhoto = new Function('birds',photo+'\nreturn birdPhoto')(birds);
assert.match(birdPhoto('Ardea cinerea'),/^guide-[0-9a-f]+\.jpg$/);
assert.equal(birdPhoto('Aix galericulata'),'mandarin-water.jpg');
// Reference ordering from the first Android pilot.
function original(query){
    const q=query.trim().toLowerCase();
    const list=[];
    for(let i=0;i<birds.length;i++){
        if(birds[i].slice(0,3).join(' ').toLowerCase().includes(q))list.push(i);
    }
    return list.sort((i,j)=>Number(birds[j][0]===q)-Number(birds[i][0]===q)||
        Number(!!birdPhoto(birds[j][1]))-Number(!!birdPhoto(birds[i][1]))||
        Number(/[一-龥]/.test(birds[j][0]))-Number(/[一-龥]/.test(birds[i][0])));
}
const queries=['','a','i','鸳','鸳鸯','鸟','鸭','翠','苍鹭','鸭科','duck','king','Aix','Aix galericulata','1','???',
    ...birds.filter((_,i)=>i%48===0).map(b=>b[0])];
for(const q of queries)assert.deepEqual(current(q),original(q),q);
console.log(queries.length,'ordered results matched');
function bench(search){
    const batches=[], terms=queries.slice(0,16);
    for(let i=0;i<100;i++){
        const start=performance.now();
        for(const q of terms)search(q);
        batches.push(performance.now()-start);
    }
    batches.sort((a,b)=>a-b);
    return ((batches[49]+batches[50])/2).toFixed(2);
}
console.log('Host median milliseconds per 16 warm queries, baseline/current',bench(original),bench(current));
