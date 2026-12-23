import {appear} from './center.js'
import {$,$$,html,icon,btn,closeButton,showError} from './ui.js'
const editor=$('#editor')
export function attachments(){
  return `<input type=file accept="image/png,image/jpeg,image/webp" multiple hidden>
    <button type=button class="drop" data-act="upload">${icon('upload')}<span>上传、拖入或粘贴截图<br><small>最多 5 张 · 点击缩略图标注</small></span></button>
    <div class="attachments"></div>`
}
export function renderPics(container,draft){
  const el=$('.attachments',container)
  if(!el)return
  el.innerHTML=draft.pics.map((url,i)=>`<div class=attachment>
    ${btn('annotate',`<img src="${url}" alt="标注截图 ${i+1}"><span>标注</span>`,'','thumb',i)}
    ${btn('remove','','close','remove',i,'aria-label="移除截图"')}</div>`).join('')
}
async function canvasFor(input,max=2200){
  const pic=new Image()
  const blob=typeof input!=='string'
  if(blob&&(!/^image\/(png|jpeg|webp)$/i.test(input.type)||input.size>18000000))throw Error('仅支持 18 MB 以内的 PNG、JPG、WebP 图片')
  pic.src=blob?URL.createObjectURL(input):input
  try{await pic.decode()}catch{throw Error('图片无法读取，请换一张截图')}
  finally{if(blob)URL.revokeObjectURL(pic.src)}
  const c=document.createElement('canvas')
  const scale=Math.min(1,max/Math.max(pic.width,pic.height))
  c.width=Math.max(1,Math.round(pic.width*scale));c.height=Math.max(1,Math.round(pic.height*scale))
  const g=c.getContext('2d')
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(pic,0,0,c.width,c.height)
  return c
}
export async function pack(pics){
  if(!pics.length)return []
  if(pics.join('').length<3860000)return pics.map(x=>x.split(',')[1])
  const result=[]
  for(const src of pics){
    let s
    for(const width of [1900,1550,1200,900]){
      const c=await canvasFor(src,width)
      s=c.toDataURL('image/jpeg',.81).split(',')[1]
      if(s.length<3800000/pics.length)break
    }
    result.push(s)
  }
  if(result.join('').length>3900000)throw Error('图片过大，请减少数量')
  return result
}
export function bindPics(container,draft,afterUpload){
  const file=$('input[type=file]',container),drop=$('.drop',container)
  if(!file)return
  renderPics(container,draft)
  async function add(files){
    if(!files.length)return
    if(files.length+draft.pics.length>5)throw Error('每次最多 5 张截图')
    if(draft.busy)throw Error('图片正在读取，请稍候')
    draft.busy=true
    const added=[]
    try{
      for(const f of files)added.push((await canvasFor(f)).toDataURL('image/jpeg',.94))
      draft.pics.push(...added)
    }finally{draft.busy=false;renderPics(container,draft);file.value=''}
    if(afterUpload&&container.isConnected&&!editor.open)await afterUpload(draft.pics.length-added.length)
  }
  file.onchange=()=>add([...file.files]).catch(showError)
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('hover')}
  drop.ondragleave=()=>drop.classList.remove('hover')
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('hover');add([...e.dataTransfer.files]).catch(showError)}
  container.addPictures=add
}
export async function draw(source,save,previous,quick=null){
  let base=previous?.base||source
  let original=await canvasFor(base,2500)
  if(quick&&!quick.form.isConnected)return
  editor.classList.toggle('quick-editor',!!quick)
  editor.innerHTML=`<div class="dialog-head"><h3>${quick?'截图批注':'标注截图'}</h3>${quick?'<small class="quick-tip">直接在图上标注，或在下方填写评论</small>':''}${closeButton()}</div>
    <div class="tools">${[['rectangle','框选'],['arrow','箭头'],['pen','画笔'],['text','文本框']].map(([k,t])=>btn('tool',t,k,'',k)).join('')}
    <input type=color value="#ef382f" aria-label="标注颜色"><select aria-label="文本字号" hidden><option value="14">小号</option><option value="18" selected>中号</option><option value="24">大号</option></select>
    ${btn('undo','撤销','undo','bare')}</div>
    <div class=draw-area><div class=draw-stage><canvas></canvas><div class=text-box hidden>
      <div class=text-handles><button type=button class=move-text title="拖动文本框" aria-label="拖动文本框">✥ 移动</button>
      ${btn('deleteText','删除')}${btn('doneText','完成')}</div>
      <textarea aria-label="截图标注文字" rows=1 maxlength=600 placeholder="输入文字" spellcheck=false></textarea>
      <button type=button class=size-text aria-label="调整文本框宽度" title="拖动调整宽度"></button>
    </div></div></div>
    ${quick?quick.html:''}
    <div class="tools editor-footer"><small class="grow draw-help" aria-live=polite></small>
    ${quick?btn('keep','保存至草稿')+btn('sendQuick',quick.label,'check','primary'):btn('close','取消')+btn('keep','保存标注','check','primary')}</div>`
  const find=s=>$(s,editor)
  const c=find('canvas'),g=c.getContext('2d'),box=find('.text-box'),input=find('textarea')
  const color=find('input[type=color]'),size=find('select'),help=find('.draw-help')
  const handles=find('.text-handles'),undo=find('[data-act=undo]')
  c.width=original.width;c.height=original.height
  let tool='rectangle',current=null,editing=null,ops=previous?.ops.slice()||[],index=-1
  let switching=false
  const frames=quick?.sources.map(url=>({url,layers:quick.layers.get(url)}))
  function stash(){
    if(!quick)return
    const frame=frames[quick.position]
    frame.layers={base,ops:ops.slice()}
    frame.url=ops.length?c.toDataURL('image/jpeg',.94):base
  }
  async function jump(i){
    if(i===quick.position||current||switching||!finish())return
    switching=true
    try{
      stash()
      const frame=frames[i],next=frame.layers?.base||frame.url
      original=await canvasFor(next,2500)
      if(!editor.open)return
      base=next;ops=frame.layers?.ops.slice()||[];quick.position=i
      history.length=0
      c.width=original.width;c.height=original.height
      for(const button of $$('[data-act=frame]',editor))button.setAttribute('aria-pressed',String(+button.dataset.value===i))
      select(tool);paint()
    }finally{switching=false}
  }
  const history=[],scale=()=>c.width/c.getBoundingClientRect().width
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
  const font=(a,s=1)=>`bold ${a.font/s}px "Microsoft YaHei",sans-serif`
  function layout(a){
    const pad=a.font*.32,step=a.font*1.4,lines=[]
    g.font=font(a)
    for(const block of a.text.split('\n')){
      let line=''
      for(const ch of block){
        if(line&&g.measureText(line+ch).width>a.w-2*pad){lines.push(line);line=''}
        line+=ch
      }
      lines.push(line)
    }
    return {pad,step,lines,height:step*lines.length+2*pad}
  }
  function fit(){
    if(!editing)return
    const a=editing,s=scale()
    a.text=input.value.replaceAll('\t','    ')
    a.w=clamp(a.w,Math.min(106*s,c.width),c.width)
    const {pad,step,height}=layout(a)
    a.x=clamp(a.x,0,c.width-a.w)
    a.y=clamp(a.y,0,c.height-height)
    Object.assign(box.style,{left:a.x/s+'px',top:a.y/s+'px',width:a.w/s+'px'})
    Object.assign(input.style,{font:font(a,s),lineHeight:step/s+'px',padding:pad/s+'px',color:a.color,height:Math.min(height,c.height)/s+'px'})
    handles.classList.toggle('below',a.y/s<37)
    handles.style.left=clamp(a.x/s,0,c.width/s-handles.offsetWidth)-a.x/s+'px'
    help.textContent=height>c.height?'文字超出图片，请缩小字号、加宽文本框或精简文字。':'拖动「移动」调整位置，右下角调宽度。回车换行，完成后仍可点选修改。'
    undo.disabled=false
  }
  function snapshot(){history.push(ops.slice());if(history.length>80)history.shift()}
  function finish(remove=false){
    if(!editing)return true
    if(!remove&&input.value.trim()&&layout(editing).height>c.height){input.focus();return false}
    if(remove||!input.value.trim()){
      if(index>=0){snapshot();ops.splice(index,1)}
    }else{
      snapshot()
      if(index>=0)ops[index]=editing
      else ops.push(editing)
    }
    index=-1;editing=null;box.hidden=true;hint();paint()
    return true
  }
  function startText(x,y,w,i=-1){
    const s=scale()
    index=i
    editing=i>=0?{...ops[i]}:{tool:'text',x,y,w,font:Math.min(+size.value*s,c.height/2.1),color:color.value,text:'',size:size.value}
    input.value=editing.text;size.value=editing.size;color.value=editing.color
    box.hidden=false;paint();fit();input.focus({preventScroll:true})
  }
  function hint(){
    help.textContent=tool==='text'?'在图上点击或拖出文本框，直接输入。点已有文字可继续编辑。':quick?'在图上拖动标注，或直接在下方填写评论。':'在截图上拖动标注。保存后还需提交意见。'
  }
  function select(k){
    if(!finish())return
    tool=k
    for(const el of $$('[data-act=tool]',editor)){
      el.classList.toggle('soft',el.dataset.value===tool)
      el.setAttribute('aria-pressed',String(el.dataset.value===tool))
    }
    size.hidden=k!=='text';c.style.cursor=k==='text'?'text':'crosshair';hint()
  }
  function paint(){
    g.drawImage(original,0,0)
    for(const [i,a] of (current?[...ops,current]:ops).entries()){
      if(i===index)continue
      if(a.tool==='text'&&a!==current){
        const {pad,step,lines,height}=layout(a)
        g.fillStyle='rgba(255,255,255,.94)'
        g.fillRect(a.x,a.y,a.w,height)
        g.fillStyle=a.color;g.textBaseline='middle'
        lines.forEach((l,j)=>g.fillText(l,a.x+pad,a.y+pad+(j+.5)*step))
        continue
      }
      const [x,y]=a.points[0],[u,v]=a.points.at(-1)
      g.lineWidth=a.width;g.strokeStyle=a.color;g.lineCap='round';g.lineJoin='round'
      g.beginPath()
      if(a.tool==='text'){g.strokeStyle='#3258dc';g.lineWidth=scale();g.setLineDash([5*scale(),3*scale()]);g.rect(x,y,u-x,v-y)}
      if(a.tool==='rectangle')g.rect(x,y,u-x,v-y)
      if(a.tool==='arrow'){
        const t=Math.atan2(v-y,u-x),l=4.6*a.width
        g.moveTo(x,y);g.lineTo(u,v)
        for(const d of [-.5,.5]){g.moveTo(u,v);g.lineTo(u-l*Math.cos(t+d),v-l*Math.sin(t+d))}
      }
      if(a.tool==='pen'){g.moveTo(x,y);for(const point of a.points)g.lineTo(...point)}
      g.stroke();g.setLineDash([])
    }
    undo.disabled=!editing&&!ops.length&&!history.length
  }
  function point(e){
    const b=c.getBoundingClientRect()
    return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]
  }
  c.onpointerdown=e=>{
    if(switching||current||!e.isPrimary||e.button!==0||!finish())return
    c.setPointerCapture(e.pointerId)
    current={tool,color:color.value,width:Math.max(1.5,3.2*scale()),points:[point(e)],id:e.pointerId}
    paint()
  }
  c.onpointermove=e=>{if(current?.id===e.pointerId){current.points.push(point(e));paint()}}
  c.onpointerup=e=>{
    if(current?.id!==e.pointerId)return
    const a=current
    current=null
    a.points.push(point(e))
    if(a.tool==='text'){
      const [x,y]=a.points[0],[u,v]=a.points.at(-1),s=scale()
      if(Math.abs(x-u)<8*s){
        const i=ops.findLastIndex(o=>o.tool==='text'&&x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+layout(o).height)
        startText(x,y,Math.min(210*s,c.width*.7),i)
      }else startText(Math.min(x,u),Math.min(y,v),Math.abs(x-u))
      return
    }
    snapshot();ops.push(a);paint()
  }
  c.onpointercancel=()=>{current=null;paint()}

  for(const grip of [find('.move-text'),find('.size-text')]){
    grip.onpointerdown=e=>{
      if(!e.isPrimary||!editing)return
      e.preventDefault();grip.setPointerCapture(e.pointerId)
      const [sx,sy]=point(e),{x,y,w}=editing
      grip.onpointermove=ev=>{
        if(!editing||!grip.hasPointerCapture(ev.pointerId))return
        const [u,v]=point(ev)
        if(grip.classList.contains('size-text'))editing.w=Math.min(c.width-x,w+u-sx)
        else{editing.x=x+u-sx;editing.y=y+v-sy}
        fit()
      }
      grip.onlostpointercapture=()=>{grip.onpointermove=null}
    }
  }
  input.oninput=fit
  input.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();finish()}
    if(e.key==='Escape'){e.preventDefault();editing=null;index=-1;box.hidden=true;paint();hint()}
  }
  color.oninput=()=>{if(editing){editing.color=color.value;fit()}}
  size.onchange=()=>{if(editing){editing.size=size.value;editing.font=+size.value*scale();fit();input.focus()}}
  editor.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    e.stopPropagation()
    switch(b.dataset.act){
      case 'tool':select(b.dataset.value);break
      case 'doneText':finish();break
      case 'deleteText':finish(true);break
      case 'undo':
        if(editing){editing=null;index=-1;box.hidden=true;hint()}
        else if(history.length)ops=history.pop()
        else ops.pop()
        paint();break
      case 'frame':jump(+b.dataset.value).catch(showError);break
      case 'saveClose':case 'keep':case 'sendQuick':{
        const send=b.dataset.act==='sendQuick'
        if(!finish()||current||switching)return
        if(quick){
          if(send&&find('[name=quickTitle]')&&!find('[name=quickTitle]').reportValidity())return
          stash()
          save(frames,send)
        }else save(c.toDataURL('image/jpeg',.94),{base,ops})
        editor.close()
        if(send)quick.form.requestSubmit()
        break
      }
      case 'close':editor.close()
    }
  }
  const observer=new ResizeObserver(fit)
  editor.oncancel=e=>{
    if(!quick)return
    e.preventDefault()
    if(!switching&&!current&&finish())find('[data-act=keep]').click()
  }
  editor.onclose=()=>{observer.disconnect();editor.onclick=null;editor.oncancel=null;editor.innerHTML=''}
  if(quick){
    const x=find('[data-act=close]')
    x.dataset.act='saveClose'
    x.title='保存至草稿并关闭'
    x.setAttribute('aria-label',x.title)
    find('#quickComment').onkeydown=e=>{
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();find('[data-act=sendQuick]').click()}
    }
  }
  select(tool);paint();editor.showModal();observer.observe(c);appear(editor)
  if(quick){
    const mode=find('#quickMode')
    if(mode)mode.onchange=()=>{
      find('[data-act=sendQuick]').textContent=mode.value==='pass'?'提交验收通过':'提交修改要求'
      find('#quickPriority').hidden=mode.value!=='issue'
    }
    help.textContent='框选、箭头、画笔和文本框均可直接使用。'
  }
}
