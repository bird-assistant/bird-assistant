#!/usr/bin/env node
/**
 * Builds the field-guide bird-voice catalogue.
 *
 * Sources, in priority order:
 *  1. Xeno-canto recordings mirrored on Wikimedia Commons (Category:Xeno-canto)
 *     with the file page, recordist and licence kept for attribution.
 *  2. iNaturalist research-grade observations that carry a licensed sound file.
 *
 * Species without a licensed recording are intentionally omitted so the client
 * can show "暂未收录" instead of inventing a fallback.
 *
 * Usage: node scripts/build-guide-audio.mjs [--limit N | --input-json path] [--out path]
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {formatGuideAudio} from './guide-audio-format.mjs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const catalogDir = resolve(root, 'backend', 'config', 'catalog');
const out = resolve(here, '..', 'miniprogram', 'field', 'services', 'guide-audio-catalog.ts');
const args = process.argv.slice(2);
const limitArg = args.indexOf('--limit');
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;
const outArg = args.indexOf('--out');
const target = outArg >= 0 ? resolve(args[outArg + 1]) : out;
const inputArg = args.indexOf('--input-json');

if (inputArg >= 0) {
  const offlineCatalogue = JSON.parse(readFileSync(resolve(args[inputArg + 1]), 'utf8'));
  writeFileSync(target, formatGuideAudio(offlineCatalogue));
  console.log('wrote', target, 'entries', Object.keys(offlineCatalogue).length);
  process.exit(0);
}

const sleep = ms => new Promise(done => setTimeout(done, ms));
const UA = 'BirdAssistantBot/0.4.61 (https://github.com/bird-assistant/bird-assistant; course project)';

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  const header = lines[0].split(',');
  return lines.slice(1).map(line => {
    const cells = [];
    let cell = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (ch === ',' && !quoted) { cells.push(cell); cell = ''; }
      else cell += ch;
    }
    cells.push(cell);
    const row = {};
    header.forEach((name, index) => { row[name] = cells[index] ?? ''; });
    return row;
  });
}

async function requestJson(url, tries = 6) {
  for (let attempt = 0; attempt < tries; attempt++) {
    let response;
    try {
      response = await fetch(url, {headers: {'User-Agent': UA}});
    } catch {
      await sleep(4000 * (attempt + 1));
      continue;
    }
    if (response.ok) return response.json();
    if (response.status === 429 || response.status >= 500) {
      await sleep(10000 * (attempt + 1));
      continue;
    }
    throw new Error('HTTP ' + response.status + ' for ' + url);
  }
  throw new Error('rate limited: ' + url);
}

function plain(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

const extensionRank = {mp3: 0, wav: 1, ogg: 2, flac: 3, m4a: 4};

async function xenoCanto(wanted) {
  const titles = [];
  let continuation = '';
  for (;;) {
    const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
      format: 'json', maxlag: '5', action: 'query', list: 'categorymembers',
      cmtitle: 'Category:Xeno-canto', cmtype: 'file', cmlimit: '500',
      ...(continuation ? {cmcontinue: continuation} : {})
    });
    const body = await requestJson(url);
    for (const member of body.query?.categorymembers || []) titles.push(member.title);
    continuation = body.continue?.cmcontinue || '';
    if (!continuation) break;
    await sleep(1200);
  }
  const candidates = new Map();
  for (const title of titles) {
    const match = /^File:(.+?)\s+-\s+.+?XC(\d+)\.(mp3|ogg|wav|flac|m4a)$/i.exec(title);
    if (!match) continue;
    const binomial = match[1].replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ').toLowerCase();
    if (!wanted.has(binomial)) continue;
    if (!candidates.has(binomial)) candidates.set(binomial, []);
    candidates.get(binomial).push({title, binomial, ext: match[3].toLowerCase(), xc: match[2]});
  }
  const chosen = [];
  for (const list of candidates.values()) {
    list.sort((a, b) => (extensionRank[a.ext] ?? 9) - (extensionRank[b.ext] ?? 9));
    chosen.push(list[0]);
  }
  console.log('xeno-canto candidates:', candidates.size, 'chosen:', chosen.length);
  const metadata = new Map();
  for (let i = 0; i < chosen.length; i += 50) {
    const batch = chosen.slice(i, i + 50);
    const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
      format: 'json', maxlag: '5', action: 'query', prop: 'imageinfo',
      iiprop: 'url|size|mime|extmetadata|user', titles: batch.map(file => file.title).join('|')
    });
    const body = await requestJson(url);
    for (const page of Object.values(body.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      if (!info?.url) continue;
      const meta = info.extmetadata || {};
      metadata.set(String(page.title).replace(/^File:/, ''), {
        url: info.url,
        size: info.size || 0,
        mime: info.mime || '',
        credit: plain(meta.Artist?.value || meta.Credit?.value || info.user),
        license: plain(meta.LicenseShortName?.value || meta.UsageTerms?.value || ''),
        page: info.descriptionurl || ('https://commons.wikimedia.org/wiki/' + encodeURIComponent(page.title))
      });
    }
    await sleep(900);
  }
  const byBinomial = new Map();
  for (const file of chosen) {
    const info = metadata.get(file.title.replace(/^File:/, ''));
    if (!info) continue;    if (!/^audio\//.test(info.mime) && !['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(file.ext)) continue;
    byBinomial.set(file.binomial, {...file, ...info});
  }
  return byBinomial;
}

const soundTypes = new Set(['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/vnd.wave']);

function licenseLabel(url) {
  const match = /creativecommons\.org\/(?:licenses|publicdomain)\/([a-z0-9-]+)(?:\/([0-9.]+))?/i.exec(String(url));
  if (!match) return '';
  const code = match[1].toLowerCase() === 'zero' ? 'CC0' : 'CC ' + match[1].replace(/-/g, '-').toUpperCase();
  return match[2] ? code + ' ' + match[2] : code;
}

/**
 * GBIF aggregates the Xeno-canto and iNaturalist sound archives with a single
 * occurrence API and keeps each recording's licence and rights holder.
 */
async function gbifSound(scientific) {
  const match = await requestJson('https://api.gbif.org/v1/species/match?name=' + encodeURIComponent(scientific));
  if (!match?.usageKey || !['EXACT', 'NOMENCLATURE'].includes(String(match.matchType))) return null;
  const body = await requestJson('https://api.gbif.org/v1/occurrence/search?' + new URLSearchParams({
    taxonKey: String(match.usageKey), mediaType: 'Sound', limit: '20'
  }));
  const candidates = [];
  for (const occurrence of body.results || []) {
    for (const media of occurrence.media || []) {
      const type = String(media.format || '').toLowerCase();
      if (!soundTypes.has(type)) continue;
      const label = licenseLabel(media.license || occurrence.license);
      if (!label) continue;
      const url = String(media.identifier || '');
      if (!/^https:\/\//i.test(url)) continue;
      const source = /xeno-canto\.org/i.test(url) ? 'Xeno-canto' : /inaturalist/i.test(url) ? 'iNaturalist' : 'GBIF';
      const page = /^https:\/\//i.test(String(occurrence.references || '')) ? String(occurrence.references) : 'https://www.gbif.org/occurrence/' + occurrence.key;
      candidates.push({
        url, type, source, license: label,
        credit: plain(media.creator || media.rightsHolder || occurrence.publisher || ''),
        page
      });
    }
  }
  const rank = item => /mpeg|mp3|mp4|m4a|aac/.test(item.type) ? 0 : 1;
  candidates.sort((a, b) => rank(a) - rank(b) || (b.credit ? 1 : 0) - (a.credit ? 1 : 0));
  return candidates[0] || null;
}

const rows = parseCsv(readFileSync(resolve(catalogDir, 'avilist_v2026_cn.csv'), 'utf8'))
  .filter(row => String(row.enabled).toLowerCase() === 'true');
const byId = new Map(rows.map(row => [row.species_id, row]));
const recorded = JSON.parse(readFileSync(resolve(catalogDir, 'guide_gallery.json'), 'utf8'));
const species = Object.keys(recorded).map(id => byId.get(id)).filter(Boolean).slice(0, limit);
console.log('recorded species:', Object.keys(recorded).length, 'resolved:', species.length);

const wanted = new Set(species.map(row => row.scientific_name.toLowerCase()));
const xc = await xenoCanto(wanted);
console.log('xeno-canto binomials:', xc.size);

const catalog = {};
const counts = {xenoCanto: 0, gbif: 0, missing: 0};
const results = new Array(species.length);
let cursor = 0, done = 0;
async function resolveOne(index) {
  const row = species[index];
  const scientific = row.scientific_name;
  const xcHit = xc.get(scientific.toLowerCase());
  if (xcHit) {
    counts.xenoCanto++;
    return [row.species_id, {u: xcHit.url, s: 'Xeno-canto', c: xcHit.credit || 'Xeno-canto 录音者', l: xcHit.license || 'Wikimedia Commons', p: xcHit.page, m: xcHit.mime || ('audio/' + xcHit.ext)}];
  }
  const sound = await gbifSound(scientific).catch(error => {
    console.warn('GBIF failed', scientific, error.message);
    return null;
  });
  await sleep(120);
  if (!sound) { counts.missing++; return null; }
  counts.gbif++;
  return [row.species_id, {u: sound.url, s: sound.source, c: sound.credit || sound.source + ' 录音者', l: sound.license, p: sound.page, m: sound.type}];
}
async function worker() {
  for (;;) {
    const index = cursor++;
    if (index >= species.length) return;
    results[index] = await resolveOne(index);
    done++;
    if (done % 25 === 0) console.log(done, '/', species.length, counts);
  }
}
await Promise.all(Array.from({length: 4}, worker));
for (const entry of results) if (entry) catalog[entry[0]] = entry[1];

writeFileSync(target, formatGuideAudio(catalog));
console.log('wrote', target, 'entries', Object.keys(catalog).length, counts);
