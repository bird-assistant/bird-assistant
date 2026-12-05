import {posix} from 'node:path';
/** Subpackages may use main-package resources, never another subpackage's resources. An explicit main-package async component placeholder is handled separately. Page navigation is not a resource import. */
export function assertPackageReference(source,target,roots){
 const rootOf=path=>roots.find(root=>path===root||path.startsWith(root+'/'))||'';
 const normalized=posix.normalize(target.replace(/^\//,'')),from=rootOf(source),to=rootOf(normalized);
 if(to&&from!==to)throw Error('Cross-subpackage resource: '+source+' -> '+normalized);
}
export function checkPackageBoundaries(files,read,roots){
 for(const source of files){
  if(!/\.(ts|json|wxml|wxss)$/.test(source))continue;
  const text=read(source),reference=value=>{if(!value.startsWith('/')&&!value.startsWith('.'))return;const target=value.startsWith('/')?value.slice(1):posix.join(posix.dirname(source),value);assertPackageReference(source,target,roots);};
  if(source.endsWith('.ts'))for(const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*)['"]([^'"]+)['"]/g))reference(match[1]);
  if(source.endsWith('.json')){const config=JSON.parse(text);for(const [name,value]of Object.entries(config.usingComponents||{})){const asyncMain=!roots.some(root=>source.startsWith(root+'/'))&&config.componentPlaceholder?.[name]==='view';if(!asyncMain)reference(value);}}
  if(source.endsWith('.wxml'))for(const match of text.matchAll(/\b(?:src|poster)=["']([^"']+)["']/g))reference(match[1]);
  if(source.endsWith('.wxss'))for(const match of text.matchAll(/(?:@import\s+|url\(\s*)["']([^"']+)["']/g))reference(match[1]);
 }
}
