type Votes = Record<string, number>;
type Faculty = {nombre:string; carreras:{nombre:string}[]};
type Source = {criterios:string[]; facultades:Faculty[]; periodo:string; conteo:any};
export type Scope = "carrera"|"facultad"|"institucional";
export type Target = {scope:Scope; faculty?:Faculty; career?:string};
const title=(s:string)=>s.toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase());
export function targets(data:Source, level:string, faculty:number, career:number, mode:string):Target[]{
 const fs=faculty<0?data.facultades:[data.facultades[faculty]].filter(Boolean);
 if(level==="carrera")return fs.flatMap(f=>(career<0?f.carreras:[f.carreras[career]].filter(Boolean)).map(c=>({scope:"carrera",faculty:f,career:c.nombre})));
 const result:Target[]=faculty<0&&mode==="general"?[]:fs.map(f=>({scope:"facultad",faculty:f}));
 if(faculty<0&&mode!=="individuales")result.push({scope:"institucional"});
 return result;
}
export function reportPayload(data:Source,t:Target){
 const counts=data.conteo;
 if(!counts?.criterio_facultad||!counts?.criterio_carrera||!data.criterios.length)throw Error("No hay conteos de respuestas disponibles.");
 function stats(scope:Scope,fac?:string,car?:string){
  let sample=0;
  const criterios=data.criterios.map((nombre,i)=>{
   const source=scope==="carrera"?counts.criterio_carrera[nombre]:counts.criterio_facultad[nombre];
   if(!source)throw Error("Faltan conteos para "+nombre);
   const groups:Votes[]=scope==="institucional"?Object.values(source):[source[scope==="carrera"?fac+"|||"+car:fac!]].filter(Boolean);
   let n=0,sum=0;
   for(const v of groups)for(let k=1;k<=5;k++){const count=Number(v[k]||0);n+=count;sum+=k*count;}
   if(i===0)sample=n;
   return {nombre,valor:n?Number((100*sum/(5*n)).toFixed(2)):0};
  });
  const total=criterios.reduce((a,c)=>a+c.valor,0)/criterios.length;
  return {criterios,muestra:sample,promedioGeneral:total/20,porcentajeSatisfaccion:total};
 }
 const result=stats(t.scope,t.faculty?.nombre,t.career);
 const comparison=t.scope==="carrera"?[]:(t.scope==="facultad"?[t.faculty!]:data.facultades).flatMap(f=>[
 ...(t.scope==="institucional"?[{nombre:title(f.nombre),nivel:"Facultad",...stats("facultad",f.nombre)}]:[]),
 ...f.carreras.map(c=>({nombre:title(c.nombre),nivel:title(f.nombre),...stats("carrera",f.nombre,c.nombre)}))
 ]);
 return {...result,scope:t.scope,facultad:t.faculty?title(t.faculty.nombre):"Todas las facultades",carrera:t.career?title(t.career):t.faculty?title(t.faculty.nombre):"Universidad Estatal de Milagro",periodo:data.periodo,comparison};
}
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export const safeName=(s:string)=>s.replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").trim()||"Informe";
// ZIP store (sin compresión): los PDF ya contienen streams comprimidos.
export async function zipReports(files:{name:string;blob:Blob}[]){
 const parts:BlobPart[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
 const crc=(b:Uint8Array)=>{let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 for(const f of files){
  const name=new TextEncoder().encode(f.name),bytes=new Uint8Array(await f.blob.arrayBuffer()),checksum=crc(bytes);
  const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,checksum,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,name.length,true);h.set(name,30);
  const c=new Uint8Array(46+name.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,checksum,true);w.setUint32(20,bytes.length,true);w.setUint32(24,bytes.length,true);w.setUint16(28,name.length,true);w.setUint32(42,offset,true);c.set(name,46);
  parts.push(h,bytes);central.push(c);offset+=h.length+bytes.length;centralSize+=c.length;
 }
 if(files.length>65535||offset+centralSize>0xffffffff)throw Error("El lote supera el tamaño ZIP permitido.");
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:"application/zip"});
}
