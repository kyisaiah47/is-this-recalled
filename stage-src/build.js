// Bundles src/ and three.js into ../public/stage.js: npm install && npm run build
import {build} from 'esbuild'
import {statSync} from 'node:fs'
await build({entryPoints:['src/stage.js'],bundle:true,minify:true,format:'esm',outfile:process.argv[2]||'../public/stage.js'})
const bytes=statSync(process.argv[2]||'../public/stage.js').size
console.log(bytes,'bytes')
if(bytes>=800000) throw Error('Stage too large')
