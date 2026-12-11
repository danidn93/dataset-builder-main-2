import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { endpoint, apiKey } from "@/lib/reportValidation";
export default function ValidarInforme() {
  const { id } = useParams();
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState("");
  const [integrity, setIntegrity] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setReport(null); setError(""); setIntegrity("");
    fetch(endpoint + "?id=" + encodeURIComponent(id || ""), {headers:{apikey:apiKey},signal:controller.signal})
      .then(async r => {const d=await r.json(); if(!r.ok) throw Error(d.error || "No se pudo consultar"); return d;})
      .then(setReport).catch(e=>{if(e.name !== "AbortError")setError(e.message);});
    return () => controller.abort();
  }, [id]);
  return <main className="min-h-screen bg-slate-100 p-6 flex items-center justify-center">
    <section className="w-full max-w-xl rounded-xl bg-white shadow p-8 space-y-5">
      <header className="border-b pb-4 text-[#1c3247]"><p className="font-bold text-xl">UNEMI</p><p>Dirección de Aseguramiento de la Calidad</p><h1 className="text-2xl font-bold mt-4">Validación de informes</h1></header>
      {error ? <p role="alert" className="text-red-700">{error}</p> : !report ? <p>Consultando documento...</p> : <>
        <p className={report.estado === "vigente" ? "text-green-700 font-bold" : "text-amber-700 font-bold"}>{report.estado === "vigente" ? "Informe registrado y vigente" : "Informe " + report.estado}</p>
        <dl className="space-y-3">{[["Código",report.code],["Tipo",report.tipo],["Alcance",report.scope === "institucional" ? "Institucional" : report.scope === "facultad" ? "Facultad" : "Carrera"],["Facultad",report.facultad],...(report.scope==="carrera"?[["Carrera",report.carrera]]:[]),["Período",report.periodo],["Dedicación",report.dedicacion],["Emisión",new Date(report.created_at).toLocaleString("es-EC",{timeZone:"America/Guayaquil"})]].map(([k,v])=><div key={k}><dt className="text-sm text-slate-500">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl>
        {report.download && <a className="block rounded bg-[#1c3247] text-white text-center p-3" href={report.download}>Descargar informe original</a>}
        <p className="text-sm text-slate-600">El QR identifica el registro. Para comprobar que su PDF no fue alterado, seleccione el archivo.</p>
        <input type="file" accept="application/pdf" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer()))).map(b=>b.toString(16).padStart(2,"0")).join("");setIntegrity(hash===report.sha256?"El archivo coincide con el original.":"El archivo no coincide con el original.");}catch{setIntegrity("No se pudo verificar el archivo.");}}}/>
        <p role="status">{integrity}</p>
      </>}
    </section>
  </main>;
}
