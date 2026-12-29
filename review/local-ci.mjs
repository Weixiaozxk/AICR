import {statSync,lstatSync,readFileSync,readdirSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,realpathSync,existsSync} from 'node:fs'
import {join,isAbsolute,dirname,basename,delimiter} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {crc32} from 'node:zlib'
import {reviewBatches} from './review.mjs'

const skip=/^(?:\.|node_modules$|__pycache__$|venv$|dist$|coverage$|build$|target$|out$|vendor$|secrets?(?:\.|$)|credentials?(?:\.|$))|\.(?:pem|pfx|key|crt|log|zip|pyc|exe|dll|tgz)$/i
const source=/\.(?:[cm]?[jt]sx?|py|vue|svelte|html|css|ps1|cs)$/i
const win=process.platform==='win32'

function collect(root,artifacts=false){
  const found=new Map()
  let bytes=0
  function walk(dir,prefix){
    for(const e of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      if(e.isSymbolicLink()||(!artifacts&&skip.test(e.name)))continue
      const name=prefix+e.name, path=join(dir,e.name)
      if(/[\r\n\t\\]/.test(name))throw Error('文件名包含不支持的字符')
      if(e.isDirectory())walk(path,name+'/')
      else if(e.isFile()){
        if(found.size>=5000||((bytes+=statSync(path).size)>100*1024*1024))throw Error('文件过多或过大，请选择较小的项目（最多 5000 文件、100 MB）')
        found.set(name,readFileSync(path))
      }
    }
  }
  walk(root,'')
  return found
}

// Store-only ZIP with UTF-8 paths. The collector bounds size and entry count.
function zip(files){
  const chunks=[],index=[]
  let offset=0
  for(const [name,data] of files){
    const path=Buffer.from(name),header=Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(2048,6)
    header.writeUInt16LE(33,12);header.writeUInt32LE(crc32(data),14)
    header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(path.length,26)
    const entry=Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);header.copy(entry,6,4)
    entry.writeUInt32LE(offset,42)
    chunks.push(header,path,data);index.push(entry,path)
    offset+=30+path.length+data.length
  }
  const end=Buffer.alloc(22),directory=Buffer.concat(index)
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.size,8);end.writeUInt16LE(files.size,10)
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16)
  return Buffer.concat([...chunks,directory,end])
}

export function plan(repo){
  if(typeof repo!=='string'||!isAbsolute(repo)||repo.startsWith('\\\\'))throw Error('请选择本机项目的绝对路径')
  const root=realpathSync(repo)
  if(dirname(root)===root)throw Error('请选择项目目录，不能使用磁盘根目录')
  const files=collect(root)
  const names=[],batches=[]
  let chunk=''
  const hash=createHash('sha256').update(root)
  for(const [name,buf] of files){
    hash.update(JSON.stringify([name,buf.length])).update(buf)
    if(!source.test(name)||!buf.length)continue
    const text=new TextDecoder('utf-8',{fatal:true}).decode(buf)
    if(text.includes('\0'))throw Error('不支持二进制源码 '+name)
    const lines=text.replace(/\r?\n$/,'').split(/\r?\n/)
    const diff='diff --git a/'+name+' b/'+name+'\n--- /dev/null\n+++ b/'+name+'\n@@ -0,0 +1,'+lines.length+' @@\n+'+lines.join('\n+')+'\n'
    if(Buffer.byteLength(diff)>80000)throw Error(name+' 超过单批 80 KB，请拆分文件')
    if(Buffer.byteLength(chunk+diff)>80000){batches.push(chunk);chunk=''}
    chunk+=diff;names.push(name)
  }
  if(chunk)batches.push(chunk)
  if(!names.length||batches.length>8)throw Error('请选择含源码且不超过 8 个评审批次的项目')
  const scripts=files.has('package.json')?JSON.parse(files.get('package.json').toString()).scripts||{}:{}
  const npm=files.has('package.json')
  const py=!npm&&names.some(x=>x.endsWith('.py'))
  const js=names.filter(x=>/\.[cm]?js$/i.test(x))
  const install=npm&&files.has('package-lock.json')
  const build=npm&&!!scripts.build
  if(!py&&!build&&!js.length)throw Error('需要 Python、JavaScript 源码或 npm build 脚本')
  if(!py&&!scripts.test&&!js.some(x=>/(?:^|\/)(?:test\/|test\.|test-|[^/]+\.test\.)/.test(x)))throw Error('没有找到测试。请添加 *.test.js 或 npm test 脚本。')
  if(npm&&!install){
    const pkg=JSON.parse(files.get('package.json').toString())
    if(Object.keys({...pkg.dependencies,...pkg.devDependencies}).length)throw Error('请先生成 package-lock.json，以便在临时目录安装依赖')
  }
  const wheel=py&&(files.has('setup.py')||/^\s*\[(project|build-system)\]/m.test(files.get('pyproject.toml')?.toString()||''))
  const steps=[
    (install?'npm ci → ':'')+(py?'python -m compileall':build?'npm run build':'node --check × '+js.length),
    py?'python -m pytest':scripts.test?'npm test':'node --test',
    'Codex · '+names.length+' 个源码文件 · '+batches.length*3+' 个会话',
    wheel?'python -m build --wheel':build?'dist / build / out → ZIP':'源码 → ZIP'
  ]
  return {root,files,batches,js,py,install,build,wheel,scripts,info:{names,steps,id:hash.digest('hex'),name:basename(root)}}
}

function npmCommand(args){
  if(!win)return ['npm',...args]
  const cli=(process.env.PATH||'').split(delimiter).filter(isAbsolute).map(p=>join(p,'node_modules/npm/bin/npm-cli.js')).find(existsSync)
  if(!cli)throw Error('请安装含 npm 的 Node.js 并重启工作台')
  return [process.execPath,cli,...args]
}

function command(cwd,args,log){
  return new Promise((resolve,reject)=>{
    const [exe,...params]=args
    const env={...process.env,CI:'true'}
    delete env.NODE_TEST_CONTEXT
    for(const key of ['GH_TOKEN','GITHUB_TOKEN','OPENAI_API_KEY','CODEX_API_KEY'])delete env[key]
    execFile(exe,params,{cwd,env,windowsHide:true,timeout:300000,maxBuffer:4*1024*1024},(err,out,stderr)=>{
      log((out+'\n'+stderr).trim().slice(-3000))
      if(err)reject(Error(err.code==='ENOENT'?'找不到 '+exe+'，请安装并加入 PATH':err.killed?'执行超时':('命令失败，退出码 '+err.code)))
      else resolve(out)
    })
  })
}

export async function execute(p,state,review=reviewBatches){
  const {root,files,batches,js,py,install,build,wheel,scripts}=p
  const dir=mkdtempSync(join(tmpdir(),'aicr-local-'))
  const venv=join(root,'.venv',win?'Scripts/python.exe':'bin/python')
  const python=existsSync(venv)?venv:win?'python':'python3'
  let index=0
  const log=s=>{if(s)state.logs[index]=(state.logs[index]+'\n'+s).trim().slice(-4000)}
  const run=(...args)=>command(dir,args,log)
  const next=()=>{state.status[index++]='pass';if(index<4)state.status[index]='running'}
  try{
    state.status[0]='running'
    for(const [name,data] of files){
      const path=join(dir,name)
      mkdirSync(dirname(path),{recursive:true});writeFileSync(path,data)
    }
    if(install)await run(...npmCommand(['ci','--no-audit','--no-fund']))
    if(py)await run(python,'-m','compileall','-q','.')
    else if(build)await run(...npmCommand(['run','build']))
    else for(const name of js)await run(process.execPath,'--check',join(dir,name))
    next()
    if(py)await run(python,'-m','pytest','-q')
    else if(scripts.test){
      const output=await run(...npmCommand(['test']))
      if(/^(?:#|ℹ) pass 0\s*$/m.test(output))throw Error('未找到实际通过的测试')
    }
    else{
      const output=await run(process.execPath,'--test','--test-reporter=tap')
      if(!/^# pass [1-9]/m.test(output))throw Error('未找到实际通过的测试')
    }
    next()
    state.report=await review(batches,(i,n)=>log('正在评审第 '+i+' / '+n+' 批'))
    log('评分 '+state.report.score+' / 100')
    if(!state.report.pass)throw Error('未达到 AI 评审标准，请查看风险并修复')
    next()
    if(wheel){
      await run(python,'-m','build','--wheel','--outdir','dist')
      if(!lstatSync(join(dir,'dist')).isDirectory())throw Error('无效的 wheel 目录')
      const wheels=[...collect(join(dir,'dist'),true)].filter(([name])=>name.endsWith('.whl')&&!name.includes('/'))
      if(wheels.length!==1||!wheels[0][1].length)throw Error('没有生成唯一有效的 wheel')
      return {name:wheels[0][0],data:wheels[0][1]}
    }
    let output=files
    if(build){
      const folder=['dist','build','out'].find(x=>lstatSync(join(dir,x),{throwIfNoEntry:false})?.isDirectory())
      if(!folder)throw Error('未找到构建目录 dist、build 或 out')
      output=collect(join(dir,folder),true)
      if(!output.size)throw Error('构建目录为空')
    }
    return {name:build?'build.zip':'source.zip',data:zip(output)}
  }catch(e){
    log(e.message);state.status[index]='fail'
    for(let i=index+1;i<4;i++)state.status[i]='skipped'
    throw e
  }finally{
    if(index===3&&state.status[3]==='running')state.status[3]='pass'
    rmSync(dir,{recursive:true,force:true,maxRetries:3})
  }
}
