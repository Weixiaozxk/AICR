import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {delimiter,isAbsolute,join} from 'node:path'
import {accessSync,constants,statSync} from 'node:fs'
import {tmpdir} from 'node:os'

const exec=promisify(execFile)
function locate(name){
  for(const dir of (process.env.PATH||'').split(delimiter)){
    if(!isAbsolute(dir))continue
    const file=join(dir,process.platform==='win32'?name+'.exe':name)
    try{
      accessSync(file,constants.X_OK)
      if(statSync(file).isFile())return file
    }catch{}
  }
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
