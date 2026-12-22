/* Browser canvas counterpart of journal-render/crop/journal-ink. No authored HTML is executed. */
const imageCache = new Map();
const fonts = {
  sans: '"PingFang SC","Microsoft YaHei",sans-serif',
  serif: '"Songti SC","Noto Serif CJK SC",serif',
  fangsong: '"Songti SC","Noto Serif CJK SC",serif',
  hand: 'KaiTi,"STKaiti",serif', brush: 'KaiTi,"STKaiti",serif',
  running: 'KaiTi,serif', cursive: 'KaiTi,serif', mono: '"Courier New",monospace'
};
// Same-origin, content-addressed files from journal-assets/v1. The manifest
// cannot supply font URLs. Fetch only shards actually used by the visible page.
const shards = {
  serif: [
    [32, 9489, "YujiSongS0", "682ec6770880b7b11042e340971a74ddb83bd13fb19690af79393a752ea4ad66-YujiSongS0.otf"],
    [9490, 20241, "YujiSongS1", "8501ebd386cdd1f127b1e0621372a5facd1078c3273380623ac5aa9e5d2c6fc2-YujiSongS1.otf"],
    [20247, 21521, "YujiSongS2", "d03940ac03d3897026f907a81cc42c312de4ec120ea785e291d2741ceb015d96-YujiSongS2.otf"],
    [21522, 22872, "YujiSongS3", "141ea22d848573d5f2ae73f78379bf7340063f68f90a291e850af0131cf329fc-YujiSongS3.otf"],
    [22874, 24429, "YujiSongS4", "e5956521d868950419f168a7056c622cd3cc8413d3dcd32c46fa9efe68b5d708-YujiSongS4.otf"],
    [24432, 25703, "YujiSongS5", "0224648a177e9096f9336310f83519cc6250a51331da760004842513681d69e7-YujiSongS5.otf"],
    [25705, 27426, "YujiSongS6", "79d0b668f6a2a8768ab2be23b234b9c8c050b43ad546901c83d6d169001ea436-YujiSongS6.otf"],
    [27427, 28905, "YujiSongS7", "1e14541726a01e3aa5debbf475b371f94748c16080f8399a3db10fcab6d0ac09-YujiSongS7.otf"],
    [28907, 30561, "YujiSongS8", "edf51ec2bfd0baaff1173cc46e9ae272f094a99d293547eeed3c12fc1d753523-YujiSongS8.otf"],
    [30562, 32481, "YujiSongS9", "9a62b607ca17b34b68971cef38317bc743fb935a975bf32990db8c5abeb3dbe5-YujiSongS9.otf"],
    [32482, 33596, "YujiSongS10", "273d2046f62aed62dc9430017ba94cce7e92f0a08ad64edf326bba49fc7a7f93-YujiSongS10.otf"],
    [33600, 35335, "YujiSongS11", "173ac972669a87c863bc4745f72a5ec6c5cc80e20988a4e9d6834d5b7271792b-YujiSongS11.otf"],
    [35390, 36974, "YujiSongS12", "65c9862129c842b7d71cd8885d7cc82fb6e334bd83dabaaf5dd4acf24fc2acf4-YujiSongS12.otf"],
    [36980, 38675, "YujiSongS13", "04bcf0e78d643d5206d251a1924b461c53fe65bd99b52ad7049b54416f92863a-YujiSongS13.otf"],
    [38678, 65320, "YujiSongS14", "7a4e68a53e781b2b9219418e5f46fc1736453be246aba16a08b3f1aedd8ee8c1-YujiSongS14.otf"],
    [65321, 65518, "YujiSongS15", "9262ea9c75a57e7449f7785527a8cf8f2f17d998ee394b7a0fe00d1c056e4623-YujiSongS15.otf"],
  ],
  hand: [
    [32, 21170, "YujiHandS0", "f062faca31eb7aedb55b44990759959cba11076ba98ca66c615421a711b06a50-YujiHandS0.ttf"],
    [21171, 23478, "YujiHandS1", "f46da2f00f95ad1f939e8f62d734e3e7444b5a3e9ff88a4db1ed0a39afd7b310-YujiHandS1.ttf"],
    [23481, 25513, "YujiHandS2", "3c4e8ed4e4ae3e2383a1ff8afc76de9c3e11bbcce5411ff4164f321981bc9f36-YujiHandS2.ttf"],
    [25514, 28046, "YujiHandS3", "2214496045468f45b2cad5bee8039de0181093a2e61638f4962bb3ea8fd501e1-YujiHandS3.ttf"],
    [28053, 31174, "YujiHandS4", "3b3bfb27c91da5ca306e0b31cca96100af8ef2d757c0415c1d5ac7fe026e781d-YujiHandS4.ttf"],
    [31177, 34174, "YujiHandS5", "b66c1e012ae209e1f9c75f474908b21b6d4c7bbc0a01e3acc98f53d253dee278-YujiHandS5.ttf"],
    [34180, 38080, "YujiHandS6", "f1425ca83ffc3ce21a61ba004bfae7a298285957f494d5f293e998496fa4165f-YujiHandS6.ttf"],
    [38081, 65509, "YujiHandS7", "7508bd609ba5c657a6b6b76e841ad1b5fa34995f6566fce7309b6fc21abee51b-YujiHandS7.ttf"],
  ],
  brush: [
    [32, 21170, "YujiBrushS0", "de2bec92929022abc53a03fd4673162602fa0f49d57c9aae55680290d8179bfd-YujiBrushS0.ttf"],
    [21171, 23478, "YujiBrushS1", "f428affcf60b8ef4a5af54f6a56d2095e01b2dbc1c2758b65c17d7ddd1fa62ad-YujiBrushS1.ttf"],
    [23481, 25513, "YujiBrushS2", "d68a3825c92be3fe755a22323f53c7ceb9ff70f354a185dcc900155be088c220-YujiBrushS2.ttf"],
    [25514, 28046, "YujiBrushS3", "97f02853f01a72341119943610be40d85999a4c875c3a960a9083d9bad63da16-YujiBrushS3.ttf"],
    [28053, 31174, "YujiBrushS4", "b7d7f45c71458a423146011c653ff4cd4cc1ce34d3663dca7723c58bfca886f1-YujiBrushS4.ttf"],
    [31177, 34174, "YujiBrushS5", "46d1f888c65c3a63e11e8834652ccf973d9bcf009f2fe1db91f68ff76df30ccf-YujiBrushS5.ttf"],
    [34180, 38080, "YujiBrushS6", "dcd7845c85de4902601eb26313c979a57a79417d3a824047b8620a1206a7851b-YujiBrushS6.ttf"],
    [38081, 65509, "YujiBrushS7", "f9062f31bdcd68cd21e2b2df73fec6528c9702afe414d3a67930e3731289c31c-YujiBrushS7.ttf"],
  ],
  running: [
    [32, 21170, "YujiRunningS0", "8c5fcd4e294cc39d9818af7363bb5eb062a53639ee70fefd9a9f17959c2c8490-YujiRunningS0.ttf"],
    [21171, 23478, "YujiRunningS1", "c9c22b79a756647ed2b24d414cf435e03ab032993b0d307f7618dd607c1d4e58-YujiRunningS1.ttf"],
    [23481, 25513, "YujiRunningS2", "19d5017dc9995141735411e756ce722242289a8d87270fe45e0a4b117023564d-YujiRunningS2.ttf"],
    [25514, 28046, "YujiRunningS3", "bdc64f43689b070ea432ca702f86f7ca3a74f806959ff0a4b5131ec3bc849313-YujiRunningS3.ttf"],
    [28053, 31174, "YujiRunningS4", "cdaeb7cec0531d284eaccb9d3d60a0da9f77f7ce3e442d2ddc6b7ce459797b38-YujiRunningS4.ttf"],
    [31177, 34174, "YujiRunningS5", "77efeb76d0b31a7efaaba3fcf901e0cc67fa249f55b0ad4d632618969c648450-YujiRunningS5.ttf"],
    [34180, 38080, "YujiRunningS6", "5ac2369b4a327e99cbfd9e560e3c0136789da80e006717a28a696a9edc552443-YujiRunningS6.ttf"],
    [38081, 65509, "YujiRunningS7", "9a76f698e2ae94248487fe16a162b4869a39de38dc691ddf018c4c37a13d77c4-YujiRunningS7.ttf"],
  ],
  cursive: [
    [32, 21170, "YujiCursiveS0", "450979911e4805064612c2de251f63ded520adcc6e186589f29293f27c209e31-YujiCursiveS0.ttf"],
    [21171, 23478, "YujiCursiveS1", "b52066eb34969895f47fe0cd711d8a7191835c43ad3225de30405b800a02cee8-YujiCursiveS1.ttf"],
    [23481, 25513, "YujiCursiveS2", "fa147d26154f7bbfebeb3fb060c86484938e1899b3536b44f488d9f5811557b0-YujiCursiveS2.ttf"],
    [25514, 28046, "YujiCursiveS3", "8d98d8fcb8b4deee3f003d2117880b4b8b8158d1d550757e72aa839550281c53-YujiCursiveS3.ttf"],
    [28053, 31174, "YujiCursiveS4", "61bea3a8078ec055ed6148ce083fe96aa00d529373ed2caa65b5e55c2f51ea30-YujiCursiveS4.ttf"],
    [31177, 34174, "YujiCursiveS5", "66410d2de114aca78d8fa7f702d68751f1b4a295693790590c4b043d7855e823-YujiCursiveS5.ttf"],
    [34180, 38080, "YujiCursiveS6", "0d46316825565125607450f841bd5933837cf4b957be41a77cbe0be16282b68a-YujiCursiveS6.ttf"],
    [38081, 65509, "YujiCursiveS7", "2a7181080f3afdf58da6b8fd62f7560bcadc196fe466e7021d7c354d9e1ac591-YujiCursiveS7.ttf"],
  ],
};
const loaded = new Map();
function loadShard([, , family, name]) {
  if (!loaded.has(family)) {
    const face = new FontFace(family, 'url("/journal-assets/v1/' + name + '")');
    const task = face.load().then(font => {
      document.fonts.add(font);
      return true;
    }).catch(() => { loaded.delete(family); return false; });
    loaded.set(family, task);
  }
  return loaded.get(family);
}
async function pageFonts(page) {
  const needed = new Set();
  for (const e of page.elements) if (e.type === 'text') {
    for (const row of textRows(e, page)) {
      const parts = shards[row.font === 'fangsong' ? 'serif' : row.font];
      if (!parts) continue;
      for (const c of row.text) {
        const code = c.codePointAt(0);
        const part = parts.find(([low, high]) => code >= low && code <= high);
        if (part) needed.add(part);
      }
    }
  }
  if (!needed.size) return true;
  if (typeof FontFace === 'undefined' || !document.fonts) return false;
  let timer;
  try {
    const attempts = Promise.all(Array.from(needed, loadShard)).then(states => states.every(Boolean));
    return await Promise.race([attempts, new Promise(resolve => { timer = setTimeout(() => resolve(false), 8000); })]);
  } finally { clearTimeout(timer); }
}
function family(id) {
  const parts = shards[id === 'fangsong' ? 'serif' : id];
  return parts ? parts.map(p => p[2]).join(',') + ',' + fonts[id] : fonts[id];
}
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export function crop(photo, width, height) {
  const zoom = clamp(photo.zoom || 1, 1, 3), scale = Math.max(photo.w / width, photo.h / height) * zoom;
  const w = photo.photoFit === 'stretch' ? width / zoom : photo.w / scale;
  const h = photo.photoFit === 'stretch' ? height / zoom : photo.h / scale;
  return [(width - w) * (photo.cropX ?? 50) / 100, (height - h) * (photo.cropY ?? 50) / 100, w, h];
}
export function rounded(ctx, x, y, w, h, radius) {
  const r = clamp(radius, 0, Math.min(w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
export function textRows(element, page) {
  let y = 0; const rows = [];
  for (const part of ['title', 'body']) {
    const value = part === 'title' ? element.title : element.text, style = element[part + 'Style'];
    if (!value) continue;
    if (rows.length) y += element.bodyStyle.fontSize * .25;
    for (const paragraph of value.split('\n')) {
      let line = '', used = 0;
      for (const character of paragraph) {
        const width = /[\u2e80-\uffff]/.test(character) ? style.fontSize : style.fontSize * .56;
        if (line && used + width > element.w) {
          const rest = Array.from(line);
          let carry = '', occupied = 0;
          if (/[。！？，、：；）》」』】”’…]/.test(character)) {
            for (let i = 0; i < 2 && rest.length > 1; i++) {
              const previous = rest[rest.length - 1];
              const amount = /[\u2e80-\uffff]/.test(previous) ? style.fontSize : style.fontSize * .56;
              if (occupied + amount + width > element.w) break;
              occupied += amount; carry = rest.pop() + carry;
            }
          }
          rows.push({...style, text: rest.join(''), y}); y += style.fontSize * 1.4;
          line = carry; used = occupied;
        }
        line += character; used += width;
      }
      rows.push({...style, text: line, y}); y += style.fontSize * 1.4;
    }
  }
  const visible = rows.filter(row => row.y + row.fontSize * 1.4 <= Math.max(1, page.height - element.y)).slice(0, element.maxLines || rows.length);
  if (visible.length < rows.length && visible.length) visible[visible.length - 1].text = visible[visible.length - 1].text.replace(/.$/u, '') + '…';
  return visible;
}
function ink(ctx, strokes) {
  for (const stroke of strokes) {
    const points = stroke.points, first = points[0], last = points[points.length - 1];
    const soft = stroke.softness || 0, target = stroke.tool === 'marker' ? .26 : 1;
    let previous = 0;
    const layers = soft < .02 ? [{width: stroke.width, alpha: target}] : [1 + soft * .5, 1 + soft * .25, 1, 1 - soft * .2, 1 - soft * .4].map((scale, index) => {
      const cumulative = target * [.035, .13, .42, .78, 1][index], alpha = (cumulative - previous) / (1 - previous); previous = cumulative;
      return {width: Math.max(.2, stroke.width * scale), alpha};
    });
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = stroke.color; ctx.fillStyle = stroke.color;
    for (const layer of layers) {
      ctx.globalAlpha = layer.alpha; ctx.lineWidth = layer.width; ctx.beginPath();
      if (points.length === 1) { ctx.arc(first[0], first[1], layer.width / 2, 0, Math.PI * 2); ctx.fill(); }
      else {
        ctx.moveTo(first[0], first[1]);
        for (let index = 1; index < points.length - 1; index++) ctx.quadraticCurveTo(points[index][0], points[index][1], (points[index][0] + points[index + 1][0]) / 2, (points[index][1] + points[index + 1][1]) / 2);
        ctx.lineTo(last[0], last[1]); ctx.stroke();
      }
    }
    ctx.restore();
  }
}
function image(path) {
  if (!imageCache.has(path)) {
    const promise = new Promise((resolve, reject) => {
      const picture = new Image(), timer = setTimeout(() => { picture.src = ''; reject(new Error('素材读取超时，页面未完整显示。')); }, 15000);
      picture.onload = () => { clearTimeout(timer); resolve(picture); };
      picture.onerror = () => { clearTimeout(timer); imageCache.delete(path); reject(new Error('有素材未能显示。浏览器可能不支持这个原件格式，请回小程序阅读。')); };
      picture.src = path;
    });
    imageCache.set(path, promise);
    if (imageCache.size > 12) imageCache.delete(imageCache.keys().next().value);
  }
  return imageCache.get(path);
}
export function clearImages() { imageCache.clear(); }
export async function render(canvas, page, mediaUrl, current) {
  const fontsReady = await pageFonts(page);
  if (!current()) throw new DOMException('Reading paused', 'AbortError');
  const scale = Math.min(1920 / page.width, 1920 / page.height, Math.sqrt(2764800 / (page.width * page.height)));
  canvas.width = Math.max(1, Math.round(page.width * scale)); canvas.height = Math.max(1, Math.round(page.height * scale));
  const ctx = canvas.getContext('2d'); ctx.scale(canvas.width / page.width, canvas.height / page.height);
  const picture = async path => { const result = await image(path); if (!current()) throw new DOMException('Reading paused', 'AbortError'); return result; };
  ctx.fillStyle = page.background; ctx.fillRect(0, 0, page.width, page.height);
  const bg = page.backgroundImage;
  if (bg) {
    const img = await picture(mediaUrl(bg.src)); const box = crop({...bg, w: page.width, h: page.height}, img.width, img.height);
    ctx.drawImage(img, ...box, 0, 0, page.width, page.height);
    ctx.save(); ctx.globalAlpha = bg.darken; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, page.width, page.height);
    ctx.globalAlpha = bg.lighten; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height); ctx.restore();
  }
  if (page.paper !== 'plain' && (!bg || bg.textureOpacity)) {
    const img = await picture('./assets/papers/' + page.paper + '.png'); ctx.save(); ctx.globalAlpha = bg ? bg.textureOpacity : 1;
    ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, page.width, page.height); ctx.restore();
  }
  for (const e of page.elements) {
    if (!current()) throw new DOMException('Reading paused', 'AbortError');
    ctx.save(); ctx.globalAlpha = e.opacity; ctx.translate(e.x + e.w / 2, e.y + e.h / 2); ctx.rotate(e.rotation * Math.PI / 180);
    if (e.type === 'photo') {
      const img = await picture(mediaUrl(e.src));
      if (!e.customFrame) { ctx.fillStyle = '#fffef9'; ctx.fillRect(-e.w / 2 - 6, -e.h / 2 - 6, e.w + 12, e.h + 12); }
      else {
        const radius = e.cornerRadius * page.width / 360, border = e.borderWidth;
        ctx.shadowColor = e.photoShadow === 'none' ? 'transparent' : '#183d3040'; ctx.shadowBlur = e.photoShadow === 'lift' ? 24 : e.photoShadow === 'soft' ? 12 : 0; ctx.shadowOffsetY = e.photoShadow === 'lift' ? 10 : e.photoShadow === 'soft' ? 4 : 0;
        rounded(ctx, -e.w / 2 - border, -e.h / 2 - border, e.w + 2 * border, e.h + 2 * border, radius + border); ctx.fillStyle = e.borderColor; ctx.fill();
        ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; rounded(ctx, -e.w / 2, -e.h / 2, e.w, e.h, radius); ctx.clip();
      }
      ctx.drawImage(img, ...crop(e, img.width, img.height), -e.w / 2, -e.h / 2, e.w, e.h);
    } else if (e.type === 'text') {
      ctx.textBaseline = 'alphabetic';
      for (const row of textRows(e, page)) {
        ctx.save(); ctx.translate(row.textAlign === 'center' ? 0 : row.textAlign === 'right' ? e.w / 2 : -e.w / 2, -e.h / 2 + row.y);
        if (row.italic) ctx.transform(1, 0, -.176327, 1, row.fontSize * .12, 0);
        const custom = shards[row.font === 'fangsong' ? 'serif' : row.font];
        const baseline = row.font === 'serif' || row.font === 'fangsong' ? 1.1325 : 1.08;
        ctx.translate(0, baseline * row.fontSize);
        ctx.font = (row.bold && !custom ? '700 ' : '400 ') + row.fontSize + 'px ' + family(row.font); ctx.textAlign = row.textAlign; ctx.fillStyle = row.color; ctx.strokeStyle = row.color;
        if (row.bold) { ctx.lineWidth = Math.max(.35, row.fontSize * .025); ctx.strokeText(row.text, 0, 0); }
        ctx.fillText(row.text, 0, 0);
        if (row.underline) { const width = Math.min(e.w, ctx.measureText(row.text).width), left = row.textAlign === 'center' ? -width / 2 : row.textAlign === 'right' ? -width : 0; ctx.beginPath(); ctx.lineWidth = Math.max(.8, row.fontSize * .045); ctx.moveTo(left, row.fontSize * (1.18 - baseline)); ctx.lineTo(left + width, row.fontSize * (1.18 - baseline)); ctx.stroke(); }
        ctx.restore();
      }
    } else if (e.type === 'audio' || e.type === 'video') {
      ctx.fillStyle = '#e2ecde'; ctx.fillRect(-e.w / 2, -e.h / 2, e.w, e.h);
      if (e.media.poster) { const img = await picture(mediaUrl(e.media.poster)); ctx.drawImage(img, -e.w / 2, -e.h / 2, e.w, e.h); }
      const height = Math.min(e.h, 58); ctx.fillStyle = '#fffef9'; ctx.fillRect(-e.w / 2, e.h / 2 - height, e.w, height);
      ctx.fillStyle = '#214c3b'; ctx.font = '400 18px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText((e.type === 'audio' ? '音频' : '视频') + ' · 在页下播放', -e.w / 2 + 12, e.h / 2 - height / 2, Math.max(1, e.w - 24));
    } else if (e.type === 'tape') {
      ctx.fillStyle = e.color; ctx.globalAlpha = e.opacity * .65; ctx.fillRect(-e.w / 2, -e.h / 2, e.w, e.h);
      const tape = await picture('./assets/decorations/tape.png');
      ctx.globalAlpha *= .35; ctx.drawImage(tape, -e.w / 2, -e.h / 2, e.w, e.h);
    }
    else { const img = await picture('./assets/decorations/' + e.type + '.png'); ctx.drawImage(img, -e.w / 2, -e.h / 2, e.w, e.h); }
    ctx.restore();
  }
  if (!current()) throw new DOMException('Reading paused', 'AbortError');
  ink(ctx, page.strokes);
  return fontsReady;
}
