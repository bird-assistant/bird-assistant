/* Browser canvas counterpart of journal-render/crop/journal-ink. No authored HTML is executed. */
const imageCache = new Map();
const fonts = {
  sans: '"PingFang SC","Microsoft YaHei",sans-serif',
  serif: '"Songti SC","Noto Serif CJK SC",serif',
  fangsong: '"Songti SC","Noto Serif CJK SC",serif',
  hand: 'KaiTi,"STKaiti",serif', brush: 'KaiTi,"STKaiti",serif',
  running: 'KaiTi,serif', cursive: 'KaiTi,serif', mono: '"Courier New",monospace'
};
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
        if (line && used + width > element.w) { rows.push({...style, text: line, y}); y += style.fontSize * 1.4; line = ''; used = 0; }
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
      ctx.textBaseline = 'top';
      for (const row of textRows(e, page)) {
        ctx.save(); ctx.translate(row.textAlign === 'center' ? 0 : row.textAlign === 'right' ? e.w / 2 : -e.w / 2, -e.h / 2 + row.y);
        if (row.italic) ctx.transform(1, 0, -.176327, 1, row.fontSize * .12, 0);
        ctx.font = (row.bold ? '700 ' : '400 ') + row.fontSize + 'px ' + fonts[row.font]; ctx.textAlign = row.textAlign; ctx.fillStyle = row.color; ctx.strokeStyle = row.color;
        if (row.bold) { ctx.lineWidth = Math.max(.35, row.fontSize * .025); ctx.strokeText(row.text, 0, 0); }
        ctx.fillText(row.text, 0, 0);
        if (row.underline) { const width = Math.min(e.w, ctx.measureText(row.text).width), left = row.textAlign === 'center' ? -width / 2 : row.textAlign === 'right' ? -width : 0; ctx.beginPath(); ctx.lineWidth = Math.max(.8, row.fontSize * .045); ctx.moveTo(left, row.fontSize * 1.13); ctx.lineTo(left + width, row.fontSize * 1.13); ctx.stroke(); }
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
}
