const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {build,fresh}=require('./helpers/received-books.cjs');
const read=p=>readFileSync('miniprogram/'+p,'utf8');
const css=p=>read(p+'/index.wxss').replace(/\s+/g,' ');
const {mapPalette}=build('services/map-style');
const rgb=h=>Array.from(Buffer.from(h.slice(1),'hex'));
function blend(hex,base){
  const channels=rgb(hex),a=(channels[3]??255)/255;
  return rgb(base).map((v,i)=>Math.round(v*(1-a)+channels[i]*a));
}
function luminance(c){
  return (typeof c==='string'?rgb(c):c).slice(0,3).reduce((sum,v,i)=>{
    const x=v/255;
    return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  },.05);
}
function contrast(a,b,min=4.5){
  const ratio=luminance(a)/luminance(b),actual=Math.max(ratio,1/ratio);
  assert.ok(actual>=min,JSON.stringify({a,b,actual,min}));
}
function night(){
  const prev=global.wx;
  try{
    global.wx={getStorageSync:()=> 'dark'};
    const {uiThemeClass,uiThemeStyle}=fresh('services/theme').themeData();
    assert.match(uiThemeClass,/\bui-dark\b/);
    return Object.fromEntries([...uiThemeStyle.matchAll(/--ui-([\w-]+):(#[\da-f]{6});/gi)].map(m=>[m[1],m[2]]));
  }finally{global.wx=prev;}
}

test('the map key matches the actual marker palette in both themes',()=>{
  const field=css('travel/components/field-map');
  for(const [name,fill] of [['legend-dot','publicFill'],['legend-private','privateFill']]){
    for(const theme of ['dark','light']){
      const marker=mapPalette(theme)[fill];
      assert.ok(field.includes((theme==='dark'?'.ui-dark ':'')+'.'+name+'{background:'+marker)||
        (theme==='light'&&field.match(new RegExp('\\.'+name+'\\{[^}]*background:'+marker))));
      contrast(marker,theme==='dark'?night().surface:'#ffffff',3);
      contrast(marker,mapPalette(theme).count);
    }
  }
});
test('dark control edges, selected text, radios and metadata remain distinct',()=>{
  const t=night();
  contrast(t.ink,t.control);
  contrast(t.muted,t.surface);
  contrast(t.muted,t['sheet-header']);
  contrast(t.ink,t.selection);
  contrast(t['accent-ink'],t.accent);
  contrast(t.accent,t.control);
  for(const bg of [t.surface,t.control])contrast(t['control-border'],bg,3);
  const field=css('travel/components/field-map'),sheet=css('components/choice-sheet');
  assert.match(field,/\.field\.ui-dark \.filter-control,[^{}]+\{background:var\(--ui-control\)/);
  assert.match(sheet,/\.choice-panel\.ui-dark \.choice-radio-dot,[^{]+\{background:var\(--ui-accent\)/);
  assert.equal((read('travel/components/field-map/index.wxml').match(/filter-active[^>]*data-field="origin"/g)||[]).length,2);
});
test('all four occurrence ranges remain legible after polygon alpha is applied',()=>{
  const finder=css('travel/components/bird-finder');
  assert.match(finder,/\.finder\.ui-dark \.density-swatch\{color:#fff;/);
  assert.match(finder,/\.density-four\{[^}]*color:#102219/);
  for(const theme of ['light','dark']){
    const dark=theme==='dark';
    mapPalette(theme).density.forEach((fill,i)=>{
      contrast(dark?'#ffffff':i===3?'#102219':'#183f2b',blend(fill,dark?night().surface:'#fffef9'));
    });
  }
});
test('the map switch owns the first scroll anchor only when present',()=>{
  const markup=read('components/choice-sheet/index.wxml');
  assert.match(markup,/wx:if="{{toggleVisible}}" id="choice-0" class="component-button choice-toggle"/);
  assert.ok(markup.includes("choice-{{toggleVisible && index === 0 ? 'first' : index}}"));
  assert.ok(markup.includes('scroll-into-view="choice-{{selected}}"'));
});
test('dark selection styling is scoped to moving rails and editor controls',()=>{
  const editor=read('journal/editor/base.wxss');
  assert.match(editor,/\.ui-dark \.lock-options>button\.active,\.ui-dark \.paper-options>button\.active\{background:var\(--ui-accent\)!important/);
  assert.match(read('app.wxss'),/\.ui-dark \.glide-track\.glide-track\{[^}]*--rail-bg:var\(--ui-selection\)/);
  assert.match(css('components/elastic-rail'),/var\(--ui-rail-shadow,/);
  for(const folder of ['pages/profile','travel/components/bird-finder','travel/components/map-inspector']){
    assert.ok(css(folder).includes('--rail-bg:var(--ui-selection)'),folder);
  }
});
