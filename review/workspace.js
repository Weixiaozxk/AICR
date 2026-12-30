const q=id=>document.getElementById(id)
const folderState={path:'',mode:'auto',rev:0,pending:false,message:'',locked:false}
const tips={
  linux:'Linux · 驱动资源释放、中断与锁、DMA、用户指针、设备树、电源管理',
  mcu:'MCU · 寄存器操作、ISR 共享状态、RTOS、计时回绕、看门狗及掉电恢复',
  general:'通用 · 功能正确性、安全风险和回归测试'
}
tips.both=tips.linux+'；'+tips.mcu
function folderPage(){
  const f=folderState
  page.innerHTML=`<div class="hero"><div><h1>代码评审</h1><p>选择本地文件夹，或对比 Git 仓库里的两次提交。</p></div>
    <button onclick="showDemo()">${icon('file')} 查看示例报告</button></div>
    <div class="reviewLayout ${f.info?'scanned':''}">
    <section class="box">
      <div class="sourceTabs">
        <button class="active" aria-pressed="true" onclick="q('folderPath').focus()">${icon('folder')} 文件夹评审</button>
        <button onclick="openGit()">${icon('branch')} Git 提交对比</button>
      </div>
      <form id="scanForm">
        <div class="sourceBody">
          <div><label for="folderPath">源码文件夹</label>
            <div class="pathLine"><input id="folderPath" autocomplete="off" required placeholder="粘贴项目文件夹的完整路径">
              <button type="button" id="pickSource" ${data.picker?'':'hidden'}>${icon('folder')} 选择文件夹</button>
            </div>
            ${f.info?'':'<p>支持未提交的代码，无需 Git 或编译环境。</p>'}
          </div>
          <div class="field"><label for="mode">评审模式</label><select id="mode">
            <option value="auto">自动识别（推荐）</option><option value="general">通用代码</option>
            <option value="linux">Linux 系统与驱动</option><option value="mcu">MCU 与 RTOS</option>
            <option value="both">Linux + MCU</option></select></div>
          <p id="focus"></p><div id="sourceMsg" role="status"></div>
        </div>
        <div class="scanFooter"><small>${icon('shield')} 扫描只在本机进行，不上传源码</small>
          <button id="scan" class="${f.info?'':'primary'}">${f.info?'重新扫描':'扫描文件 '+icon('next')}</button></div>
      </form>
    </section>
    <section id="fileScope" class="box pad"></section></div>
    <div class="reviewHint" id="reviewHint"></div>`
  const input=q('folderPath'),mode=q('mode'),msg=q('sourceMsg')
  input.value=f.path;mode.value=f.mode;msg.textContent=f.message;msg.dataset.error=!!f.error
  for(const el of [input,mode,q('pickSource'),q('scan')])el.disabled=f.locked
  input.oninput=()=>{
    f.rev++;f.pending=false;f.path=input.value;f.info=null;f.selection=null;f.message='';msg.textContent=''
    document.querySelector('.reviewLayout').classList.remove('scanned')
    q('scan').textContent='扫描文件';q('scan').className='primary'
    showFiles()
  }
  q('pickSource').onclick=async e=>{
    const old=input.value
    await chooseFolder(input,e.currentTarget,msg)
    if(input.value&&old!==input.value)scanFolder()
  }
  q('scanForm').onsubmit=e=>{e.preventDefault();if(!input.value.trim())return input.focus();scanFolder()}
  mode.onchange=()=>{f.mode=mode.value;if(f.info)scanFolder();else showFiles()}
  showFiles()
  reviewHint()
}
function reviewHint(){
  const hint=q('reviewHint')
  if(!hint)return
  hint.hidden=envInfo?.codex?.login==='ready'
  const c=envInfo?.codex
  const note=checking?'正在检查 Codex 登录状态…':c?.login==='ready'?'已登录 Codex，可在确认文件范围后开始评审。':
    c?.login==='signedOut'?'可先扫描文件。开始评审前，请登录 Codex。':c?.state==='missing'?'可先扫描文件。开始评审前，请安装 Codex CLI。':'可先扫描文件。开始评审前，请确认 Codex 已登录。'
  hint.innerHTML=icon('help')+note+' <button class="link" onclick="draw(5)">环境设置 '+icon('next')+'</button>'
}
function showFiles(){
  const f=folderState,x=f.info,box=q('fileScope')
  q('focus').textContent=tips[x?.profile||f.mode]||'根据文件名和内容识别 Linux、MCU 或通用代码。'
  if(!x){
    box.innerHTML=`<h2>评审会检查什么？</h2>
      <div class="guideItem">${icon('code')}<div><b>功能正确性</b><p>边界条件、异常处理和并发问题</p></div></div>
      <div class="guideItem">${icon('shield')}<div><b>安全性</b><p>权限、敏感信息和输入校验</p></div></div>
      <div class="guideItem">${icon('test')}<div><b>测试覆盖</b><p>遗漏的测试用例和回归风险</p></div></div>
      <hr class="summarySep"><p class="note">扫描后可勾选文件，确认后才会发送给 Codex。评审不会执行项目代码。</p>`
    return
  }
  const selected=new Set(f.selection||x.names)
  box.innerHTML=`<div class="between"><h2>确认评审范围　${badge(x.label)}</h2><span id="num" role="status"></span></div>
    <div class="row" id="fileTools"><input type="search" id="searchFile" aria-label="搜索文件" placeholder="搜索文件名或路径"><button type="button" class="link" id="selectAll">全选</button><button type="button" class="link" id="selectNone">清空选择</button></div>
    <div id="fileList">${x.all.map((name,i)=>'<label><input type="checkbox" value="'+i+'" '+(selected.has(name)?'checked':'')+'>'+icon('file')+esc(name)+'</label>').join('')}
      <p id="nothing" class="empty" hidden>没有匹配的文件，请换个关键词。</p></div>
    ${x.skipped.length?'<details><summary>未纳入 '+x.skipped.length+' 个文件（空文件、非 UTF-8 或超限）</summary><pre class="ciLog">'+esc(x.skipped.join('\n'))+'</pre></details>':''}
    <p class="note" style="margin-top:12px">会发送所有已选文件，包括搜索结果之外的选择。不会按 .gitignore 排除文件，请取消勾选含密钥的源码。调用 Codex 可能产生费用。</p>
    <div class="between confirmBar"><label><input id="folderConsent" type="checkbox"> 我有权将所选源码发送给 Codex</label>
    <button id="folderStart" class="primary" disabled>${f.locked?'处理中…':'开始 AI 评审'}</button></div>`
  const checks=[...q('fileList').querySelectorAll('input')]
  const start=q('folderStart'),consent=q('folderConsent'),num=q('num')
  function ready(){
    const n=f.info.count
    const allowed=n>0&&n<=8&&!f.locked&&!f.pending
    consent.disabled=!allowed
    start.disabled=!allowed||!consent.checked
    num.textContent='已选 '+f.info.names.length+' / '+x.all.length+' 个文件'+(n>8?' · 超过 8 批，请减少选择':n?' · '+n+' 批 · '+n*3+' 个会话':'')
    q('focus').textContent=tips[f.info.profile]
    box.querySelector('.badge').textContent=f.info.label
  }
  function change(){
    const rev=++f.rev
    f.selection=checks.filter(c=>c.checked).map(c=>x.all[c.value])
    consent.checked=false;start.disabled=true;consent.disabled=true
    num.textContent='已选 '+f.selection.length+' 个文件 · 正在计算…'
    f.pending=true
    setTimeout(async()=>{
      if(rev!==f.rev)return
      try{
        const info=await local('/scan',{repo:f.path.trim(),mode:f.mode,selected:f.selection})
        if(rev!==f.rev)return
        if(info.names.length!==f.selection.length)throw Error('文件已变更，请重新扫描')
        f.info=info;f.pending=false
        if(tab===6&&box.isConnected)ready()
        else if(tab===6)folderPage()
      }catch(e){
        if(rev!==f.rev)return
        f.pending=false;f.info=null;f.error=true;f.message=e.message
        if(tab===6)folderPage()
      }
    },300)
  }
  q('searchFile').oninput=e=>{
    const term=e.target.value.toLowerCase().trim()
    checks.forEach(c=>c.parentElement.hidden=!x.all[c.value].toLowerCase().includes(term))
    q('nothing').hidden=checks.some(c=>!c.parentElement.hidden)
    q('nothing').textContent=x.all.length?'没有匹配的文件，请换个关键词。':'未发现可评审的源码，请选择其他文件夹。'
    q('selectAll').textContent=term?'全选匹配项':'全选'
    q('selectNone').textContent=term?'取消匹配项':'清空选择'
  }
  q('searchFile').dispatchEvent(new Event('input'))
  q('fileList').onchange=change
  for(const id of ['selectAll','selectNone'])q(id).onclick=()=>{checks.forEach(c=>{if(!c.parentElement.hidden)c.checked=id==='selectAll'});change()}
  consent.onchange=ready
  start.onclick=startFolder
  ready()
  if(f.locked)box.querySelectorAll('input,button').forEach(el=>el.disabled=true)
}
async function scanFolder(){
  const f=folderState
  if(f.locked)return
  f.rev++;f.pending=false;f.locked=true;f.error=false;f.message='正在扫描文件…';folderPage()
  try{
    f.info=await local('/scan',{repo:f.path.trim(),mode:f.mode,selected:f.selection||undefined})
    f.selection=f.info.names;f.message=''
  }catch(e){
    f.info=null;f.error=true;f.selection=null
    f.message=/ENOENT|ENOTDIR/.test(e.message)?'找不到文件夹，请选择现有目录或检查完整路径。':e.message
  }
  finally{f.locked=false;if(tab===6)folderPage();else taskStatus()}
}

async function startFolder(){
  const f=folderState
  if(f.locked||!q('folderConsent').checked)return
  f.locked=true;f.error=false;f.message='准备评审…';folderPage()
  let opened=false
  try{
    const {token}=await local('/review-folder',{repo:f.path.trim(),mode:f.mode,selected:f.info.names,id:f.info.id,consent:true})
    for(;;){
      const job=await local('/progress',{token})
      if(job.error)throw Error(job.error)
      if(job.done){
        records.unshift({...job.report,time:new Date().toLocaleString()})
        f.message='评审完成，可在评审记录查看'
        if(tab===6){opened=true;openReport(0)}
        break
      }
      f.message='评审中 · 第 '+job.current+' / '+f.info.count+' 批'
      if(tab===6)q('sourceMsg').textContent=f.message
      else taskStatus()
      await new Promise(resolve=>setTimeout(resolve,1200))
    }
  }catch(e){f.error=true;f.message=e.message}
  finally{
    f.locked=false
    if(tab===6)folderPage()
    else if(!opened)showTask(f.message,f.error?'返回评审':'查看报告',()=>f.error?draw(6):openReport(0))
  }
}

const destinations={
  download:'浏览器下载',
  local:'本地或挂载目录',
  github:'GitHub Release',
  server:'制品服务器 · SCP',
  ssh:'Linux 主机 / 开发板 · SCP',
  mcu:'MCU · 挂载式固件盘'
}
let sending=false
function deliveryPage(){
  page.innerHTML=`<h1>产物交付</h1><p>选择已有文件或本地 CI 生成的包，再指定保存或上传位置。</p>
    <section class="box pad" style="margin:22px 0"><h2>1　选择产物</h2>
    <label><select id="originFile">${task?.download?'<option value="ci">本地 CI · '+esc(task.download)+'</option>':''}<option value="file">选择已有文件（未经本工具验收）</option></select></label>
    <input id="deliverFile" type="file" aria-label="交付文件">
    <p id="fileInfo"></p></section>
    <section class="box pad"><h2>2　选择交付目标</h2>
    <label><select id="destination">${Object.entries(destinations).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
    <div id="targetArgs"></div><p id="transferHint"></p>
    <div class="error" id="deliveryResult" role="status"></div><button class="primary" id="sendFile">确认交付</button></section>`
  const file=q('deliverFile'),source=q('originFile'),dest=q('destination'),result=q('deliveryResult')
  const ci=task
  const submit=q('sendFile')
  function updateDelivery(){
    const missingTarget=[...q('targetArgs').querySelectorAll('input')].some(el=>!el.value.trim())
    submit.disabled=sending||missingTarget||(!file.hidden&&!file.files.length)
    submit.textContent=({download:'下载文件',local:'选择保存位置',github:'确认上传到 GitHub',server:'确认传输到服务器',ssh:'确认传输到主机',mcu:'选择固件盘位置'})[dest.value]
    result.textContent=''
    result.style.color=''
  }
  q('targetArgs').oninput=updateDelivery
  file.onchange=source.onchange=()=>{
    file.hidden=source.value==='ci'
    q('fileInfo').textContent=file.hidden?'使用本次工作台生成的交付包。':'请自行确认文件来源、版本和设备兼容性。'
    updateDelivery()
  }
  source.onchange()
  dest.onchange=()=>{
    result.textContent=''
    q('targetArgs').innerHTML=dest.value==='github'?'<label>仓库<input id="repoName" placeholder="owner/repo"></label><label>已有 Release 标签<input id="tagName" placeholder="v1.0.0"></label>':
      ['ssh','server'].includes(dest.value)?'<label>SSH 目标<input id="hostName" placeholder="user@host"></label><label>已有远程目录<input id="remoteDir" placeholder="/srv/artifacts"></label>':''
    q('transferHint').textContent=({
      github:'需要 gh 已登录。附件对仓库读者可见，公开仓库将向所有人公开。不替换同名附件。',
      server:'使用已配置的 SSH 密钥和已验证的主机，目标文件添加随机前缀。仅复制，不执行。',
      ssh:'使用已配置的 SSH 密钥和已验证的主机，目标文件添加随机前缀。仅复制，不安装或启动。',
      mcu:'只适用于支持拖放固件的设备。写入 UF2、HEX 或 BIN 可能立即触发烧录和重启。请核对板型与固件，避免断电。',
      local:'在浏览器原生窗口中选择保存位置。请核对路径和覆盖提示。',
      download:'保存到浏览器下载目录。'
    })[dest.value]
    updateDelivery()
  }
  dest.onchange()
  q('sendFile').onclick=async e=>{
    if(sending)return
    const button=e.currentTarget
    sending=true;button.disabled=true
    const fields=[file,source,dest,...q('targetArgs').querySelectorAll('input')]
    fields.forEach(x=>x.disabled=true)
    const label=button.textContent
    button.textContent='正在交付…'
    result.textContent=''
    try{
      const target=dest.value,fromCI=source.value==='ci'
      const name=fromCI?ci.download:file.files[0]?.name
      if(!name)throw Error('请先选择文件')
      const opts={target,name,repo:q('repoName')?.value.trim(),tag:q('tagName')?.value.trim(),host:q('hostName')?.value.trim(),dir:q('remoteDir')?.value.trim(),confirm:true}
      const targetText=target==='github'?opts.repo+' / '+opts.tag:opts.host?opts.host+':'+opts.dir:''
      if(target==='mcu'&&!/\.(uf2|hex|bin)$/i.test(name))throw Error('请选择 UF2、HEX 或 BIN 固件')
      let handle
      if(target==='local'||target==='mcu'){
        if(!window.showSaveFilePicker)throw Error('请使用支持原生保存窗口的 Edge 或 Chrome')
        handle=await window.showSaveFilePicker({suggestedName:name})
        if(target==='mcu'&&handle.name!==name)throw Error('固件名必须与原文件一致')
      }
      if(target!=='download'&&!confirm('确认将 '+name+' 交付到 '+destinations[target]+' '+(handle?.name||targetText)+'？\n'+q('transferHint').textContent))return
      let blob=file.files[0]
      if(fromCI){
        const res=await fetch('/package',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ci.token})})
        if(!res.ok)throw Error('产物已失效，请重新运行 CI')
        blob=await res.blob()
      }
      if(!blob?.size)throw Error('无法交付空文件')
      result.textContent='交付中…'
      if(handle){
        const writer=await handle.createWritable()
        await writer.write(blob);await writer.close()
        result.textContent='已写入 '+handle.name+(target==='mcu'?'，请在设备上核验固件状态。':'')
      }else if(target==='download'){
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);result.textContent='已请求下载，请在浏览器中检查结果。'
      }else{
        if(blob.size>100*1024*1024)throw Error('远程交付限 100 MB 以内')
        const res=await fetch('/deliver',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-AICR-Target':encodeURIComponent(JSON.stringify(opts))},body:blob})
        const response=await res.json()
        if(!res.ok)throw Error(response.error)
        result.textContent='交付完成 · '+response.destination
      }
      result.style.color='#088465'
    }catch(e){result.style.color='';result.textContent=e.name==='AbortError'?'已取消':e.message}
    finally{sending=false;button.disabled=false;button.textContent=label;fields.forEach(x=>x.disabled=false)}
  }
}
