import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {delimiter,isAbsolute,join} from 'node:path'
import {accessSync,constants,readdirSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'

const exec=promisify(execFile)
function* directories(name,env,windows){
  yield* (env.PATH||'').split(windows?';':delimiter)
  if(!windows)return
  if(name==='git'&&env.USERPROFILE){
    yield join(env.USERPROFILE,'.cache','codex-runtimes','codex-primary-runtime','dependencies','native','git','cmd')
  }
  if(name==='codex'&&env.LOCALAPPDATA){
    const bin=join(env.LOCALAPPDATA,'OpenAI','Codex','bin')
    if(!isAbsolute(bin))return
    yield bin
    try{
      const versions=[]
      for(const entry of readdirSync(bin)){
        if(!/^[a-f0-9]{16,64}$/i.test(entry))continue
        const dir=join(bin,entry)
        try{versions.push({dir,time:statSync(join(dir,'codex.exe')).mtimeMs})}catch{}
      }
      for(const version of versions.sort((a,b)=>b.time-a.time))yield version.dir
    }catch{}
  }
}

export function locate(name,env=process.env,windows=process.platform==='win32'){
  for(const dir of directories(name,env,windows)){
    if(!isAbsolute(dir))continue
    const file=join(dir,windows?name+'.exe':name)
    try{
      accessSync(file,constants.X_OK)
      if(statSync(file).isFile())return file
    }catch{}
  }
}

export function executable(name){
  const file=locate(name)
  if(!file)throw Error(name==='codex'?'找不到 Codex CLI，请检查安装和登录状态':'找不到 Git，请检查安装路径')
  return file
}

async function probe(file,args){
  const opts={cwd:tmpdir(),timeout:8000,maxBuffer:65536,windowsHide:true}
  try{
    const {stdout,stderr}=await exec(file,args,opts)
    return {ok:true,text:stdout+'\n'+stderr}
  }catch(e){
    return {ok:false,text:e.killed?'':(e.stdout||'')+'\n'+(e.stderr||'')}
  }
}

export async function environment(find=locate,run=probe){
  async function version(name){
    const file=find(name)
    if(!file)return {state:'missing'}
    const result=await run(file,['--version'])
    const match=result.text.match(/^(?:codex-cli|codex|git version)\s+v?(\d+(?:\.\d+){1,4})/im)
    if(!result.ok||!match)return {state:'unknown'}
    const info={state:'ready',version:match[1]}
    if(name==='codex'){
      const login=await run(file,['login','status'])
      info.login=login.ok&&/^Logged in\b/im.test(login.text)?'ready':
        !login.ok&&/^Not logged in\b/im.test(login.text)?'signedOut':'unknown'
    }
    return info
  }
  const [codex,git]=await Promise.all([version('codex'),version('git')])
  return {codex,git,node:process.versions.node}
}
