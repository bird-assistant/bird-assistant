import {portraitPath} from './profile-portraits';

/** English names use one initial; Chinese names use up to two leading Han characters. */
export function profileInitials(name:string){
  const text=Array.from(name.trim());
  if(!text.length)return '鸟';
  if(/^[A-Za-z]$/.test(text[0]))return text[0].toUpperCase();
  if(/^[\u3400-\u9fff]$/.test(text[0]))return text[0]+(text[1]&&/^[\u3400-\u9fff]$/.test(text[1])?text[1]:'');
  return text[0];
}

/** Keep missing avatar values out of the image loader. */
export function profileAvatar(avatar:unknown,name:unknown){
  const key=typeof avatar==='string'?avatar.trim():'';
  const letters=!key||key.startsWith('portrait:')||key==='letter'||key==='/assets/avatars/letter.png';
  return {initials:profileInitials(typeof name==='string'?name:''),letters,path:letters?'':key.includes('/')?key:portraitPath(key)};
}
