import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {randomUUID} from 'node:crypto'

export function remoteCommand({target,name,repo,tag,host,dir}){
  if(typeof name!=='string'||!/^[\w][\w.+-]{0,170}\.(zip|tar|gz|xz|whl|exe|bin|elf|hex|uf2|ko|dtb|img|deb|rpm|apk|json|pdf)$/i.test(name))
    throw Error('请使用英文或数字开头的标准产物文件名，不含空格或路径')
  if(target==='github'){
    if(typeof repo!=='string'||!/^[\w][\w.-]*\/[\w][\w.-]*$/.test(repo)||typeof tag!=='string'||!/^[\w][\w.+-]*$/.test(tag))
      throw Error('请填写 owner/repo 和已存在的 Release 标签')
    return ['gh',['release','upload',tag,name,'--repo','github.com/'+repo]]
  }
  if(target==='ssh'||target==='server'){
    if(typeof host!=='string'||!/^(?:[\w][\w.-]*@)?[\w][\w.-]*$/.test(host)||typeof dir!=='string'||!/^\/[\w./-]+$/.test(dir)||dir.split('/').includes('..'))
      throw Error('请用 SSH 主机别名或 user@host，目录使用无空格的绝对路径')
    const remote=host+':'+dir.replace(/\/+$/,'')+'/'+randomUUID()+'-'+name
    return ['scp',['-B','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15',name,remote]]
  }
  throw Error('不支持的交付方式')
}

export async function deliver(options,data,run=promisify(execFile)){
  if(options.confirm!==true||!data.length||data.length>100*1024*1024)throw Error('请确认交付，单个远程文件需在 100 MB 以内')
  const [exe,args]=remoteCommand(options)
  const cwd=mkdtempSync(join(tmpdir(),'aicr-delivery-'))
  try{
    writeFileSync(join(cwd,options.name),data,{flag:'wx'})
    await run(exe,args,{cwd,timeout:180000,windowsHide:true,env:{...process.env,GH_PROMPT_DISABLED:'1'}})
    return {destination:exe==='gh'?'https://github.com/'+options.repo+'/releases/tag/'+options.tag:args.at(-1)}
  }catch(e){
    if(e.code==='ENOENT')throw Error('请先安装 '+exe+' 并加入 PATH')
    throw Error(exe==='gh'?'上传未确认，请检查 gh 登录、Release、权限或同名附件':'传输未确认，请检查 SSH 密钥、主机指纹和目标目录权限')
  }finally{rmSync(cwd,{recursive:true,force:true})}
}
