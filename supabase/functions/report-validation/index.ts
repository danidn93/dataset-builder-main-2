import { createClient } from "npm:@supabase/supabase-js@2.86.0";
import QRCode from "npm:qrcode@1.5.4";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"GET, POST, OPTIONS"};
const json = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 let stage="inicio";
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 try {
  if(req.method==="GET"){
   const id=new URL(req.url).searchParams.get("id")||"";
   if(!uuid.test(id))return json({error:"Código no válido"},400);
   const {data,error}=await db.from("issued_reports").select("id,code,scope,tipo,facultad,carrera,periodo,dedicacion,sha256,estado,created_at").eq("id",id).maybeSingle();
   if(error)throw error;
   if(!data)return json({error:"Informe no encontrado"},404);
   const signed=await db.storage.from("issued-reports").createSignedUrl(id+".pdf",300,{download:true});
   if(signed.error)throw signed.error;
   const {id: _internalId, ...publicData} = data;
   return json({...publicData,download:signed.data.signedUrl});
  }
  if(req.method!=="POST")return json({error:"Método no permitido"},405);
  const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"";
  const {data:{user},error:authError}=await db.auth.getUser(token);
  if(authError||!user)return json({error:"No autorizado"},401);
  const prepare=req.headers.get("content-type")?.includes("application/json");
  const body=prepare?await req.json():await req.formData();
  const get=(key:string)=>String(prepare?body[key]??"":body.get(key)??"");
  const versionId=get("versionId");
  if(!uuid.test(versionId))return json({error:"Versión no válida"},400);
  // Use the caller's actual RLS permissions, not a separate ownership rule.
  const caller=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{
   global:{headers:{Authorization:"Bearer "+token}},
   auth:{persistSession:false,autoRefreshToken:false}
  });
  const {data:version,error:ve}=await caller.from("dataset_versions").select("id,dataset_id").eq("id",versionId).maybeSingle();
  if(ve){console.error("Version access:",ve);return json({error:"No se pudo verificar el acceso a la versión"},403);}
  if(!version)return json({error:"No autorizado para esta versión"},403);
  const {data:dataset,error:de}=await caller.from("datasets").select("id").eq("id",version.dataset_id).maybeSingle();
  if(de){console.error("Dataset access:",de);return json({error:"No se pudo verificar el acceso al dataset"},403);}
  if(!dataset)return json({error:"No autorizado para este dataset"},403);
  stage="buscar informe existente";
  const fingerprint=get("fingerprint");
  if(!/^[0-9a-f]{64}$/.test(fingerprint))return json({error:"Huella de contenido no válida"},400);
  const identity={version_id:versionId,tipo:get("tipo"),scope:get("scope")||"carrera",facultad:get("facultad"),carrera:get("carrera"),periodo:get("periodo"),dedicacion:get("dedicacion"),fingerprint};
  const findOriginal=async()=>{
   const {data,error}=await db.from("issued_reports").select("id,code").match(identity).eq("estado","vigente").order("created_at",{ascending:true}).limit(1).maybeSingle();
   if(error)throw error;
   if(!data)return null;
   const signed=await db.storage.from("issued-reports").createSignedUrl(data.id+".pdf",300);
   if(signed.error)throw signed.error;
   return {code:data.code,download:signed.data.signedUrl};
  };
  const original=await findOriginal();
  if(original)return json(original);
  stage=prepare?"reservar código":"guardar PDF";
  if(prepare){
   const origin=new URL(Deno.env.get("REPORT_PUBLIC_ORIGIN")||get("origin"));
   if(origin.protocol!=="https:" && !(origin.protocol==="http:"&&origin.hostname==="localhost"))return json({error:"Configure una URL pública HTTPS"},400);
   const id=crypto.randomUUID(),url=origin.origin+"/validar/"+id;
   const {data: reservation,error: re}=await db.from("report_code_reservations").insert({id,issued_by:user.id,version_id:versionId}).select("code").single();
   if(re)throw re;
   return json({id,code:reservation.code,url,qr:await QRCode.toDataURL(url,{width:480,margin:4,errorCorrectionLevel:"M",color:{dark:"#1c3247",light:"#ffffff"}})});
  }
  const id=get("id"),tipo=get("tipo"),pdf=body.get("pdf"),scope=get("scope")||"carrera";
  if(!["carrera","facultad","institucional"].includes(scope))return json({error:"Alcance no válido"},400);
  if(!uuid.test(id)||!["Docente","Estudiantil"].includes(tipo)||!(pdf instanceof File)||pdf.size>10485760||pdf.size<5)return json({error:"Informe no válido"},400);
  const {data:reservation,error:re}=await db.from("report_code_reservations").select("code").eq("id",id).eq("issued_by",user.id).eq("version_id",versionId).maybeSingle();
  if(re)throw re;
  if(!reservation)return json({error:"Código de emisión no reservado"},400);
  const bytes=await pdf.arrayBuffer();
  if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")return json({error:"Archivo no válido"},400);
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const fields={facultad:get("facultad"),carrera:get("carrera"),periodo:get("periodo"),dedicacion:get("dedicacion")};
  if(Object.values(fields).some(v=>!v||v.length>500))return json({error:"Metadatos no válidos"},400);
  const upload=await db.storage.from("issued-reports").upload(id+".pdf",bytes,{contentType:"application/pdf",upsert:false});
  if(upload.error)throw upload.error;
  const inserted=await db.from("issued_reports").insert({id,version_id:versionId,issued_by:user.id,tipo,scope,sha256,fingerprint,code:reservation.code,...fields});
  if(inserted.error){await db.storage.from("issued-reports").remove([id+".pdf"]);if(inserted.error.code==="23505"){const existing=await findOriginal();if(existing)return json(existing);}throw inserted.error;}
  return json({id,sha256});
 }catch(e){console.error("report-validation",stage,e);const code=typeof e==="object"&&e!==null&&"code" in e?String(e.code):"";return json({error:code==="42703"||code==="PGRST204"?"Falta aplicar la migración de reutilización de informes (fingerprint).":"No se pudo procesar el informe: "+stage,code:code||undefined},500);}
});
