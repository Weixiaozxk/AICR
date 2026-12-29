async function local(path,body={}){
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const result=await response.json()
  if(!response.ok)throw Error(result.error)
  return result
}
async function chooseFolder(input,button,msg){
  button.disabled=true
  try{
    const {path}=await local('/folder')
    if(path){input.value=path;input.dispatchEvent(new Event('input'))}
  }catch{msg.textContent='无法打开选择窗口，请粘贴本机项目路径。'}
  finally{button.disabled=false}
}
const profiles={
  basic:['基础检查','只检查未解决的 Git 合并冲突标记，不运行项目测试。'],
  npm:['Node.js · npm','需要 package-lock.json 与 test 脚本。依次运行 npm ci、npm test。'],
  node:['Node.js · 内置测试','执行 node --test，适合没有第三方依赖的项目。'],
  python:['Python · pytest','使用 Python 3.12，按需安装 requirements.txt，再运行 pytest。']
}
let currentProject='',lastCI=null
function pipelinePage(){
  page.innerHTML=`<div class="hero"><div><h1>CI/CD 流水线</h1><p>在 GitHub 上自动检查每次提交与合并请求，测试通过后可交付构建包。</p></div>
    <a class="external" href="https://github.com/Weixiaozxk/AICR/actions" target="_blank" rel="noopener">查看 AICR 运行示例 ↗</a></div>
    <div class="cards ciCards">
    <section class="box"><h2>${badge('01')}　选择项目</h2><p>指定本机 Git 仓库，检测项目类型。</p></section>
    <section class="box"><h2>${badge('02')}　生成配置</h2><p>预览自动检查和可选的打包步骤。</p></section>
    <section class="box"><h2>${badge('03')}　推送并查看</h2><p>提交配置后，在 GitHub 查看测试结果。</p></section></div>
    <section class="box pad"><h2>你的项目</h2>
    <form id="inspectForm"><label for="ciPath">项目根目录</label><div class="row ciPathRow">
    <input id="ciPath" placeholder="粘贴本机 Git 项目的完整路径" required>
    <button id="ciChoose" type="button">选择文件夹</button><button class="primary" id="detect">检测项目</button></div></form>
    <div id="ciMsg" class="error" role="alert"></div>
    <div id="settings" hidden>
    <div class="row ciOptions"><label>检查模板　<select id="profile">${Object.entries(profiles).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')}</select></label>
    <label id="deliverLabel"><input type="checkbox" id="deliver"> 测试通过后打包交付</label></div>
    <p id="explain"></p><br>
    <div class="between ciPathRow"><code>.github/workflows/aicr-checks.yml</code><span id="ciStatus"></span></div>
    <pre id="preview" tabindex="0"></pre>
    <div class="row ciPathRow"><button class="primary" id="write">写入项目</button><button id="copyYaml">复制配置</button></div>
    <p id="ciResult" role="status"></p></div></section>
    <section class="box pad" style="margin-top:18px"><h2>如何启动第一次运行？</h2>
    <ol class="how"><li>先把项目托管到 GitHub。检查上方生成的文件，确认允许在 GitHub 运行项目代码。</li>
    <li>用 GitHub Desktop 只勾选新配置文件，填写摘要，点击 Commit，再点 Push origin。受保护分支请通过 PR 提交。</li>
    <li>打开仓库的 Actions → AICR checks。红色表示检查失败，点开失败步骤看日志。绿色表示通过。开启交付后，在推送运行的 Artifacts 中下载 build。</li></ol>
    <div id="ciLink"></div><p>工作流进入默认分支后也可点击 Run workflow 手动运行。此向导不自动推送、不调用 Codex、不部署线上服务。</p></section>`
  const get=id=>document.getElementById(id)
  const path=get('ciPath'), select=get('profile'), box=get('deliver'), msg=get('ciMsg'), write=get('write'), settings=get('settings')
  const choose=get('ciChoose')
  choose.hidden=!data.picker
  choose.onclick=()=>chooseFolder(path,choose,msg)
  path.value=currentProject||repo.value
  let seq=0
  function reset(){
    seq++;msg.textContent='';settings.hidden=true;get('ciLink').replaceChildren();lastCI=null
    currentProject=path.value
  }
  path.oninput=reset
  function show(x,saved=false){
    lastCI=x
    select.value=x.type
    const supported=['npm','python'].includes(x.type)
    get('deliverLabel').hidden=!supported
    box.checked=supported&&!!x.delivery
    get('explain').textContent=profiles[x.type][1]+(box.checked?(x.type==='npm'?' 需 build 脚本输出到 dist/。':' 需可构建 wheel 的 Python 包。')+' 推送或手动运行会上传 dist/，保留 7 天。请勿包含敏感数据。':'')
    get('preview').textContent=x.yaml
    write.disabled=x.exists
    get('ciStatus').innerHTML=x.exists?badge(saved?'已写入，待推送':'已有同名配置，禁止覆盖',saved?'good':'P2'):badge('预览')
    get('ciResult').textContent=saved?'已创建配置。请按下方步骤提交并推送。':x.exists?'上方是模板预览，已有文件保持不变。':'只在本地新建此文件，其他工作流仍会独立运行。'
    const link=get('ciLink')
    link.replaceChildren()
    if(x.slug){
      const a=document.createElement('a')
      a.href='https://github.com/'+x.slug+'/actions';a.className='external';a.target='_blank';a.rel='noopener'
      a.textContent='打开 '+x.slug+' 的 Actions ↗';link.append(a)
    }else link.textContent='未识别 GitHub origin，请手动打开对应仓库。'
    settings.hidden=false
  }
  async function update(auto=false,install=false){
    const id=++seq
    msg.textContent='';write.disabled=true
    if(auto){settings.hidden=true;box.checked=false}
    try{
      const x=await local('/pipeline',{repo:path.value.trim(),type:auto?undefined:select.value,delivery:box.checked,install})
      if(id===seq){currentProject=path.value;show({...x,delivery:box.checked},install)}
    }catch(e){if(id===seq){msg.textContent=e.message;settings.hidden=true;lastCI=null}}
  }
  get('inspectForm').onsubmit=e=>{e.preventDefault();update(true)}
  select.onchange=()=>{box.checked=false;update()}
  box.onchange=()=>update()
  write.onclick=()=>update(false,true)
  get('copyYaml').onclick=async()=>{
    try{await navigator.clipboard.writeText(get('preview').textContent);get('ciResult').textContent='已复制工作流 YAML。'}
    catch{get('ciResult').textContent='请选中上方配置后手动复制。'}
  }
  if(lastCI)show(lastCI)
}
