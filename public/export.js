import {html,$,icon,modal,openDialog,states,status} from './ui.js'
import {appear} from './center.js'
import {summarize,makeReport,ribbon} from './report.js'

const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'
const formatButton=(id,label,desc,d)=>`<button type="button" data-act="${id}" class="format ${id}">
  <span class="format-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span>
  <span><b>${label}</b><small>${desc}</small></span>${icon('download')}</button>`

function preview(project,scope,stats){
  const s=stats
  return `<div class="proof-top"><b><i>✓</i> 合见 ACCORD</b><span>designed by 笃问</span></div>
    <div class="proof-title">${ribbon()}<small>项目验收报告</small><b>${html(project.title)}</b><span>${html(scope)}</span></div>
    <div class="proof-stat"><b>${s.percentage}%</b><span>已通过　${s.passed} / ${s.total}</span></div>
    <div class="proof-track">${s.segments.map(k=>`<i style="width:${100*k.n/s.total}%;background:${k.color}"></i>`).join('')}</div>
    <div class="proof-lines">${s.segments.map(k=>`<div><i style="background:${k.color}"></i>${k.label}<b>${k.n} 项</b></div>`).join('')}</div>
    <div class="proof-foot"><span>协作记录</span><b>${s.records} 条</b></div>
    <i class="scanner"></i>`
}

export function openReport({project,board,src,list,title,matched,filtered}){
  const scopes=[{name:title,items:list}]
  if(filtered)scopes.push({name:'当前筛选结果',items:matched})
  if(list.length!==board.items.length)scopes.push({name:'整个项目',items:board.items})
  const pending=list.filter(t=>status(t)!=='passed')
  if(pending.length&&pending.length!==list.length)scopes.push({name:'清单内未通过项',items:pending})
  const choices=scopes.filter(s=>s.items.length)
  if(!choices.length){openDialog('导出验收报告','<p>当前没有可导出的验收项。</p>');return}
  openDialog('导出验收报告',`<div class="print-studio">
    <div class="proof-desk" aria-hidden="true"><div class="proof-stack"><div class="proof"></div></div></div>
    <div class="output-body">
      <div class="output-options">
        <label>导出范围<select id="exportScope">${choices.map((s,i)=>`<option value="${i}">${html(s.name)} · ${s.items.length} 项</option>`).join('')}</select></label>
        <small id="scopeStats" aria-live="polite"></small>
        <label class="image-switch"><input type="checkbox" checked id="reportPics">在图文报告中嵌入图片</label>
        ${formatButton('export','导出图文 HTML','离线阅读，可打印为 PDF','M5 3h10l4 4v14H5zM14 3v6h5M8 17v-3m4 3v-6m4 6v-2')}
        ${formatButton('csv','导出 CSV','适合用 Excel 筛选协作记录','M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11')}
        <small class="output-note">${icon('lock')}导出后可离线查看，请妥善保管。</small>
      </div>
      <div class="output-state" hidden></div>
    </div></div>`)
  modal.classList.add('report-dialog')
  modal.scrollTop=0
  const stage=$('.print-studio',modal),find=s=>$(s,stage)
  const select=find('#exportScope'),images=find('#reportPics'),options=find('.output-options'),state=find('.output-state')
  let job,asset,stats,lastFormat
  const release=()=>{
    if(!asset)return
    const old=asset
    asset=null
    setTimeout(()=>URL.revokeObjectURL(old),60000)
  }
  const close=()=>{job?.abort();release();modal.classList.remove('report-dialog')}
  modal.addEventListener('close',close,{once:true})
  const choice=()=>choices[+select.value]
  function update(){
    const {items,name}=choice()
    stats=summarize(items)
    const paper=find('.proof')
    paper.innerHTML=preview(project,name,stats)
    images.disabled=!stats.photos
    find('#scopeStats').textContent=`${stats.total} 个验收项　·　${stats.records} 条记录　·　${images.checked&&stats.photos?stats.photos+" 张图片":"不含图片"}`
    find('.export b').textContent=images.checked||!stats.photos?'导出图文 HTML':'导出文字 HTML'
    appear(paper)
  }
  select.onchange=images.onchange=update
  update()
  function panel(mode,markup){
    options.hidden=true
    stage.dataset.mode=mode
    state.hidden=false
    state.innerHTML=markup
    appear(state)
    state.querySelector('button,a')?.focus({preventScroll:true})
  }
  function reset(){
    job?.abort()
    job=null
    release()
    stage.dataset.mode=''
    options.hidden=false
    state.hidden=true
    state.innerHTML=''
    appear(options)
    select.focus({preventScroll:true})
  }
  const valid=c=>job===c&&!c.signal.aborted&&modal.open&&stage.isConnected
  async function start(format){
    if(job)return
    lastFormat=format
    const csv=format==='csv'
    const {items,name:title}=choice()
    const kind=csv?'CSV':'HTML'
    const token=new AbortController()
    job=token
    panel('working',`<small class="output-kicker">${kind}　/　${items.length} 个验收项</small>
      <h2>正在生成报告</h2>
      <div class="output-percent">0%</div>
      <div class="output-progress" role="progressbar" aria-label="生成报告" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      <div class="spread"><span id="reportStatus" role="status">准备验收数据</span><small class="output-count"></small></div>
      <button type="button" data-output="cancel" class="bare">取消导出</button>`)
    const bar=find('.output-progress')
    const progress=(fraction,text,count)=>{
      if(!valid(token))return
      const pct=Math.floor(fraction*100)
      find('.output-percent').textContent=pct+'%'
      bar.firstChild.style.transform='scaleX('+fraction+')'
      bar.setAttribute('aria-valuenow',String(pct))
      if(find('#reportStatus').textContent!==text)find('#reportStatus').textContent=text
      find('.output-count').textContent=count
    }
    try{
      const result=await makeReport({items,project,board,src,csv,title,stats,photos:!csv&&images.checked},token.signal,progress)
      if(!valid(token))return
      progress(1,'文件已生成',size(result.blob.size))
      find('[data-output=cancel]').disabled=true
      asset=URL.createObjectURL(result.blob)
      const save=document.createElement('a')
      save.download=result.name
      save.href=asset
      stage.appendChild(save);save.click();save.remove()
      const quiet=document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion:reduce)').matches
      // The file is already with the browser. Allow the final stroke to settle before showing actions.
      if(!quiet)await new Promise(r=>setTimeout(r,240))
      if(!valid(token))return
      job=null
      panel('done',`<span class="output-ok">${icon('check')}</span><h2 role="status">报告已生成</h2>
        <div class="output-file"><b>${html(result.name)}</b><small>${kind}　·　${size(result.blob.size)}　·　${items.length} 项</small></div>
        <p>已请求浏览器下载。${csv?'可用 Excel 打开表格。':'打开报告后，用浏览器打印功能即可另存为 PDF。'}</p>
        <div class="actions">${csv?'':`<a class="btn primary" target="_blank" rel="noopener" href="${asset}">${icon('arrow')}查看报告</a>`}<a class="btn ${csv?'primary':''}" data-repeat href="${asset}" download="${html(result.name)}">${icon('download')}再次下载</a></div>
        <button type="button" data-output="back" class="bare">继续导出</button>`)
      appear(find('.output-ok'),'check')
    }catch(err){
      if(!valid(token))return
      token.abort();job=null;release()
      panel('error',`<h2>报告未能生成</h2><p role="alert">${html(err.message||'请稍后重试。')}</p><div class="actions"><button type="button" class="primary" data-output="retry">重试</button><button type="button" data-output="back">返回设置</button></div>`)
    }
  }
  stage.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    e.stopPropagation()
    if(button.dataset.act)start(button.dataset.act)
    else if(button.dataset.output==='retry')start(lastFormat)
    else reset()
  }
}
