const q=id=>document.getElementById(id)
const folderState={path:'',mode:'auto',message:'',locked:false}
const tips={
  linux:'Linux · 驱动资源释放、中断与锁、DMA、用户指针、设备树、电源管理',
  mcu:'MCU · 寄存器操作、ISR 共享状态、RTOS、计时回绕、看门狗及掉电恢复',
  general:'通用 · 功能正确性、安全风险和回归测试'
}
tips.both=tips.linux+'；'+tips.mcu
function folderPage(){
  const f=folderState
  page.innerHTML=`<div class="hero"><div><h1>文件夹 AI 评审</h1><p>读取当前源码，无需 Git、编译器或测试环境。不会执行项目脚本。</p></div>
    <button onclick="create.showModal()">对比 Git 提交</button></div>
    <section class="box pad" style="margin:20px 0">
    <div class="row ciPathRow"><input id="folderPath" aria-label="源码路径" placeholder="选择本机源码目录，或粘贴绝对路径">
    <button id="pickSource" ${data.picker?'':'hidden'}>选择文件夹</button><button class="primary" id="scan">扫描文件</button></div>
    <label>评审模式　<select id="mode"><option value="auto">自动识别</option><option value="general">通用</option><option value="linux">Linux 系统与驱动</option><option value="mcu">MCU 与 RTOS</option><option value="both">Linux + MCU</option></select></label>
    <p id="focus"></p><div role="status" id="sourceMsg" style="margin-top:12px"></div></section>
    <section id="fileScope" class="box pad"></section>`
  const input=q('folderPath'),mode=q('mode'),msg=q('sourceMsg')
  input.value=f.path;mode.value=f.mode;msg.textContent=f.message
  for(const el of [input,mode,q('pickSource'),q('scan')])el.disabled=f.locked
  input.oninput=()=>{f.path=input.value;f.info=null;f.selection=null;f.message='';msg.textContent='';showFiles()}
  q('pickSource').onclick=async e=>{
    const old=input.value
    await chooseFolder(input,e.currentTarget,msg)
    if(old!==input.value)scanFolder()
  }
  q('scan').onclick=()=>{f.selection=null;scanFolder()}
  mode.onchange=()=>{f.mode=mode.value;if(f.info)scanFolder();else showFiles()}
  showFiles()
}
function showFiles(){
  const f=folderState,x=f.info,box=q('fileScope')
  q('focus').textContent=tips[x?.profile||f.mode]||'根据文件名和源码特征推荐专项，可手动切换。三类通用检查始终保留。'
  if(!x){
    box.innerHTML='<h2>支持的源码</h2><p class="pad">C / C++、头文件、汇编、链接脚本、DTS、Kconfig、Shell、Makefile、Python、JavaScript、Rust、RTL 等。仅扫描支持的 UTF-8 文件。请勿发送密钥。</p>'
    return
  }
  const selected=new Set(f.selection||x.names)
  const allowed=x.count>0&&x.count<=8
  box.innerHTML=`<div class="between ciPathRow"><h2>评审范围　${badge(x.label)}</h2><span id="num"></span></div>
    <div class="row" style="margin:14px 0"><button id="selectAll">全选</button><button id="selectNone">清空</button><input id="searchFile" placeholder="按路径过滤"></div>
    <div style="max-height:260px;overflow:auto" id="fileList">${x.all.map((name,i)=>'<label style="margin:4px 0;font-family:Consolas,monospace"><input style="width:auto" type="checkbox" value="'+i+'" '+(selected.has(name)?'checked':'')+'> '+esc(name)+'</label>').join('')||'没有找到支持的源码，请检查项目路径。'}</div>
    ${x.skipped.length?'<details><summary>已排除 '+x.skipped.length+' 个空文件、非 UTF-8 或超限文件</summary><pre class="ciLog">'+esc(x.skipped.join('\n'))+'</pre></details>':''}
    <p style="margin-top:16px">只将勾选的文件内容发送给 Codex，包含未提交的修改。每批三个会话，可能产生费用。结果不代表硬件验证。隐藏项、符号链接和部分生成目录已跳过，不读取 .gitignore。</p>
    <div class="between ciPathRow"><label><input id="folderConsent" style="width:auto" type="checkbox"> 我有权发送这些源码</label>
    <button id="folderStart" class="primary" disabled>开始 AI 评审</button></div>`
  const checks=[...q('fileList').querySelectorAll('input')]
  function change(){
    f.selection=checks.filter(c=>c.checked).map(c=>x.all[c.value])
    q('folderConsent').checked=false
    q('folderStart').disabled=!f.selection.length
    q('folderStart').textContent='重新计算范围'
    q('folderStart').onclick=scanFolder
    q('num').textContent='已选 '+f.selection.length+' 个文件'
  }
  q('num').textContent=x.names.length+' 个文件 · '+x.count+' 批 · '+(allowed?x.count*3+' 个会话':'请选择 1 至 8 批')
  q('searchFile').oninput=e=>checks.forEach(c=>c.parentElement.hidden=!x.all[c.value].toLowerCase().includes(e.target.value.toLowerCase()))
  q('fileList').onchange=change
  for(const id of ['selectAll','selectNone'])q(id).onclick=()=>{checks.forEach(c=>{if(!c.parentElement.hidden)c.checked=id==='selectAll'});change()}
  q('folderConsent').onchange=e=>{if(q('folderStart').onclick!==scanFolder)q('folderStart').disabled=!allowed||!e.target.checked}
  q('folderStart').onclick=startFolder
  if(f.locked)box.querySelectorAll('input,button').forEach(el=>el.disabled=true)
}
async function scanFolder(){
  const f=folderState
  if(f.locked)return
  f.locked=true;f.message='正在扫描…';folderPage()
  try{
    f.info=await local('/scan',{repo:f.path.trim(),mode:f.mode,selected:f.selection||undefined})
    f.selection=f.info.names;f.message=''
  }catch(e){f.info=null;f.message=e.message}
  finally{f.locked=false;if(tab===6)folderPage()}
}
async function startFolder(){
  const f=folderState
  if(f.locked||!q('folderConsent').checked)return
  f.locked=true;f.message='准备评审…';folderPage()
  try{
    const {token}=await local('/review-folder',{repo:f.path.trim(),mode:f.mode,selected:f.info.names,id:f.info.id,consent:true})
    for(;;){
      const job=await local('/progress',{token})
      if(job.error)throw Error(job.error)
      if(job.done){
        records.unshift({...job.report,time:new Date().toLocaleString()})
        f.message='评审完成，可在评审记录查看'
        if(tab===6)openReport(0)
        break
      }
      f.message='评审中 · 第 '+job.current+' / '+f.info.count+' 批'
      if(tab===6)q('sourceMsg').textContent=f.message
      await new Promise(resolve=>setTimeout(resolve,1200))
    }
  }catch(e){f.message=e.message}
  finally{f.locked=false;if(tab===6)folderPage()}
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
  page.innerHTML=`<h1>CD 交付</h1><p>手动交付已有产物。文件夹 AI 评审只生成报告，不构建固件。</p>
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
  file.onchange=source.onchange=()=>{
    file.hidden=source.value==='ci'
    q('fileInfo').textContent=file.hidden?'使用本次工作台生成的交付包。':'请自行确认文件来源、版本和设备兼容性。'
    result.textContent=''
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
  }
  dest.onchange()
  q('sendFile').onclick=async e=>{
    if(sending)return
    const button=e.currentTarget
    sending=true;button.disabled=true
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
    finally{sending=false;button.disabled=false}
  }
}
