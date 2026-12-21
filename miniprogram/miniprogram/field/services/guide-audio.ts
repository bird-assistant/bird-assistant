import {GUIDE_AUDIO,GUIDE_AUDIO_EXTRA,GuideAudio} from './guide-audio-catalog';

export type {GuideAudio};
export interface GuideAudioOption extends GuideAudio {label:string}

/** Missing entries mean no licensed recording was found; the UI must say so instead of guessing. */
export function guideAudio(speciesId:string):GuideAudio|null{
  return speciesId&&Object.prototype.hasOwnProperty.call(GUIDE_AUDIO,speciesId)?GUIDE_AUDIO[speciesId]:null;
}

/** The primary recording followed by every alternative source recording, in catalogue order. */
export function guideAudioTracks(speciesId:string):GuideAudio[]{
  const primary=guideAudio(speciesId);if(!primary)return [];
  const extra=speciesId&&Object.prototype.hasOwnProperty.call(GUIDE_AUDIO_EXTRA,speciesId)?GUIDE_AUDIO_EXTRA[speciesId]:[];
  return [primary,...extra];
}

/** Choices shown in the source selector; repeated databases are numbered so every button has a unique name. */
export function audioOptions(speciesId:string):GuideAudioOption[]{
  const tracks=guideAudioTracks(speciesId),totals=new Map<string,number>(),seen=new Map<string,number>();
  for(const track of tracks)totals.set(track.s,(totals.get(track.s)||0)+1);
  return tracks.map(track=>{
    const position=(seen.get(track.s)||0)+1;seen.set(track.s,position);
    const total=totals.get(track.s)||1;
    return {...track,label:total>1?track.s+' '+position:track.s};
  });
}

export function audioCredit(audio:GuideAudio){
  return [audio.s,audio.c,audio.l].filter(Boolean).join(' · ');
}
