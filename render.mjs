import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const text=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const proof=JSON.parse(text('evidence/index.json')).verified;
const body='const proof='+JSON.stringify(proof)+';\n'+['rules.mjs','cases.mjs','catalog.mjs','interact.js'].map(x=>text(x).replace(/^export /gm,'')).join('\n');
if (body.toLowerCase().includes('</script'))throw Error('Do not close the script');
const page=text('page.html').replace('/*INLINE*/',()=>body);
writeFileSync(fileURLToPath(new URL('review.html',import.meta.url)),page);
const {strings,notes,cards}=JSON.parse(text('english.json'));
function translate(s){
  for(const [from,to] of [...strings].sort((a,b)=>b[0].length-a[0].length))s=s.replaceAll(from,()=>to);
  if(/[\u3400-\u9fff]/u.test(s))throw Error('Missing English phrase: '+s.match(/.{0,12}[\u3400-\u9fff].{0,18}/u)[0]);
  return s;
}
// Translate the interface only. The original source notes remain visible in the raw JSON.
const ui=translate(text('interact.js').replaceAll("'+e.note+'","'+notes[Number(e.lot.slice(1))-1]+'"));
const enbody='const proof='+JSON.stringify(proof)+';const notes='+JSON.stringify(notes)+';const catalog='+JSON.stringify(cards)+';\n'+
  ['rules.mjs','cases.mjs'].map(x=>text(x).replace(/^export /gm,'')).join('\n')+'\n'+ui;
if(enbody.toLowerCase().includes('</script'))throw Error('Unexpected tag');
const english=translate(text('page.html')).replace('lang="zh-Hant"','lang="en"').replace('/*INLINE*/',()=>enbody);
writeFileSync(fileURLToPath(new URL('review.en.html',import.meta.url)),english);
