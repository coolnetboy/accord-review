// Each request stays below the same body limit as an annotated screenshot.
const chunk=2*1024*1024
const key=(pid,k)=>'documents/'+pid+'/'+k
const signature=(ctx,name,size,index,k,until)=>ctx.sign(JSON.stringify(['attachment',ctx.pid,ctx.id,name,size,index,k,until]))
function validate({fail},name,size){
  if(typeof name!=='string'||name.length>150||/[\u0000-\u001f\u007f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(name)||!/^.+\.(pdf|docx|xlsx|pptx|txt|md|csv)$/i.test(name))fail('请上传 PDF、DOCX、XLSX、PPTX、TXT、MD 或 CSV 文件')
  if(!Number.isSafeInteger(size)||size<1||size>25*1024*1024)fail('文件不能为空，最大 25 MB')
}
// Failed or abandoned uploads are never linked to a release. On the next upload,
// reclaim parts once their receipts have been expired for at least 30 minutes.
async function sweep({db,pid,releases}){
  if(!db.list)return
  const prefix=key(pid,'')
  const live=new Set(releases.flatMap(r=>r.file?.parts||[]))
  const cutoff=Date.now()-60*60*1000
  const {blobs}=await db.list()
  const unused=blobs.filter(b=>{
    if(!b.key.startsWith(prefix))return false
    const k=b.key.slice(prefix.length)
    return /^\d{13}-[a-f0-9]{36}$/.test(k)&&Number(k.slice(0,13))<cutoff&&!live.has(k)
  })
  await Promise.all(unused.slice(0,26).map(b=>db.delete(b.key)))
}
export async function filePart(ctx){
  const {db,pid,q,uid,json,fail}=ctx
  const {name,size,index,bytes}=q
  validate(ctx,name,size)
  if(!Number.isSafeInteger(index)||index<0||index>=Math.ceil(size/chunk)||typeof bytes!=='string')fail('文件分片无效')
  const b=Buffer.from(bytes,'base64')
  if(b.length!==Math.min(size-index*chunk,chunk))fail('文件大小不符，请重新选择文件')
  if(!index){
    const ext=name.split('.').pop().toLowerCase()
    if(ext==='pdf'&&b.toString('ascii',0,5)!=='%PDF-'||
      ['docx','xlsx','pptx'].includes(ext)&&b.toString('hex',0,4)!=='504b0304'||
      ['txt','md','csv'].includes(ext)&&b.includes(0))fail('文件内容与格式不符，请检查文件（文本请使用 UTF-8）')
  }
  if(!index)await sweep(ctx).catch(()=>console.error('Deferred upload cleanup'))
  const k=Date.now()+'-'+uid(),until=Date.now()+30*60*1000
  await db.set(key(pid,k),b)
  return json({k,until,proof:signature(ctx,name,size,index,k,until)})
}
export async function attachment(ctx,file){
  const {name,size,parts}=file||{}
  validate(ctx,name,size)
  if(!Array.isArray(parts)||parts.length!==Math.ceil(size/chunk)||parts.some((p,i)=>!p||!Number.isSafeInteger(p.until)||p.until<=Date.now()||
    p.proof!==signature(ctx,name,size,i,p.k,p.until)))ctx.fail('文件未完整上传或已过期，请重新选择文件')
  if(ctx.db.getMetadata){
    const found=await Promise.all(parts.map(p=>ctx.db.getMetadata(key(ctx.pid,p.k))))
    if(found.some(x=>!x))ctx.fail('文件分片已失效，请重新上传')
  }
  return {name,size,parts:parts.map(p=>p.k)}
}
export async function download({q,db,pid,forbid,fail},release){
  const f=release?.file,i=Number(q.part)
  if(!f||!Number.isSafeInteger(i)||!f.parts[i]||String(release.fileVersion)!==q.v)forbid()
  const bytes=await db.get(key(pid,f.parts[i]),{type:'arrayBuffer'})
  if(!bytes)fail('文件已移除，请刷新清单',404)
  return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="part.bin"',
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
}
export async function purgeFile(db,pid,old,releases){
  if(!old)return
  const used=new Set(releases.flatMap(r=>r.file?.parts||[]))
  await Promise.all(old.parts.filter(k=>!used.has(k)).map(async k=>{
    try{await db.delete(key(pid,k))}catch{console.error('File part cleanup failed',k)}
  }))
}
