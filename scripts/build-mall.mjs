import {rolldown} from 'rolldown';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';

const source=new URL('../public/kaubamaja3d/atrium/',import.meta.url);
const bundle=await rolldown({
  input:{entry:fileURLToPath(new URL('entry.js',source)),'mall-cinema-worker':fileURLToPath(new URL('mall-cinema-worker.js',source))},
});
try{
  // Keep import.meta.url beside the existing media, fonts and worker entry.
  // Vite copies this public directory; bundle its module graph afterwards.
  const {output}=await bundle.write({
    dir:fileURLToPath(new URL('../dist/kaubamaja3d/atrium/',import.meta.url)),
    format:'es',entryFileNames:'[name].js',chunkFileNames:'[name]-[hash].js',minify:true,
  });
  const chunks=new Map(output.filter(file=>file.type==='chunk').map(file=>[file.fileName,file]));
  const preload=new Set();
  function visit(name){if(preload.has(name))return;preload.add(name);for(const dependency of chunks.get(name)?.imports||[])visit(dependency);}
  for(const name of chunks.get('entry.js').dynamicImports)visit(name);
  const html=new URL('../dist/kaubamaja3d/atrium/index.html',import.meta.url);
  const links=[...preload].map(name=>`  <link rel="modulepreload" href="./${name}">`).join('\n');
  await writeFile(html,(await readFile(new URL('index.html',source),'utf8')).replace('</head>',links+'\n</head>'));
  console.log(`Mall: ${output.filter(file=>file.type==='chunk').length} bundled modules`);
}finally{await bundle.close();}

// WebKit can delay async scripts behind a pending application module. This
// tiny classic entry is loaded first, before parsing the app's module graph.
const opening=await rolldown({input:fileURLToPath(new URL('opening.js',source))});
try{
  await opening.write({file:fileURLToPath(new URL('../dist/kaubamaja3d/atrium/opening-boot.js',import.meta.url)),format:'iife',name:'PoeruumOpening',minify:true});
}finally{await opening.close();}
