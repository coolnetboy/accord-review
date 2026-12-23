import {randomUUID} from 'node:crypto'
export function memoryStore(){
  const rows=new Map()
  return {
    async getWithMetadata(key){return structuredClone(rows.get(key))??null},
    async setJSON(key,data,options={}){
      const current=rows.get(key)
      if((options.onlyIfNew&&current)||(options.onlyIfMatch&&options.onlyIfMatch!==current?.etag))return {modified:false}
      const etag=randomUUID()
      rows.set(key,{data:structuredClone(data),etag})
      return {modified:true,etag}
    },
    async set(key,value){rows.set(key,value)},
    async delete(key){rows.delete(key)},
    async get(key){return rows.get(key)}
  }
}
