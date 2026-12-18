import type {CrossmemConfig} from '../config/schema.js';

export function outcomePath(config:CrossmemConfig, card:string, stageRevision?:number) {
  const name=stageRevision===undefined ? card : '阶段/'+card+'-r'+stageRevision;
  return config.layout.notes + '/任务成果/' + name + '.md';
}

export function revisionPath(config:CrossmemConfig,card:string,event:{pending?:unknown;revision?:unknown;reclosed?:unknown}){
  return outcomePath(config,event.reclosed?card+'-r'+event.revision:card,event.pending?Number(event.revision):undefined);
}
