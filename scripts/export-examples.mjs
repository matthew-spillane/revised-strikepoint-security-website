import { writeFile, mkdir } from 'node:fs/promises'
import { examples } from '../lib/examples.ts'
import { types, blank, template, exportText } from '../public/model.js'
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-')
for(const dir of ['templates','examples'])await mkdir(dir,{recursive:true})
for(const type of types){
 const source=exportText({...blank(type),body:template(type)})
 await writeFile('templates/'+slug(type)+'.md',source+'\n')
}
for(const p of examples)await writeFile('examples/'+slug(p.doc.title)+'.md',exportText(p.doc)+'\n')
