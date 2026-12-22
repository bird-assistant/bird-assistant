import {render, clearImages} from './render.js';
const $ = id => document.getElementById(id);
const bookId = location.pathname.split('/').filter(Boolean).pop();
const root = './api/' + bookId + '/';
let data = null, pageIndex = 0, zoom = 1, generation = 0, paint = 0, csrf = '', ended = false;
let pairTimer = 0, accessTimer = 0, saveKey = '', marks = new Set(), players = [];
const requests = new Set();
function message(value) { $('notice').textContent = value; }
function theme(value) {
  value = value === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = value;
  $('theme').textContent = value === 'dark' ? '切换浅色' : '切换深色';
  $('theme').setAttribute('aria-label', value === 'dark' ? '切换浅色阅读界面' : '切换深色阅读界面');
}
try { theme(localStorage.getItem('bird.reader.theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')); }
catch { theme(matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'); }
$('theme').addEventListener('click', () => { const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; theme(value); try { localStorage.setItem('bird.reader.theme', value); } catch {} });
async function api(path, options = {}) {
  const controller = new AbortController(); requests.add(controller);
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(root + path, {cache: 'no-store', credentials: 'same-origin', ...options, headers: {'Content-Type': 'application/json', ...options.headers}, signal: controller.signal});
    let value; try { value = await response.json(); } catch { throw new Error('阅读服务返回的内容暂不可读，请重试。'); }
    if (!response.ok) { const error = new Error(value.error?.message || '阅读权限暂未确认。'); error.code = value.error?.code || ''; error.status = response.status; throw error; }
    return value;
  } finally { clearTimeout(timer); requests.delete(controller); }
}
function stopPlayers(includeMusic = true) {
  const previous = players, keep = []; players = keep;
  for (const player of previous) {
    if (!includeMusic && player.role === 'music') { keep.push(player); continue; }
    player.node.pause(); player.node.removeAttribute('src'); player.node.removeAttribute('poster'); player.node.load();
  }
  players = keep;
  $('clips').replaceChildren();
  if (includeMusic) $('soundtrack').replaceChildren();
}
function wipe() {
  generation++; paint++;
  clearTimeout(pairTimer); clearTimeout(accessTimer);
  for (const request of requests) request.abort(); requests.clear();
  stopPlayers(); clearImages(); data = null;
  $('reader').hidden = true; $('welcome').hidden = false; $('pair').hidden = true;
  $('end').hidden = true; $('book-title').textContent = ''; $('author').textContent = '';
  $('toc').replaceChildren(); $('code').textContent = ''; $('clips').replaceChildren();
  $('page-text').textContent = ''; $('page-text-panel').open = false; $('search').value = ''; $('page-label').textContent = ''; $('page-position').textContent = '';
  $('report-reason').value = ''; $('report-form').hidden = true; $('download').removeAttribute('href');
  $('report-toggle').hidden = true; $('download').hidden = true; $('notice').textContent = '';
  marks.clear(); saveKey = ''; csrf = ''; toggleContents(false);
  $('page').width = 1; $('page').height = 1; document.title = '羽迹 · 整本阅读';
}
function fail(error) {
  wipe(); $('error').textContent = error?.name === 'AbortError' ? '连接等待结束，请重新核对阅读权限。' : error?.message || '阅读暂未完成。';
  $('error').hidden = false; $('retry').hidden = false;
  $('status').textContent = '内容已收起。原手帐没有变化，重新核对后才能继续阅读。';
}
async function pair() {
  const run = ++generation;
  $('status').textContent = '这份手帐需要在小程序中确认本次阅读。'; $('error').hidden = true; $('retry').hidden = true;
  try {
    const value = await api('pair', {method: 'POST'});
    if (run !== generation || document.hidden || ended) return;
    csrf = value.csrf;
    if (value.state === 'ready') { void load(); return; }
    $('pair').hidden = false; $('code').textContent = value.code;
    $('pair-expiry').textContent = '阅读码约 ' + Math.max(1, Math.ceil(value.expiresIn / 60)) + ' 分钟后过期，确认后每次阅读最长 30 分钟。';
    const poll = async () => {
      try {
        const status = await api('status');
        if (run !== generation || document.hidden || ended) return;
        if (status.state === 'ready') { void load(); return; }
        if (status.state === 'closed') { $('pair-expiry').textContent = '阅读码已过期或会话结束，可以重新生成。'; return; }
        pairTimer = setTimeout(poll, 2000);
      } catch (error) { if (run === generation) fail(error); }
    };
    pairTimer = setTimeout(poll, 2000);
  } catch (error) { if (run === generation) fail(error); }
}
function progressKey(value) { return 'bird.reader.progress.v1.' + bookId + '.' + value.sha256 + '.' + value.progressScope; }
function restoreProgress() {
  marks = new Set(); $('remember').checked = false; saveKey = progressKey(data);
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) || 'null');
    if (saved?.version === 1 && Array.isArray(saved.bookmarks)) {
      $('remember').checked = true;
      marks = new Set(saved.bookmarks.filter(id => data.pages.some(page => page.id === id)));
      const index = data.pages.findIndex(page => page.id === saved.page);
      if (index >= 0) pageIndex = index;
    }
  } catch { message('此浏览器的旧阅读位置暂不可读，已从当前页继续；原书不变。'); }
}
function saveProgress() {
  if (!data || !$('remember').checked) return;
  try { localStorage.setItem(saveKey, JSON.stringify({version: 1, page: data.pages[pageIndex].id, bookmarks: [...marks]})); }
  catch { $('remember').checked = false; message('浏览器没有保存阅读位置，当前页仍可继续阅读。'); }
}
function pageText(page) { return page.elements.filter(element => element.type === 'text').map(element => (element.title || '') + ' ' + (element.text || '')).join(' '); }
function label(page, index) { const text = pageText(page).trim().replace(/\s+/g, ' '); return text ? [...text].slice(0, 40).join('') : '第 ' + (index + 1) + ' 页'; }
function contents() {
  if (!data) return;
  const query = $('search').value.trim().toLocaleLowerCase(), fragment = document.createDocumentFragment(); let count = 0;
  data.pages.forEach((page, index) => {
    if (query && !pageText(page).toLocaleLowerCase().includes(query)) return;
    const button = document.createElement('button'), number = document.createElement('span'), copy = document.createElement('span');
    button.className = 'toc-row'; button.type = 'button'; button.dataset.page = String(index);
    if (index === pageIndex) button.setAttribute('aria-current', 'page');
    number.textContent = String(index + 1).padStart(2, '0'); copy.className = 'toc-copy'; copy.textContent = label(page, index);
    if (marks.has(page.id)) { const mark = document.createElement('small'); mark.textContent = '已记住'; copy.append(mark); }
    button.append(number, copy); button.addEventListener('click', () => { void turn(index); if (innerWidth <= 900) toggleContents(false); }); fragment.append(button); count++;
  });
  $('toc').replaceChildren(fragment); $('no-results').hidden = count > 0;
}
function toggleContents(open) { $('contents').classList.toggle('open', open); $('toc-toggle').setAttribute('aria-expanded', String(open)); if (open) $('search').focus(); }
function fit() {
  if (!data) return;
  const viewport = $('viewport'), style = getComputedStyle(viewport), available = viewport.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2;
  $('page-wrap').style.width = Math.max(1, Math.floor(available * zoom)) + 'px';
  $('zoom-value').textContent = Math.round(zoom * 100) + '%'; $('zoom-in').disabled = zoom >= 2.5; $('zoom-out').disabled = zoom <= 1;
}
function createPlayer(element, role = 'page') {
  const card = document.createElement('div'), title = document.createElement('h3'), detail = document.createElement('p');
  card.className = 'clip-card'; title.textContent = element.media.title || (element.type === 'video' ? '视频片段' : '音频片段');
  detail.className = 'muted'; detail.textContent = '选段 ' + element.media.start.toFixed(1) + '–' + element.media.end.toFixed(1) + ' 秒' + (element.media.loop ? ' · 循环' : '') + (element.media.muted ? ' · 原稿静音' : '');
  const node = document.createElement(element.type); node.controls = true; node.preload = 'none'; node.src = root + 'media/' + element.src; node.muted = element.media.muted;
  if (element.type === 'video') { node.playsInline = true; if (element.media.poster) node.poster = root + 'media/' + element.media.poster; }
  const player = {node, clip: element.media, kind: element.type, role}; players.push(player);
  node.addEventListener('loadedmetadata', () => { if (data) node.currentTime = Math.min(element.media.start, node.duration || element.media.start); });
  node.addEventListener('seeking', () => { if (node.currentTime < player.clip.start - .1 || node.currentTime > player.clip.end + .1) node.currentTime = player.clip.start; });
  node.addEventListener('timeupdate', () => { if (!data || document.hidden) { node.pause(); return; } if (node.currentTime >= player.clip.end - .04) { if (player.clip.loop) node.currentTime = player.clip.start; else node.pause(); } });
  node.addEventListener('play', () => {
    if (!data || document.hidden) { node.pause(); return; }
    for (const other of players) if (other !== player && (data.playback.mode === 'single' || player.kind === 'video' && other.kind === 'video')) other.node.pause();
    if (data.playback.mode === 'layered' && player.kind === 'audio') {
      const active = players.filter(other => other !== player && other.kind === 'audio' && !other.node.paused);
      while (active.length >= 3) active.shift().node.pause();
    }
    void checkAccess();
  });
  node.addEventListener('ended', () => { if (data && player.clip.loop && !document.hidden) { node.currentTime = player.clip.start; void node.play().catch(() => message('浏览器需要再次点击才能继续播放。')); } });
  node.addEventListener('error', () => { if (data && players.includes(player)) { message('这一段原件暂不能播放，请确认浏览器格式支持或回小程序阅读。'); void checkAccess(); } });
  card.append(title, detail, node); return {card, node};
}
function pageMedia(page) {
  const music = data.playback.soundtrack;
  const clips = page.elements.filter(element => ['audio', 'video'].includes(element.type) && !(music && music.pageId === page.id && music.elementId === element.id));
  $('media-section').hidden = clips.length === 0;
  for (const clip of clips) $('clips').append(createPlayer(clip).card);
}
function soundtrack() {
  const settings = data.playback.soundtrack;
  $('soundtrack-section').hidden = !settings;
  if (!settings) return;
  const page = data.pages.find(page => page.id === settings.pageId), element = page?.elements.find(element => element.id === settings.elementId && element.type === 'audio');
  if (!element) { $('soundtrack-section').hidden = true; message('整本配乐引用暂不可读，其他页面与原片仍可查看。'); return; }
  const created = createPlayer({...element, media: {...element.media, loop: settings.loop}}, 'music'); created.node.volume = settings.volume;
  $('soundtrack').append(created.card); $('soundtrack-title').textContent = data.playback.mode === 'layered' ? '点击开始，可与当前页叠加播放；最多三段音频与一段视频。' : '点击开始；播放其他片段时暂停配乐。';
}
async function turn(index) {
  if (!data || index < 0 || index >= data.pages.length) return;
  const run = generation, frame = ++paint, page = data.pages[index]; pageIndex = index;
  stopPlayers(false); $('media-section').hidden = true; $('previous').disabled = index === 0; $('next').disabled = index + 1 === data.pages.length;
  const words = pageText(page); $('page-text').textContent = words; $('page-text-panel').hidden = !words.trim(); $('page-text-panel').open = false;
  $('page-position').textContent = (index + 1) + ' / ' + data.pages.length; $('page-label').textContent = label(page, index);
  $('page').setAttribute('aria-label', '第 ' + (index + 1) + ' 页：' + label(page, index)); $('page-loading').textContent = '正在完整显示这一页…';
  $('bookmark').setAttribute('aria-pressed', String(marks.has(page.id))); $('bookmark').textContent = marks.has(page.id) ? '取消这一页书签' : '记住这一页'; contents(); fit(); saveProgress();
  const current = () => data && run === generation && frame === paint && !document.hidden;
  try {
    const fontsReady = await render($('page'), page, id => root + 'media/' + id, current);
    if (!current()) return;
    $('viewport').scrollTop = 0; $('viewport').scrollLeft = 0; pageMedia(page); $('page-loading').textContent = fontsReady ? '' : '部分手帐字体暂时无法载入，当前使用替代字体。请联网后重新打开。';
  } catch (error) { if (current()) { $('page').width = 1; $('page').height = 1; $('page-loading').textContent = error.message; message('这一页没有完整显示，请重试或回小程序阅读；没有用空白页代替成功。'); } }
}
async function checkAccess() {
  if (!data || document.hidden || ended) return;
  const run = generation;
  try {
    const value = await api('access');
    if (run !== generation || !data) return;
    if (value.sha256 !== data.sha256 || value.access !== data.access) throw new Error('阅读版本或授权已变化，请重新打开。');
    $('connection').textContent = '在线核对';
  } catch (error) { if (run === generation) fail(error); }
}
async function load() {
  clearTimeout(pairTimer); clearTimeout(accessTimer); stopPlayers(); clearImages();
  const run = ++generation;
  $('error').hidden = true; $('retry').hidden = true; $('pair').hidden = true; $('status').textContent = '正在核对这份手帐的阅读权限…';
  try {
    const value = await api('manifest');
    if (run !== generation || document.hidden || ended) return;
    if (value.version !== 1 || value.id !== bookId || !Array.isArray(value.pages) || !value.pages.length || value.pages.length > 32) throw new Error('整本目录暂不可读，请回小程序核对。');
    data = value; csrf = value.csrf || ''; pageIndex = Math.min(pageIndex, data.pages.length - 1);
    $('welcome').hidden = true; $('reader').hidden = false; $('end').hidden = false; $('error').hidden = true;
    $('book-title').textContent = data.title || '鸟友手帐'; $('author').textContent = data.author + ' · ' + data.pages.length + ' 页'; document.title = '羽迹 · ' + (data.title || '整本阅读');
    $('access').textContent = data.access === 'public' ? '经单独审核的公开网页' : '本次确认的整本阅读 · 最长 30 分钟';
    $('download').hidden = !data.allowExport; $('download').href = root + 'download'; $('report-toggle').hidden = data.access !== 'public';
    restoreProgress(); contents(); soundtrack(); await turn(pageIndex);
    if (run !== generation || !data) return;
    const poll = async () => { await checkAccess(); if (run === generation && data && !document.hidden) accessTimer = setTimeout(poll, 15000); };
    accessTimer = setTimeout(poll, 15000);
  } catch (error) { if (run !== generation) return; if (error.status === 401 || error.status === 410) void pair(); else fail(error); }
}
$('previous').addEventListener('click', () => { void turn(pageIndex - 1); }); $('next').addEventListener('click', () => { void turn(pageIndex + 1); });
$('zoom-in').addEventListener('click', () => { zoom = Math.min(2.5, zoom + .25); fit(); }); $('zoom-out').addEventListener('click', () => { zoom = Math.max(1, zoom - .25); fit(); });
$('toc-toggle').addEventListener('click', () => toggleContents(!$('contents').classList.contains('open'))); $('contents-close').addEventListener('click', () => toggleContents(false));
$('search').addEventListener('input', contents);
$('bookmark').addEventListener('click', () => { if (!data) return; const id = data.pages[pageIndex].id; if (marks.has(id)) marks.delete(id); else marks.add(id); saveProgress(); $('bookmark').setAttribute('aria-pressed', String(marks.has(id))); $('bookmark').textContent = marks.has(id) ? '取消这一页书签' : '记住这一页'; contents(); message($('remember').checked ? '页码与书签已按你的选择保存在此浏览器。' : '书签暂存在当前网页；开启保存后才能跨次保留。'); });
$('remember').addEventListener('change', () => { if ($('remember').checked) saveProgress(); else { try { localStorage.removeItem(saveKey); } catch {} message('已停止在此浏览器保存这本书的阅读记录。'); } });
$('clear-progress').addEventListener('click', () => { if (!data) return; try { localStorage.removeItem(saveKey); } catch {} marks.clear(); $('remember').checked = false; $('bookmark').setAttribute('aria-pressed', 'false'); $('bookmark').textContent = '记住这一页'; contents(); message('已清除此书在当前阅读账号下的页码与书签；原书和其他资料没有变化。'); });
$('retry').addEventListener('click', () => { ended = false; void load(); });
$('new-code').addEventListener('click', async () => { const run = generation; try { if (csrf) await api('session', {method: 'DELETE', headers: {'X-Reader-CSRF': csrf}}); if (run === generation) void pair(); } catch (error) { if (run === generation) fail(error); } });
$('end').addEventListener('click', async () => { const token = csrf; ended = true; wipe(); $('status').textContent = '已收起本次阅读。原手帐没有变化。'; $('retry').hidden = false; try { if (token) await api('session', {method: 'DELETE', headers: {'X-Reader-CSRF': token}}); } catch { $('error').hidden = false; $('error').textContent = '网页内容已收起，但服务端结束结果尚未确认。可在小程序中结束本书的网页会话；原授权最长 30 分钟。'; } });
$('report-toggle').addEventListener('click', () => { $('report-form').hidden = false; $('report-reason').focus(); }); $('report-cancel').addEventListener('click', () => { $('report-form').hidden = true; });
$('report-form').addEventListener('submit', async event => { event.preventDefault(); const reason = $('report-reason').value.trim(), run = generation; if (!reason || !data) return; const button = $('report-form').querySelector('button[type=submit]'); button.disabled = true; try { await api('reports', {method: 'POST', body: JSON.stringify({reason})}); if (run === generation) { $('report-form').hidden = true; $('report-reason').value = ''; message('反馈已提交给维护者核对。'); } } catch (error) { if (run === generation) message(error.message); } finally { button.disabled = false; } });
document.addEventListener('keydown', event => { if (!data || ['INPUT', 'TEXTAREA', 'SELECT', 'AUDIO', 'VIDEO'].includes(event.target.tagName) || event.altKey || event.ctrlKey || event.metaKey) return; if (event.key === 'ArrowRight') { event.preventDefault(); void turn(pageIndex + 1); } if (event.key === 'ArrowLeft') { event.preventDefault(); void turn(pageIndex - 1); } if (event.key === 'Escape') toggleContents(false); });
window.addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveProgress(); wipe(); $('status').textContent = '阅读已暂停；返回时会重新核对权限。'; } else if (!ended) void load(); });
window.addEventListener('pagehide', () => { saveProgress(); wipe(); }); window.addEventListener('pageshow', event => { if (event.persisted && !document.hidden && !ended) void load(); });
if (/^book_[a-f0-9]{32}$/.test(bookId)) void load(); else fail(new Error('整本地址无效，请从小程序重新复制阅读链接。'));
