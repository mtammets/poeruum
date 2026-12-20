import {createReadStream} from 'node:fs';
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';

export function localMusicStore(directory){
  const json=async name=>{try{return JSON.parse(await readFile(join(directory,name),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
  const save=async(name,value)=>{const file=join(directory,name);await writeFile(file+'.tmp',JSON.stringify(value),{mode:0o600});await rename(file+'.tmp',file);};
  return {
    async load(){await mkdir(join(directory,'uploads'),{recursive:true,mode:0o700});return await json('state.json')??{jobs:[],removed:[]};},
    save:state=>save('state.json',state),
    readJournal:()=>json('pending-change.json'),
    async saveJournal(journal){await save('pending-change.json',journal);await save('last-programme.json',journal);},
    clearJournal:()=>unlink(join(directory,'pending-change.json')),
    putUpload:(id,bytes)=>writeFile(join(directory,'uploads',id),bytes,{mode:0o600}),
    openUpload:async id=>createReadStream(join(directory,'uploads',id)),
    removeUpload:id=>unlink(join(directory,'uploads',id)),
  };
}
