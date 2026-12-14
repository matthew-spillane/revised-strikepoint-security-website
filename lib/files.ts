import {insist} from './domain.ts'
import {createRequire} from 'node:module'
import type SharpFactory from 'sharp'

export const mime:Record<string,string>={png:'image/png',jpg:'image/jpeg',webp:'image/webp',txt:'text/plain',csv:'text/csv',json:'application/json'}
export async function checkFile(file:File){
 insist(file.size>0&&file.size<=3145728,'Use files up to 3 MiB.',413)
 const ext=file.name.split('.').at(-1)!.toLowerCase().replace(/^jpeg$/,'jpg')
 insist(Object.hasOwn(mime,ext)&&file.name.includes('.')&&(!file.type||file.type===mime[ext]||(ext==='csv'&&file.type==='application/vnd.ms-excel')),'Only PNG, JPEG, WebP, plain text, CSV or JSON files are accepted.')
 const bytes=Buffer.from(await file.arrayBuffer())
 let ok=false
 if(ext==='png'){
  ok=bytes.length>44&&bytes.subarray(0,16).toString('hex')==='89504e470d0a1a0a0000000d49484452'&&bytes.subarray(-8).toString('hex')==='49454e44ae426082'&&bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=36000000
 }else if(ext==='jpg'){
  ok=bytes.length>16&&bytes.subarray(0,3).toString('hex')==='ffd8ff'&&bytes.subarray(-2).toString('hex')==='ffd9'&&bytes.includes(Buffer.from([0xff,0xda]))
 }else if(ext==='webp'){
  ok=bytes.length>24&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(4)===bytes.length-8&&/^WEBPVP8[ LX]$/.test(bytes.toString('ascii',8,16))
 }else{
  try{
   const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
   if(ext==='json')JSON.parse(s)
   ok=!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|<\s*(?:!doctype|html|script|svg|iframe|object|embed)\b/i.test(s)
   if(ext==='csv')ok=ok&&!/(^|[,;\n\r])\s*"?\s*[=+@-]/.test(s)
  }catch{ok=false}
 }
 insist(ok,'File content did not pass validation. Check format, encoding, and spreadsheet formulas.')
 let clean:Buffer=bytes
 if(mime[ext].startsWith('image/')){
  // Decode the entire image with bounded dimensions. Re-encode without metadata,
  // extra frames, trailing bytes, EXIF location data or non-image payloads.
  const requirePackage=createRequire(import.meta.url)
  let sharp:typeof SharpFactory|undefined
  try{sharp=requirePackage('sharp')}catch{}
  insist(sharp,'Image uploads require the sharp dependency. Run npm install.',503)
  const sanitized=await sharp(bytes,{limitInputPixels:36000000,failOn:'warning'}).rotate().toBuffer().catch(()=>null)
  insist(sanitized,'Image could not be decoded safely.')
  insist(sanitized.length<=3145728,'Re-encoded image is too large. Reduce its dimensions.',413)
  clean=sanitized
 }
 return {ext,bytes:clean,name:file.name.replace(/[^a-zA-Z0-9_. -]/g,'_').slice(-105)}
}
