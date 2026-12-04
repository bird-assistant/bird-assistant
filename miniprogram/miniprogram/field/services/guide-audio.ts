import {GUIDE_AUDIO,GuideAudio} from './guide-audio-catalog';

export type {GuideAudio};

/** Missing entries mean no licensed recording was found; the UI must say so instead of guessing. */
export function guideAudio(speciesId:string):GuideAudio|null{
  return speciesId&&Object.prototype.hasOwnProperty.call(GUIDE_AUDIO,speciesId)?GUIDE_AUDIO[speciesId]:null;
}

export function audioCredit(audio:GuideAudio){
  return [audio.s,audio.c,audio.l].filter(Boolean).join(' · ');
}
