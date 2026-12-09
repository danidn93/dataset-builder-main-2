import { supabase } from "@/integrations/supabase/client";
type Validation = { id: string; code: string; qr: string; url: string };
export const endpoint = import.meta.env.VITE_SUPABASE_URL + "/functions/v1/report-validation";
export const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
async function responseJson(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Error de validación");
  return data;
}
export async function emitirInforme(versionId: string, tipo: string, payload: { facultad: string; carrera: string; periodo: string }, dedicacion: string, render: (v: Validation) => Promise<Blob>) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Inicie sesión para emitir el informe.");
  const headers = { apikey: apiKey, Authorization: "Bearer " + session.access_token };
  const validation = await responseJson(await fetch(endpoint, { method: "POST", headers: {...headers, "Content-Type":"application/json"}, body: JSON.stringify({ action:"prepare", versionId, origin: window.location.origin }) }));
  const pdf = await render(validation);
  const form = new FormData();
  form.append("id", validation.id);
  form.append("versionId", versionId);
  form.append("tipo", tipo);
  form.append("facultad", payload.facultad);
  form.append("carrera", payload.carrera);
  form.append("periodo", payload.periodo);
  form.append("dedicacion", dedicacion);
  form.append("pdf", pdf, "informe.pdf");
  await responseJson(await fetch(endpoint, {method:"POST",headers,body:form}));
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url; a.download = "Informe_" + tipo + "_" + validation.code + ".pdf";
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
