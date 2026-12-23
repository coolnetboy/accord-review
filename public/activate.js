import {brand,btn,html,openDialog,modal,time} from './ui.js'
export const activation=new URLSearchParams(location.hash.slice(1)).get('activate')
const back='<a href="./" class="btn">返回合见</a>'
function page(inner){
  document.querySelector('#app').innerHTML=`<main class="share-page"><div class="panel gate stack activation">${brand}${inner}</div></main>`
}
export async function invitation(request){
  try{
    const result=await request({op:'checkInvitation',code:activation})
    if(!result)return
    page(`<h2>接受项目邀请</h2><p>管理员已为你创建账号并分配项目。输入单独收到的初始密码，接受后设置自己的密码。</p>
      <form id="acceptInvitation" class="stack"><div class="alert" role="alert"></div>
        <label>初始密码<input name="password" required type="password" autocomplete="current-password" maxlength="128" placeholder="输入管理员提供的初始密码"></label>
        <button class="primary" type="submit">接受邀请</button></form>
      <small>有效期至 ${time(result.until)}。接受后会切换当前浏览器的登录账号。</small>${back}`)
  }catch(e){
    page(`<h2>邀请暂不可用</h2><p>${html(e.message)}</p><small>如果已经接受邀请，可用账号和密码登录后继续。</small>${back}`)
  }
}
export function firstLogin(data){
  page(`<h2>欢迎加入，${html(data.name)}</h2><p>已接受邀请。请先修改初始密码，再访问分配给你的项目。</p>
    <div class="alert" role="alert"></div>${btn('setup','修改初始密码','check','primary')}${btn('logout','退出登录','','bare')}`)
  openDialog('邀请已接受',`<div class="stack"><p>你好，${html(data.name)}。当前使用管理员生成的初始密码。请先设置个人密码，完成账号激活。</p>
    <small>登录账号　${html(data.account)}</small>${btn('setup','前往修改密码','next','primary')}</div>`)
}
export function setupDialog(data){
  openDialog('修改初始密码',`<form id="finishSetup" class="stack">
    <p>登录账号　${html(data.account)}</p>
    <input hidden name="username" autocomplete="username" value="${html(data.account)}">
    <label>新密码<input required name="newPassword" type="password" autocomplete="new-password" minlength="6" maxlength="128" placeholder="至少 6 位，不能与初始密码相同"></label>
    <label>确认新密码<input required name="again" type="password" autocomplete="new-password" minlength="6" maxlength="128" placeholder="再次输入新密码"></label>
    <button type="submit" class="primary">保存并进入合见</button></form>`)
  modal.querySelector('[name=newPassword]').focus()
}
