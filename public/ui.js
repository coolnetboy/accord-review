import {appear} from './center.js'
export const brand='<div class="brand"><span class="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="12" fill="#315aea" stroke="none"/><path opacity=".62" pathLength="1" d="M11 12h7M23 28h6"/><path pathLength="1" d="M11 20l6 6 12-13"/></svg></span><div class="lockup"><div class="wordmark">合见 <span>ACCORD</span></div><div class="signature">designed by 笃问</div></div></div>'
export const $=(s,parent=document)=>parent.querySelector(s)
export const $$=(s,parent=document)=>[...parent.querySelectorAll(s)]
export const html=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const time=t=>new Date(t).toLocaleString('zh-CN',{hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const paths={
  bell:'M18 8a6 6 0 1 0-12 0c0 6-2 7-3 9h18c-1-2-3-3-3-9M10 21a3 3 0 0 0 4 0',seen:'M2 13l5 5L18 6M12 16l2 2 8-9',
  building:'M3 21h18M5 21V4h10v17M15 9h5v12M8 8h1m2 0h1M8 12h1m2 0h1M8 16h1m2 0h1',down:'M6 9l6 6 6-6',
  check:'M5 12l4 4L20 5',plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18L18 6',
  arrow:'M4 20L20 4M8 4h12v12',next:'M9 6l6 6-6 6',prev:'M15 6l-6 6 6 6',
  search:'M11 19a8 8 0 1 0 0-16 8 8 0 1 0 0 16M17 17l5 5',
  upload:'M4 16v4h16v-4M12 16V3M6 9l6-6 6 6',download:'M4 16v4h16v-4M12 3v13M6 10l6 6 6-6',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  refresh:'M20 4v6h-6M4 20v-6h6M20 10a8.4 8.4 0 0 0-15-3M4 14a8.4 8.4 0 0 0 15 3',
  users:'M9 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8M2 20a7 5 0 0 1 14 0M16 4a4 4 0 0 1 0 8M17 15q5 1 5 5',
  edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',comment:'M4 4h16v13H9l-5 4zM8 9h8M8 13h4',
  flag:'M5 21V4c4-5 10 5 15 0v11c-5 5-11-5-15 0',
  rounds:'M12 3l10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  logout:'M10 4H4v16h6M8 12h13M16 7l5 5-5 5',settings:'M3 6h4M11 6h10M3 18h10M17 18h4M7 4h4v4H7zM13 16h4v4h-4z',
  pen:'M3 16c3-9 4-14 7-12S2 21 7 20s6-12 9-10-5 9 5 7',rectangle:'M3 5h18v14H3z',
  text:'M5 8V4h14v4M12 4v16M8 20h8',undo:'M4 11h11a5 5 0 0 1 0 10h-3M9 5l-6 6 6 6',
  zoom:'M10 17a7 7 0 1 0 0-14 7 7 0 1 0 0 14M16 16l6 6M7 10h6M10 7v6'
}
export function icon(k){return paths[k]?`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`:''}
export function btn(key,title,ic='',cls='',value='',extra=''){
  return `<button type="button" data-act="${key}" data-value="${html(value)}" class="${cls}" ${extra}>${icon(ic)}${title}</button>`
}
export const closeButton=()=>btn('close','','close','bare icon','','aria-label="关闭"')
export const modal=$('#modal')
export function openDialog(title,content,wide=false){
  modal.className=wide?'wide':''
  modal.innerHTML=`<div class="dialog-head"><h2>${html(title)}</h2>${closeButton()}</div><div class="dialog-body"><div class="alert" role="alert"></div>${content}</div>`
  if(!modal.open)modal.showModal()
  appear(modal)
}
export function zoom(src){
  const d=$('#light')
  d.innerHTML=`<div class="dialog-head"><b>点击图片切换原始尺寸</b>${closeButton()}</div><div class="viewer"><img src="${html(src)}" alt="截图预览"></div>`
  $('img',d).onclick=e=>e.target.classList.toggle('full')
  d.showModal()
}
let timer
export function notice(s){
  const n=$('#notice')
  n.hidden=false;n.textContent=s;appear(n,'success')
  clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,3600)
}
export function showError(e){
  const text=e.message||'操作未完成，请稍后再试'
  const box=$('dialog[open] .alert')||$('#app .alert')
  if(box){box.textContent=text;box.scrollIntoView({block:'nearest'})}
  else notice(text)
}
export async function copy(s){
  try{await navigator.clipboard.writeText(s);notice('已复制成员链接，收件人需有该项目权限')}
  catch{prompt('复制链接',s)}
}
export const roles={admin:'管理员',team:'交付方',developer:'开发人员',client:'甲方验收',viewer:'只读',none:'无权限'}
export const states={pending:'待验收',blocked:'历史讨论',issue:'待修改',doing:'修改中',ready:'待发布',retest:'待复验',passed:'已通过'}
export const labels={assign:'分配任务',comment:'讨论回复',block:'历史讨论',pass:'验收通过',issue:'要求修改',start:'开始修改',ready:'已修复，待发布',send:'发起复验',release:'发布复验批次',create:'新增事项',reopen:'重新发起验收'}
export const status=t=>t.events.at(-1)?.status||'pending'
export const version=t=>t.events.at(-1)?.version||1
export const badge=s=>`<span class="status ${s}"><i class="dot"></i>${states[s]}</span>`
