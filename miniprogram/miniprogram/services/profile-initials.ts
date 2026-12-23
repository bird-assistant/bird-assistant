import {portraitPath,profilePortraits} from './profile-portraits';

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
  const value=typeof avatar==='string'?avatar.trim():'';
  // Profiles saved before the hosted artwork build can contain a local path.
  const stored=/^\/assets\/avatars\/([a-z-]+)\.(?:png|jpg)$/.exec(value);
  const key=stored&&profilePortraits.some(item=>item.id===stored[1])?stored[1]:value;
  const letters=!key||key.startsWith('portrait:')||key==='letter'||key===portraitPath('letter');
  return {initials:profileInitials(typeof name==='string'?name:''),letters,path:letters?'':key.includes('/')?key:portraitPath(key)};
}
