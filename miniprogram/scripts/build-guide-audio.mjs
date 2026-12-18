#!/usr/bin/env node
/**
 * Builds the field-guide bird-voice catalogue.
 *
 * Each species keeps one licensed recording from every database that has
 * usable audio, so listeners can pick their playback source:
 *  1. Xeno-canto — queried through the GBIF Xeno-canto sound dataset.
 *  2. iNaturalist — queried through the GBIF iNaturalist research-grade dataset.
 *
 * Only https recordings with a recognizable CC/CC0 licence and a supported
 * audio format are kept. Both attribution and source page travel with every
 * recording. Species without a licensed recording are omitted so the client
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

const XENO_CANTO_DATASET = 'b1047888-ae52-4179-9dd5-5448ea342a24';
const INATURALIST_DATASET = '50c9509d-22c7-4a22-a47d-8c48425ef4a7';
const MAX_PER_SOURCE = 1;
const soundTypes = new Set(['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/vnd.wave']);

function licenseLabel(url) {
  const match = /creativecommons\.org\/(?:licenses|publicdomain)\/([a-z0-9-]+)(?:\/([0-9.]+))?/i.exec(String(url));
  if (!match) return '';
  const code = match[1].toLowerCase() === 'zero' ? 'CC0' : 'CC ' + match[1].replace(/-/g, '-').toUpperCase();
  return match[2] ? code + ' ' + match[2] : code;
}

/**
 * GBIF aggregates the Xeno-canto and iNaturalist sound archives while keeping
 * each recording's licence, recordist and source page. One dataset-specific
 * query per database guarantees every available source is offered, not only
 * whichever record happens to sort first.
 */
const formatRank = type => /mpeg|mp3|mp4|m4a|aac/.test(type) ? 0 : /wav/.test(type) ? 1 : 2;

async function sourceTracks(taxonKey, datasetKey, sourceLabel) {
  const body = await requestJson('https://api.gbif.org/v1/occurrence/search?' + new URLSearchParams({
    taxonKey: String(taxonKey), datasetKey, mediaType: 'Sound', limit: '30'
  }));
  const candidates = [];
  const seen = new Set();
  for (const occurrence of body.results || []) {
    for (const media of occurrence.media || []) {
      const type = String(media.format || '').toLowerCase();
      if (!soundTypes.has(type)) continue;
      const license = licenseLabel(media.license || occurrence.license);
      if (!license) continue;
      const url = String(media.identifier || '');
      if (!/^https:\/\//i.test(url) || seen.has(url)) continue;
      seen.add(url);
      const credit = plain(media.creator || media.rightsHolder || occurrence.recordedBy || occurrence.publisher || '');
      const page = /^https:\/\//i.test(String(occurrence.references || ''))
        ? String(occurrence.references)
        : 'https://www.gbif.org/occurrence/' + occurrence.key;
      candidates.push({u: url, s: sourceLabel, c: credit || sourceLabel + ' 录音者', l: license, p: page, m: type});
    }
  }
  candidates.sort((a, b) => formatRank(a.m) - formatRank(b.m));
  const picked = [];
  const credits = new Set();
  for (const candidate of candidates) {
    if (picked.length >= MAX_PER_SOURCE) break;
    if (picked.length && credits.has(candidate.c) &&
        candidates.some(other => !credits.has(other.c) && formatRank(other.m) <= formatRank(candidate.m) + 1)) continue;
    picked.push(candidate);
    credits.add(candidate.c);
  }
  return picked;
}

async function speciesTracks(row) {
  const match = await requestJson('https://api.gbif.org/v1/species/match?name=' + encodeURIComponent(row.scientific_name));
  if (!match?.usageKey || !['EXACT', 'NOMENCLATURE'].includes(String(match.matchType))) return [];
  const [xenoCanto, iNaturalist] = await Promise.all([
    sourceTracks(match.usageKey, XENO_CANTO_DATASET, 'Xeno-canto')
      .catch(error => { console.warn('Xeno-canto lookup failed', row.scientific_name, error.message); return []; }),
    sourceTracks(match.usageKey, INATURALIST_DATASET, 'iNaturalist')
      .catch(error => { console.warn('iNaturalist lookup failed', row.scientific_name, error.message); return []; }),
  ]);
  return [...xenoCanto, ...iNaturalist];
}

const rows = parseCsv(readFileSync(resolve(catalogDir, 'avilist_v2026_cn.csv'), 'utf8'))
  .filter(row => String(row.enabled).toLowerCase() === 'true');
const byId = new Map(rows.map(row => [row.species_id, row]));
const recorded = JSON.parse(readFileSync(resolve(catalogDir, 'guide_gallery.json'), 'utf8'));
const species = Object.keys(recorded).map(id => byId.get(id)).filter(Boolean).slice(0, limit);
console.log('recorded species:', Object.keys(recorded).length, 'resolved:', species.length);

const catalog = {};
const counts = {multiSource: 0, multiTrack: 0, single: 0, missing: 0};
const results = new Array(species.length);
let cursor = 0, done = 0;
async function resolveOne(index) {
  const row = species[index];
  const tracks = await speciesTracks(row).catch(error => {
    console.warn('GBIF failed', row.scientific_name, error.message);
    return [];
  });
  await sleep(100);
  if (!tracks.length) { counts.missing++; return null; }
  if (tracks.length > 1) {
    counts.multiTrack++;
    if (new Set(tracks.map(track => track.s)).size > 1) counts.multiSource++;
  } else counts.single++;
  return [row.species_id, tracks.length === 1 ? tracks[0] : tracks];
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
await Promise.all(Array.from({length: 5}, worker));
for (const entry of results) if (entry) catalog[entry[0]] = entry[1];

writeFileSync(target, formatGuideAudio(catalog));
console.log('wrote', target, 'entries', Object.keys(catalog).length, counts);
