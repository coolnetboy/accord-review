import {$,html,btn,icon} from './ui.js'
const chunk=2*1024*1024
export function fileInput(existing,required=false){
  return `<div class="file-field">${fileButton(existing)}
    <label class="file-zone" for="releaseFile">
      <input type=file id=releaseFile accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv" ${required?'required':''}>
      ${icon('upload')}<span><strong>${existing?.file?'替换修改说明':'修改说明文件'}${required?'':'（选填）'}</strong> · 点击选择或拖入文件<br>
      <small>单个文件，最大 25 MB · PDF / DOCX / XLSX / PPTX / TXT / MD / CSV</small></span>
    </label>
    <div class="chosen-file spread" hidden><span class=grow></span><button type=button class="tiny bare clear-file">移除</button></div>
    <div role=alert class=file-error></div>
    ${existing?.file?'<label class=choice><input type=checkbox name=removeFile>移除原文件</label>':''}
    <p class=accent id=fileProgress aria-live=polite></p></div>`
}
export function bindFile(form){
  const input=$('#releaseFile',form)
  if(!input)return
  const field=$('.file-field',form),zone=$('.file-zone',form)
  const chosen=$('.chosen-file',form),error=$('.file-error',form),remove=$('[name=removeFile]',form)
  const label=$('span',chosen)
  function accept(files){
    if(input.disabled)return
    const file=files[0]
    let message=''
    if(files.length>1)message='每批只支持一份文件，请重新选择。'
    else if(file&&!/\.(pdf|docx|xlsx|pptx|txt|md|csv)$/i.test(file.name))message='不支持此格式，请选择上方列出的文件。'
    else if(file&&(!file.size||file.size>25*1024*1024))message='文件不能为空，最大 25 MB。'
    error.textContent=message
    chosen.hidden=!file||!!message
    if(chosen.hidden){input.value='';label.textContent='';return}
    if(files!==input.files){
      const transfer=new DataTransfer()
      transfer.items.add(file)
      input.files=transfer.files
    }
    if(remove)remove.checked=false
    label.textContent=file.name+' · '+(file.size>=1048576?(file.size/1048576).toFixed(1)+' MB':Math.ceil(file.size/1024)+' KB')
  }
  input.onchange=()=>accept(input.files)
  $('.clear-file',field).onclick=()=>accept([])
  if(remove)remove.onchange=()=>{if(remove.checked)accept([])}
  field.ondragover=e=>{
    e.preventDefault()
    if(input.disabled)return
    e.dataTransfer.dropEffect='copy'
    zone.classList.add('hover')
  }
  field.ondragleave=e=>{if(!field.contains(e.relatedTarget))zone.classList.remove('hover')}
  field.ondrop=e=>{
    e.preventDefault()
    zone.classList.remove('hover')
    if(e.dataTransfer.files.length)accept(e.dataTransfer.files)
  }
}
export function fileButton(r){
  if(!r?.file)return ''
  const {name,size}=r.file
  return btn('getFile',html(name)+' · '+(size>=1048576?(size/1048576).toFixed(1)+' MB':Math.ceil(size/1024)+' KB'),'download','tiny soft document-link',r.id)
}
function base64(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result.split(',')[1])
    r.onerror=()=>reject(Error('无法读取文件'))
    r.readAsDataURL(blob)
  })
}
export async function uploadFile(form,values,pid,request){
  const input=$('#releaseFile',form)
  const file=input?.files[0]
  if(!file)return
  if(values.removeFile)throw Error('请取消勾选「移除原文件」，再上传替换文件。')
  if(file.size>25*1024*1024||!file.size)throw Error('文件不能为空，最大 25 MB。')
  const info=$('#fileProgress',form),parts=[]
  const button=$('[type=submit]',form)
  button.disabled=input.disabled=true
  try{
    for(let offset=0;offset<file.size;offset+=chunk){
      if(!form.isConnected||!form.closest('dialog').open)throw Error('已取消提交')
      info.textContent='正在上传 '+Math.round(offset/file.size*100)+'%'
      const bytes=await base64(file.slice(offset,offset+chunk))
      const r=await request({op:'filePart',pid,name:file.name,size:file.size,index:parts.length,bytes})
      if(!r)throw Error('请重新登录')
      parts.push(r)
    }
    if(!form.isConnected||!form.closest('dialog').open)throw Error('已取消提交')
    values.file={name:file.name,size:file.size,parts}
    info.textContent='上传完成，正在保存…'
  }finally{button.disabled=input.disabled=false;info.textContent=''}
}
export async function getFile(button,r,endpoint){
  if(!r?.file)throw Error('文件已变更，请刷新后重试。')
  const old=button.innerHTML,parts=[]
  button.disabled=true
  try{
    for(let i=0;i<Math.ceil(r.file.size/chunk);i++){
      button.textContent='下载中 '+Math.round(i*chunk/r.file.size*100)+'%'
      const res=await fetch(endpoint+'&file='+r.id+'&part='+i+'&v='+r.fileVersion,{cache:'no-store'})
      if(!res.ok||!res.headers.get('Content-Type')?.startsWith('application/octet-stream'))throw Error('无权访问或文件已变更，请刷新清单。')
      parts.push(await res.arrayBuffer())
    }
    const blob=new Blob(parts,{type:'application/octet-stream'})
    if(blob.size!==r.file.size)throw Error('文件不完整，请重新下载。')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob);link.download=r.file.name
    document.body.append(link);link.click();link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  }finally{button.innerHTML=old;button.disabled=false}
}
