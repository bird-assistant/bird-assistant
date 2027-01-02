// Stage classic scripts separately. Preserve global names, loading order and
// original bytes for code that already runs on Android 9's stock WebView.
const fs=require('node:fs'), {join}=require('node:path'), esbuild=require('esbuild')
const [src,dest]=process.argv.slice(2)
for(const name of fs.readdirSync(src).filter(n=>n.endsWith('.js'))){
  const input=fs.readFileSync(join(src,name),'utf8')
  const emit=target=>esbuild.transformSync(input,{sourcefile:name,target,charset:'utf8',legalComments:'none'}).code
  const code=emit('chrome66')
  if(code!==emit('esnext')){
    const strict=code.replace(/^"use strict";/,"'use strict';")
    if(input.startsWith("'use strict';")&&!strict.startsWith("'use strict';"))throw Error(name+' lost strict mode')
    fs.writeFileSync(join(dest,name),strict)
  }
}
