const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {build,environment,host,fresh}=require('./helpers/received-books.cjs');
const {mapPalette}=build('services/map-style');
const {finderAreaPalette}=build('travel/services/finder-areas');
const read=path=>readFileSync('miniprogram/'+path,'utf8');

function darkTokens(){
  const {store}=environment();
  store.set('bird-assistant.theme.v1','dark');
  return Object.fromEntries([...fresh('services/theme').themeData().uiThemeStyle.matchAll(/--ui-([\w-]+):([^;]+);/g)].map(m=>[m[1],m[2]]));
}
function contrast(a,b){
  const lum=hex=>Array.from(Buffer.from(hex.slice(1),'hex')).reduce((sum,v,i)=>{
    const c=v/255;
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  },.05);
  const ratio=lum(a)/lum(b);
  return Math.max(ratio,1/ratio);
}
test('dark moving tabs keep legible labels on the strip and throughout a stretch',()=>{
  const t=darkTokens();
  const rim=t['rail-shadow'].match(/#[0-9a-f]{6}/i)[0];
  assert.ok(contrast(t.selection,t.track)>=3);
  for(const bg of [t.track,t.selection]){
    assert.ok(contrast(t.ink,bg)>=4.5);
    assert.ok(contrast(rim,bg)>=3);
  }
  assert.match(read('journal/assistant/index.wxss'),/--rail-bg:var\(--ui-selection,var\(--ui-soft,/);
  assert.match(read('field/social/index.wxss'),/\.direct-indicator\{background:var\(--ui-selection\);box-shadow:var\(--ui-rail-shadow\)/);
});
test('applied dark filters have a distinct face, dark glyphs and a visible source badge',()=>{
  const t=darkTokens(),s=read('travel/components/field-map/index.wxss');
  assert.ok(contrast(t.accent,t.control)>=3);
  assert.ok(contrast(t['accent-ink'],t.accent)>=4.5);
  assert.match(s,/\.field\.ui-dark \.filter-active\{background:var\(--ui-accent\);color:var\(--ui-accent-ink\);[^}]*--ui-art-filter:brightness\(0\)/);
  assert.match(s,/\.filter-active \.scope-symbol\{filter:var\(--ui-art-filter\)/);
  assert.match(s,/\.field\.ui-dark \.filter-badge\{background:var\(--ui-accent-ink\)/);
  assert.doesNotMatch(s,/\.field\.ui-dark \.record-focused::after\{[^}]*inset 3px/);
  assert.match(s,/\.field\.ui-dark \.record-focused\{[^}]*linear-gradient\(90deg,transparent,[^}]*transparent\);border-radius:0;box-shadow:none/);
  assert.match(s,/\.field \.record-focused \.record-main\{padding-left:9px/);
  assert.match(read('travel/components/field-map/index.wxml'),/filters-toggle [^"]*!filtersExpanded && \(period \|\| scope \|\| origin\)/);
  assert.match(read('field/picker/index.wxss'),/\.location-picker\.ui-dark \.picker-actions>\.picker-confirm\[disabled\]\{background:var\(--ui-soft\)/);
});
test('sighting pulses follow the accepted map layer, including rejected styles and private locations',t=>{
  environment();
  const page=host('travel/components/field-map',true);
  Object.assign(page.data,{_visible:true,uiTheme:'dark',selected:[{id:'own',visibility:'private'}],mapStyle:{subkey:'fixture',light:1,dark:7}});
  t.after(()=>page.stopMapRipple());
  const event={detail:{ability:'layer-style'}};
  function check(theme){
    const palette=mapPalette(theme);
    for(const [id,expected] of [['own',palette.privateRipple],['shared',palette.ripple]]){
      page.startMapRipple({id,latitude:39.95,longitude:116.3});
      assert.equal(page.data.circles[0].color,expected);
      assert.ok(contrast(expected,theme==='light'?'#fafbf5':'#14261e')>=3);
    }
  }
  check('light');
  page.mapStyleSucceeded(event);
  check('dark');
  page.mapStyleFailed(event);
  assert.equal(page.data.circles.length,0);
  page.mapStyleSucceeded(event);
  check('light');
});
test('changing the underlying map repaints finder outlines without changing the count key or the plotted places',()=>{
  environment();
  global.wx.canIUse=()=>true;
  const finder=host('travel/components/bird-finder',true);
  let draw;
  finder.triggerEvent=(name,value)=>{if(name==='change')draw=value;};
  Object.assign(finder.data,{uiTheme:'dark',rows:[{id:'test',name:'鸳鸯',places:[{km:1,records:3,displayLocation:{latitude:39.92,longitude:116.4}}]}],advice:[{id:'a',name:'示例',latitude:39.92,longitude:116.4,mapped:true}],candidateAreasVisible:true});
  let points;
  for(const darkMap of [false,true,false]){
    const layer=darkMap?'dark':'light',ink=mapPalette(layer),key=mapPalette('dark');
    Object.assign(finder.data,{darkMap,mode:'records',selected:'39.92,116.4'});
    finder.project();
    assert.equal(draw.circles[0].color,ink.ripple+'BD');
    assert.equal(draw.markers[0].callout.bgColor,key.publicFill);
    finder.data.mode='density';finder.project();
    assert.equal(draw.polygons[0].strokeColor,ink.densityStroke);
    assert.equal(draw.polygons[0].fillColor,key.density[1]);
    assert.deepEqual(finder.data.densityFills,key.density);
    points??=draw.polygons[0].points;
    assert.deepEqual(draw.polygons[0].points,points);
    finder.data.mode='ai';finder.data.selected='a';finder.project();
    assert.equal(draw.polygons[0].strokeColor,finderAreaPalette(layer).selected);
    assert.equal(draw.polygons[0].fillColor,finder.data.candidateFills[0]);
    global.wx.canIUse=()=>false;
    finder.project();
    assert.equal(draw.circles[0].color,finderAreaPalette(layer).selected);
    global.wx.canIUse=()=>true;
  }
  assert.match(read('travel/components/field-map/index.wxml'),/dark-map="{{mapStyleDark}}"/);
});
