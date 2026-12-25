// The game's own characters as .glb files, saved in the folder this runs in.
// Needs the dev server on port 5199 (npx vite --port 5199).
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('console',m=>console.log(m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:5199/robots.txt');
await p.setContent('<html></html>');
const src=`import * as THREE from '/node_modules/.vite/deps/three.js';`;
await p.goto('http://localhost:5199/tactica',{waitUntil:'domcontentloaded'});
const r=await p.evaluate(async()=>{
 const A=await import('/src/tactica/pieces/attacks.js'),C=await import('/src/tactica/pieces/carved.js');
 const {GLTFExporter}=await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js').catch(e=>{console.log(e.message);return {}});
 await C.loadCarved(60000);const out={};
 for(const col of ['white','black'])for(const k of ['pawn','knight','bishop','rook','queen','king']){
  const m=C.carve(A.BUILD[k](col),k,col);
  m.traverse(o=>{if(o.isMesh){if(o.material.isShaderMaterial||o.material.transparent){console.log(k,'transp',o.name,o.parent.name,o.material.type)}}});
  let c=A.clipsFor(k);const an=['idle','attack'].map(n=>c[n]).filter(Boolean);
  if(col==='white')console.log(k,Object.keys(c).join(),an.map(a=>a.duration).join());
  const buf=await new GLTFExporter().parseAsync(m,{binary:true,animations:col==='white'?an:[],onlyVisible:false});
  let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));out[k+'_'+col]=btoa(s);
 }return out});
for(const k in r){fs.writeFileSync(k+'.glb',Buffer.from(r[k],'base64'));console.log(k,r[k].length)}
await b.close()})();
