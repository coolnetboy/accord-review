import {build} from 'esbuild'
await build({
  entryPoints:['console/center.jsx'],outfile:'public/center.js',bundle:true,minify:true,format:'esm',
  legalComments:'inline',platform:'browser',target:['es2021'],define:{'process.env.NODE_ENV':'"production"'}
})
