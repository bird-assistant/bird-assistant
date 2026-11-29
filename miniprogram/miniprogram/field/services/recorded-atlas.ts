import {GuideSummary} from '../../services/guide-shelf';
import {picture} from '../../services/field-guide';

export interface AtlasBird extends GuideSummary {
  order:string; records:number; credit:string; license:string;
}

const orders:Record<string,string> = {
  Anseriformes:'雁形目', Galliformes:'鸡形目', Passeriformes:'雀形目', Columbiformes:'鸽形目',
  Charadriiformes:'鸻形目', Pelecaniformes:'鹈形目', Piciformes:'啄木鸟目', Accipitriformes:'鹰形目',
  Falconiformes:'隼形目', Strigiformes:'鸮形目', Coraciiformes:'佛法僧目', Apodiformes:'雨燕目',
  Cuculiformes:'鹃形目', Gruiformes:'鹤形目', Psittaciformes:'鹦形目', Ciconiiformes:'鹳形目',
  Podicipediformes:'鸊鷉目', Suliformes:'鲣鸟目', Caprimulgiformes:'夜鹰目', Bucerotiformes:'犀鸟目',
  Gaviiformes:'潜鸟目', Phoenicopteriformes:'红鹳目', Pterocliformes:'沙鸡目', Trogoniformes:'咬鹃目', Podargiformes:'蟆口鸱目',
};
const families:Record<string,string> = {
  Anatidae:'鸭科', Phasianidae:'雉科', Ardeidae:'鹭科', Columbidae:'鸠鸽科', Corvidae:'鸦科',
  Passeridae:'雀科', Paridae:'山雀科', Laridae:'鸥科', Alcedinidae:'翠鸟科', Picidae:'啄木鸟科',
  Muscicapidae:'鹟科', Turdidae:'鸫科', Pycnonotidae:'鹎科', Hirundinidae:'燕科',
  Accipitridae:'鹰科', Falconidae:'隼科', Strigidae:'鸱鸮科', Tytonidae:'草鸮科',
  Fringillidae:'燕雀科', Emberizidae:'鹀科', Motacillidae:'鹡鸰科', Rallidae:'秧鸡科',
  Scolopacidae:'鹬科', Charadriidae:'鸻科', Gruidae:'鹤科', Sturnidae:'椋鸟科',
  Alaudidae:'百灵科', Laniidae:'伯劳科', Apodidae:'雨燕科', Cuculidae:'杜鹃科',
  Phylloscopidae:'柳莺科', Zosteropidae:'绣眼鸟科', Aegithalidae:'长尾山雀科',
  Acrocephalidae:'苇莺科', Aegithinidae:'雀鹎科', Alcidae:'海雀科', Artamidae:'燕鵙科',
  Bombycillidae:'太平鸟科', Bucerotidae:'犀鸟科', Cacatuidae:'凤头鹦鹉科', Campephagidae:'山椒鸟科',
  Caprimulgidae:'夜鹰科', Certhiidae:'旋木雀科', Cettiidae:'树莺科', Chloropseidae:'叶鹎科',
  Ciconiidae:'鹳科', Cinclidae:'河乌科', Cisticolidae:'扇尾莺科', Coraciidae:'佛法僧科',
  Dicaeidae:'啄花鸟科', Dicruridae:'卷尾科', Elachuridae:'丽星鹩鹛科', Estrildidae:'梅花雀科',
  Eurylaimidae:'阔嘴鸟科', Fregatidae:'军舰鸟科', Gaviidae:'潜鸟科', Glareolidae:'燕鸻科',
  Haematopodidae:'蛎鹬科', Hemiprocnidae:'凤头雨燕科', Ibidorhynchidae:'鹮嘴鹬科', Irenidae:'和平鸟科',
  Jacanidae:'水雉科', Leiothrichidae:'噪鹛科', Locustellidae:'蝗莺科', Megalaimidae:'拟啄木鸟科',
  Meropidae:'蜂虎科', Monarchidae:'王鹟科', Nectariniidae:'太阳鸟科', Oriolidae:'黄鹂科',
  Pandionidae:'鹗科', Panuridae:'文须雀科', Paradoxornithidae:'鸦雀科', Pelecanidae:'鹈鹕科',
  Pellorneidae:'幽鹛科', Phalacrocoracidae:'鸬鹚科', Phoenicopteridae:'红鹳科', Pittidae:'八色鸫科',
  Pnoepygidae:'鳞胸鹪鹛科', Podargidae:'蟆口鸱科', Podicipedidae:'鸊鷉科', Prunellidae:'岩鹨科',
  Psittacidae:'鹦鹉科', Psittaculidae:'长尾鹦鹉科', Pteroclidae:'沙鸡科', Recurvirostridae:'反嘴鹬科',
  Regulidae:'戴菊科', Remizidae:'攀雀科', Rhipiduridae:'扇尾鹟科', Rostratulidae:'彩鹬科',
  Sittidae:'䴓科', Stenostiridae:'仙鹟科', Threskiornithidae:'鹮科', Tichodromidae:'旋壁雀科',
  Timaliidae:'林鹛科', Trogonidae:'咬鹃科', Turnicidae:'三趾鹑科', Upupidae:'戴胜科',
  Urocynchramidae:'朱鹀科', Vangidae:'钩嘴鵙科', Vireonidae:'绿鹃科',
};

export function orderName(value:string){return orders[value] || value || '目未注明';}
export function familyName(value:string){return families[value] || value || '科未注明';}
function groupBirds(birds:AtlasBird[], field:'order'|'family'){
  const groups=new Map<string,AtlasBird[]>();
  for(const bird of birds){
    const key=bird[field] || 'unknown';
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(bird);
  }
  return groups;
}

export function atlasView(birds:AtlasBird[], shelf:string, ids:string[], query:string, openFamily:string, limit:number){
  const keyword=query.trim().toLowerCase();
  const byId=new Map(birds.map(bird=>[bird.id,bird]));
  const scope=shelf==='catalogue'?birds:ids.map(id=>byId.get(id)).filter((bird):bird is AtlasBird=>!!bird);
  const matching=scope.filter(bird=>!keyword || [bird.name,bird.english,bird.scientific,bird.order,orderName(bird.order),bird.family,familyName(bird.family)].join(' ').toLowerCase().includes(keyword));
  const flat=!!keyword || shelf!=='catalogue';
  const visible=(items:AtlasBird[])=>items.slice(0,limit).map(item=>({...item,image:item.credit?picture(item.id):''}));
  const groups=Array.from(groupBirds(flat?[]:matching,'order'),entry=>{
    const id=entry[0], members=entry[1];
    const families=Array.from(groupBirds(members,'family'),family=>{
      const key=family[0], items=family[1], open=key===openFamily;
      return {id:key,label:familyName(items[0].family),count:items.length,open,
        genera:new Set(items.map(item=>item.scientific.split(' ')[0]).filter(Boolean)).size,
        sample:items.slice(0,2).map(item=>item.name || item.english || item.scientific).join('、'),
        rows:open?visible(items):[],more:open && items.length>limit};
    });
    return {id,label:orderName(members[0].order),count:members.length,families};
  });
  const results={id:'results',label:'',count:matching.length,genera:0,sample:'',open:true,
    rows:flat?visible(matching):[],more:matching.length>limit};
  return {groups:flat?[{id:'results',label:'',count:matching.length,families:[results]}]:groups,
    index:groups.map(group=>({id:group.id,label:group.label})),flat,total:birds.length,matches:matching.length,
    familyCount:new Set(birds.map(item=>item.family).filter(Boolean)).size};
}
