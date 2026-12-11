import { supabase } from "@/integrations/supabase/client";
type Validation = { id: string; code: string; qr: string; url: string };
export const endpoint = import.meta.env.VITE_SUPABASE_URL + "/functions/v1/report-validation";
export const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
async function responseJson(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Error de validación");
  return data;
}
export async function emitirInforme(versionId: string, tipo: string, payload: { facultad: string; carrera: string; periodo: string; scope?: string }, dedicacion: string, render: (v: Validation) => Promise<Blob>) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Inicie sesión para emitir el informe.");
  const headers = { apikey: apiKey, Authorization: "Bearer " + session.access_token };
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(payload))))).map(b=>b.toString(16).padStart(2,"0")).join("");
  const metadata = {tipo,scope:payload.scope||"carrera",facultad:payload.facultad,carrera:payload.carrera,periodo:payload.periodo,dedicacion,fingerprint};
  const validation = await responseJson(await fetch(endpoint, { method: "POST", headers: {...headers, "Content-Type":"application/json"}, body: JSON.stringify({ action:"prepare", versionId, ...metadata, origin: window.location.origin }) }));
  const original = async (download:string,code:string) => {const response=await fetch(download);if(!response.ok)throw Error("No se pudo recuperar el informe original");return {blob:await response.blob(),code};};
  if(validation.download)return original(validation.download,validation.code);
  const pdf = await render(validation);
  const form = new FormData();
  form.append("id", validation.id);
  form.append("fingerprint",fingerprint);
  form.append("versionId", versionId);
  form.append("tipo", tipo);
  form.append("scope", payload.scope || "carrera");
  form.append("facultad", payload.facultad);
  form.append("carrera", payload.carrera);
  form.append("periodo", payload.periodo);
  form.append("dedicacion", dedicacion);
  form.append("pdf", pdf, "informe.pdf");
  const saved=await responseJson(await fetch(endpoint, {method:"POST",headers,body:form}));
  if(saved.download)return original(saved.download,saved.code);
  return {blob:pdf,code:validation.code};
}
