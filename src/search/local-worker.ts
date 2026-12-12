import {buildConfig} from '../config/loader.js';
import {prepareIndex,semanticRecall} from './local-semantic.js';

process.once('message',async (job:{stateDir:string;dir:string;query?:string;synonyms?:string[][];scope?:import('./local-semantic.js').RecallScope|boolean})=>{
  const {stateDir,dir,query}=job;
  const config=buildConfig({stateDir,synonyms:job.synonyms,search:{semanticModelDir:dir}});
  try {
    if(query===undefined){
      await prepareIndex(config,dir,async(n,total)=>{process.send?.({progress:[n,total]});});
      process.send?.({ready:true});
    } else {
      let source:number|undefined;
      const notes:unknown[]=[];
      const details={};
      const text=await semanticRecall(config,query,id=>{source=id;},(note,score)=>notes.push({note,score}),job.scope,details);
      process.send?.({text,source,notes,details});
    }
  } catch {
    process.exitCode=1;
  } finally {process.disconnect?.();}
});
