import { targets, reportPayload, zipReports, download, safeName } from "@/lib/reportBatch";
import { emitirInforme } from "@/lib/reportValidation";
import { toast } from "sonner";
import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Chart from "chart.js/auto";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { FileDown, Share2, FileChartColumn, FileArchive, FileText, Download } from "lucide-react";

// IMÁGENES PDF (ajusta según tu proyecto)
import portadaImg from "@/assets/pdf/portada.png?base64";
import curvaImg from "@/assets/pdf/curva.png?base64";
import curvadocenteImg from "@/assets/pdf/curvadocente.png?base64";
import footerImg from "@/assets/pdf/footer.png?base64";

// PDF GEN (ajusta según tu proyecto)
import { generarReportePDF } from "@/lib/pdfGenerator";
import { generarReportePDFDocente } from "@/lib/pdfGeneratorDocente";

// Colores institucionales UNEMI
const COLORES_UNEMI = [
  "#1c3247",
  "#264763",
  "#335f7f",
  "#3c7aa0",
  "#4597bf", // Azules
  "#fc7e00",
  "#ea7d06",
  "#f48521",
  "#f78d37",
  "#f7964d", // Naranjas
  "#fe9900",
  "#da8b33",
  "#f28f19",
  "#ef922e",
  "#f49d47", // Naranjas alternos
  "#002E45",
  "#222223", // Azul oscuro y negro
];

interface Carrera {
  nombre: string;
  total: number;
  criterios: number[];
}

interface Facultad {
  nombre: string;
  total: number;
  carreras: Carrera[];
}

interface Data {
  global: number;
  criterios: string[];
  facultades: Facultad[];
  datasetName: string;
  periodo: string;
  votos_por_numero?: any;
  conteo?: any; // Objeto con los datos de conteo para calcular muestra
}

function toTitle(str: string) {
  return str
    .toLowerCase()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function wrapLabel(text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const testLine = currentLine + " " + words[i];
    if (testLine.length <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = words[i];
    }
  }
  lines.push(currentLine);
  return lines;
}

export default function Dashboard() {
  const { versionId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFacIdx, setSelectedFacIdx] = useState(0);
  const [selectedCarIdx, setSelectedCarIdx] = useState(0);
  const [modalPDF, setModalPDF] = useState(false);
  const [issuingReport, setIssuingReport] = useState(false);
  const [pdfLevel,setPdfLevel]=useState("carrera");
  const [pdfMode,setPdfMode]=useState("individuales");
  const [progress,setProgress]=useState("");
  const [failedTargets,setFailedTargets]=useState<ReturnType<typeof targets>>([]);
  const [pdfFacultadIdx, setPdfFacultadIdx] = useState(0);
  const [pdfCarreraIdx, setPdfCarreraIdx] = useState(0);
  const [pdfTipo, setPdfTipo] = useState<"Docente" | "Estudiantil">("Estudiantil");

  // ✅ NUEVO: filtro por dedicación (solo si existe en data)
  const [dedicaciones, setDedicaciones] = useState<string[]>([]);
  const [dedicacionSeleccionada, setDedicacionSeleccionada] =
    useState<string>("ALL");

  const canvases = {
    facultades: useRef<HTMLCanvasElement>(null),
    globalCriterios: useRef<HTMLCanvasElement>(null),
    detalle: useRef<HTMLCanvasElement>(null),
    radar: useRef<HTMLCanvasElement>(null),
  };

  const charts = useRef<Record<string, Chart>>({});

  useEffect(() => {
    const style = document.createElement("style");
    style.innerHTML = `body { margin: 0 !important; padding: 0 !important; background: #1c3247 !important; }`;
    document.head.appendChild(style);
  }, []);

  // ✅ NUEVO: detectar si existe DEDICACION en dataset_rows.data para esta versionId
  // Si existe, cargar los valores únicos y habilitar el filtro.
  useEffect(() => {
    const cargarDedicaciones = async () => {
      try {
        if (!versionId) return;

        const dedRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/dataset_rows?version_id=eq.${versionId}&select=data`,
          {
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            },
          }
        );

        const rows = await dedRes.json();

        const dedSet = new Set<string>();
        rows.forEach((r: any) => {
          const val = r?.data?.DEDICACION;
          if (val !== undefined && val !== null && String(val).trim() !== "") {
            dedSet.add(String(val).trim());
          }
        });

        const arr = Array.from(dedSet);

        setDedicaciones(arr);

        // Si ya no hay dedicaciones, forzar ALL
        if (arr.length === 0) setDedicacionSeleccionada("ALL");
      } catch (e) {
        // Si falla este fetch, no rompemos el dashboard; solo no hay filtro
        setDedicaciones([]);
        setDedicacionSeleccionada("ALL");
      }
    };

    cargarDedicaciones();
  }, [versionId]);

  // ✅ MODIFICADO: ahora recarga análisis cuando cambie la dedicación seleccionada
  useEffect(() => {
    const cargar = async () => {
      try {
        setLoading(true);

        const vRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/dataset_versions?id=eq.${versionId}&select=periodo,dataset_id`,
          {
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            },
          }
        );
        const version = (await vRes.json())[0];

        const dRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/datasets?id=eq.${version.dataset_id}&select=nombre`,
          {
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            },
          }
        );
        const datasetName = (await dRes.json())[0]?.nombre || "Sin nombre";

        // ✅ Enviar dedicacion opcional a analisis-version
        const aRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analisis-version`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY}`,
            },
            body: JSON.stringify({
              versionId,
              dedicacion:
                dedicacionSeleccionada === "ALL"
                  ? null
                  : dedicacionSeleccionada,
            }),
          }
        );

        const analisis = await aRes.json();

        // 🔥 AQUÍ SE HACE EL FETCH DEL CONTEO DESDE dataset_analysis
        const conteoRes = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/dataset_analysis?version_id=eq.${versionId}&select=conteo`,
          {
            headers: {
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
            },
          }
        );
        const conteoData = await conteoRes.json();
        const conteo = analisis.votos_por_numero || (dedicacionSeleccionada === "ALL" ? conteoData[0]?.conteo : null);
        if(dedicacionSeleccionada !== "ALL" && analisis.dedicacion_aplicada !== dedicacionSeleccionada) throw Error("No se aplicó el filtro de dedicación");

        setData({
          global: analisis.global,
          criterios: analisis.criterios,
          facultades: analisis.facultades,
          datasetName,
          periodo: version.periodo || "",
          votos_por_numero: analisis.votos_por_numero,
          conteo,
        });

        // Cuando cambia el filtro, reiniciamos selección para evitar índices inválidos
        setSelectedFacIdx(0);
        setSelectedCarIdx(0);
        setPdfFacultadIdx(0);
        setPdfCarreraIdx(0);
      } catch (e) {
        alert("Error al cargar dashboard");
        setData(null);
      } finally {
        setLoading(false);
      }
    };

    if (versionId) cargar();
  }, [versionId, dedicacionSeleccionada]);

  useEffect(() => {
    if (!data) return;

    Object.values(charts.current).forEach((c) => c?.destroy());
    charts.current = {};

    const isMobile = window.innerWidth < 768;

    // Plugin: Etiquetas arriba en naranja con mejor espaciado en móvil (SOLO PARA GRÁFICOS DE BARRAS)
    const barLabelsTop = {
      id: "barLabelsTop",
      afterDatasetsDraw(chart: Chart) {
        // Solo aplicar a gráficos de barras, NO al radar
        if ((chart.config as any).type !== "bar") return;

        const ctx = chart.ctx;
        ctx.save();
        ctx.font = `bold ${isMobile ? "10px" : "14px"} Montserrat, sans-serif`;
        ctx.fillStyle = "#fc7e00";
        ctx.textAlign = "center";

        chart.data.datasets.forEach((ds, i) => {
          chart.getDatasetMeta(i).data.forEach((bar: any, j: number) => {
            const val = ds.data[j] as number;
            const yOffset = isMobile ? -5 : -10;
            ctx.fillText(val.toFixed(2) + "%", bar.x, bar.y + yOffset);
          });
        });

        ctx.restore();
      },
    };

    Chart.register(barLabelsTop);

    // Configuración de tooltips multilínea
    const multilineTooltipCallbacks = {
      title: (items: any) => {
        const idx = items[0].dataIndex;
        const label = items[0].chart.data.labels[idx];
        return Array.isArray(label) ? label.join(" ") : label;
      },
    };

    // FACULTADES
    const facultadesColors = data.facultades.map(
      (_, i) => COLORES_UNEMI[i % COLORES_UNEMI.length]
    );

    charts.current.facultades = new Chart(canvases.facultades.current!, {
      type: "bar",
      data: {
        labels: data.facultades.map((f) => wrapLabel(toTitle(f.nombre), 25)),
        datasets: [
          {
            data: data.facultades.map((f) => f.total),
            backgroundColor: facultadesColors,
            borderRadius: 7,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            callbacks: multilineTooltipCallbacks,
          },
        } as any,
        scales: {
          x: {
            display: !isMobile,
            ticks: {
              font: {
                size: 12,
                family: "Inter, sans-serif",
              },
              maxRotation: 0,
              minRotation: 0,
            },
          },
          y: {
            beginAtZero: true,
            max: 100,
            display: !isMobile,
          },
        },
      },
    });

    // GLOBAL CRITERIOS
    const proms = data.criterios.map((_, i) => {
      let sum = 0,
        count = 0;
      data.facultades.forEach((f) =>
        f.carreras.forEach((c) => {
          if (!isNaN(c.criterios[i])) {
            sum += c.criterios[i];
            count++;
          }
        })
      );
      return count ? sum / count : 0;
    });

    const criteriosColors = data.criterios.map(
      (_, i) => COLORES_UNEMI[i % COLORES_UNEMI.length]
    );

    charts.current.global = new Chart(canvases.globalCriterios.current!, {
      type: "bar",
      data: {
        labels: data.criterios.map((c) => wrapLabel(c, 20)),
        datasets: [
          {
            data: proms,
            backgroundColor: criteriosColors,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            callbacks: multilineTooltipCallbacks,
          },
        } as any,
        scales: {
          x: {
            display: !isMobile,
            ticks: {
              font: {
                size: 11,
                family: "Inter, sans-serif",
              },
              maxRotation: 0,
              minRotation: 0,
            },
          },
          y: {
            max: 100,
            display: !isMobile,
          },
        },
      },
    });

    actualizarDetalle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const actualizarDetalle = () => {
    if (!data) return;

    const fac = data.facultades[selectedFacIdx];
    const car = fac.carreras[selectedCarIdx];
    const isMobile = window.innerWidth < 768;

    const detalleColors = data.criterios.map(
      (_, i) => COLORES_UNEMI[i % COLORES_UNEMI.length]
    );

    const multilineTooltipCallbacks = {
      title: (items: any) => {
        const idx = items[0].dataIndex;
        const label = items[0].chart.data.labels[idx];
        return Array.isArray(label) ? label.join(" ") : label;
      },
    };

    // DETALLE
    if (charts.current.detalle) charts.current.detalle.destroy();
    charts.current.detalle = new Chart(canvases.detalle.current!, {
      type: "bar",
      data: {
        labels: data.criterios.map((c) => wrapLabel(c, 20)),
        datasets: [
          {
            data: car.criterios,
            backgroundColor: detalleColors,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            callbacks: multilineTooltipCallbacks,
          },
        } as any,
        scales: {
          x: {
            display: !isMobile,
            ticks: {
              font: {
                size: 11,
                family: "Inter, sans-serif",
              },
              maxRotation: 0,
              minRotation: 0,
            },
          },
          y: {
            max: 100,
            display: !isMobile,
          },
        },
      },
    });

    // RADAR - Labels multilinea en escritorio, sin etiquetas de porcentaje encima
    if (charts.current.radar) charts.current.radar.destroy();
    charts.current.radar = new Chart(canvases.radar.current!, {
      type: "radar",
      data: {
        labels: data.criterios.map((c) => (isMobile ? "" : wrapLabel(c, 25))),
        datasets: [
          {
            label: toTitle(car.nombre),
            data: car.criterios,
            backgroundColor: "rgba(252, 126, 0, 0.15)",
            borderColor: "#fc7e00",
            borderWidth: 2,
            pointBackgroundColor: "#fc7e00",
            pointBorderColor: "#fff",
            pointHoverBackgroundColor: "#fff",
            pointHoverBorderColor: "#fc7e00",
            pointRadius: 4,
            pointHoverRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: true,
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                return data.criterios[idx];
              },
              label: (context) => {
                return context.parsed.r.toFixed(2) + "%";
              },
            },
          },
        } as any,
        scales: {
          r: {
            angleLines: {
              color: "rgba(0, 0, 0, 0.1)",
            },
            grid: {
              color: "rgba(0, 0, 0, 0.1)",
            },
            ticks: {
              display: !isMobile,
              backdropColor: "transparent",
              font: {
                size: 10,
                family: "Inter, sans-serif",
              },
            },
            pointLabels: {
              display: !isMobile,
              font: {
                size: 11,
                family: "Inter, sans-serif",
              },
              color: "#1c3247",
              padding: 15,
            },
            suggestedMin: 60,
            suggestedMax: 100,
          },
        },
      },
    });
  };

  useEffect(
    () => actualizarDetalle(),
    [selectedFacIdx, selectedCarIdx, data] // sin cambios
  );

  if (loading)
    return (
      <div className="text-white text-3xl text-center mt-24 font-aventura">
        Cargando...
      </div>
    );

  if (!data)
    return (
      <div className="text-red-500 text-3xl text-center mt-24 font-aventura">
        Error al cargar datos
      </div>
    );

  const fac = data.facultades[selectedFacIdx];

  return (
    <div className="min-h-screen font-avenir">
      <div
        style={{
          maxWidth: "1200px",
          margin: "2em auto",
          background: "white",
          borderRadius: "16px",
          padding: window.innerWidth < 768 ? "20px" : "40px",
          boxShadow: "0 6px 24px rgba(28,50,71,0.13)",
        }}
      >
        <div className="flex flex-col sm:flex-row justify-end gap-3 mb-6">
          <Dialog open={modalPDF} onOpenChange={v=>{if(!issuingReport)setModalPDF(v);}}>
            <Button
              className="bg-accent hover:bg-accent/90 text-white rounded-lg h-12 text-base font-semibold font-aventura w-full sm:w-auto"
              onClick={() => { if (!failedTargets.length) setProgress(""); setModalPDF(true); }}
            >
              <FileDown className="mr-2 h-5 w-5" /> Generar PDF
            </Button>

            <DialogContent className="w-[calc(100%-2rem)] sm:max-w-[680px] max-h-[90dvh] overflow-y-auto rounded-2xl p-6 gap-0">
              <DialogHeader className="border-b border-border pb-5 pr-6 text-left">
                <div className="flex items-center gap-3">
                  <FileChartColumn className="h-6 w-6 shrink-0 text-[#1c3247]" />
                  <div>
                    <DialogTitle className="text-lg font-semibold text-[#1c3247]">Generar informes de satisfacción</DialogTitle>
                    <DialogDescription className="mt-1">Configure el alcance de los informes.</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-5 pt-5">
                <fieldset disabled={issuingReport} className="space-y-5 disabled:opacity-70">
                  <fieldset className="space-y-3">
                    <legend className="text-sm text-muted-foreground">Tipo de informe</legend>
                    <div className="flex flex-wrap gap-x-6 gap-y-3">
                      {(["Estudiantil","Docente"] as const).map(t=><label key={t} className="flex cursor-pointer items-center gap-2 text-sm"><input type="radio" name="report-type" className="h-4 w-4 accent-[#1c3247]" checked={pdfTipo===t} onChange={()=>{setPdfTipo(t);setFailedTargets([]);setProgress("");}}/>{t}</label>)}
                    </div>
                  </fieldset>
                  <fieldset className="space-y-3">
                    <legend className="text-sm text-muted-foreground">Nivel de generación</legend>
                    {["carrera","facultad"].map(level=><label key={level} className="flex cursor-pointer items-center gap-2 text-sm"><input type="radio" name="report-level" className="h-4 w-4 accent-[#1c3247]" checked={pdfLevel===level} onChange={()=>{setPdfLevel(level);setPdfCarreraIdx(-1);setPdfMode("individuales");setFailedTargets([]);setProgress("");}}/>{level==="carrera"?"Por carrera":"Por facultad"}</label>)}
                  </fieldset>
                  <div className="space-y-2">
                    <label htmlFor="report-faculty" className="text-sm text-muted-foreground">Facultad</label>
                    <Select disabled={issuingReport} value={String(pdfFacultadIdx)} onValueChange={v=>{setPdfFacultadIdx(+v);setPdfCarreraIdx(-1);setFailedTargets([]);setProgress("");}}>
                      <SelectTrigger id="report-faculty" className="h-10 rounded-full px-4"><SelectValue/></SelectTrigger>
                      <SelectContent><SelectItem value="-1">Todas las facultades</SelectItem>{data.facultades.map((f,i)=><SelectItem key={i} value={String(i)}>{toTitle(f.nombre)}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  {pdfLevel==="carrera"&&<div className="space-y-2">
                    <label htmlFor="report-career" className="text-sm text-muted-foreground">Carrera</label>
                    <Select disabled={issuingReport||pdfFacultadIdx<0} value={String(pdfFacultadIdx<0?-1:pdfCarreraIdx)} onValueChange={v=>{setPdfCarreraIdx(+v);setFailedTargets([]);setProgress("");}}>
                      <SelectTrigger id="report-career" className="h-10 rounded-full px-4"><SelectValue/></SelectTrigger>
                      <SelectContent><SelectItem value="-1">Todas las carreras</SelectItem>{pdfFacultadIdx>=0&&data.facultades[pdfFacultadIdx]?.carreras.map((c,i)=><SelectItem key={i} value={String(i)}>{toTitle(c.nombre)}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>}
                  {pdfLevel==="facultad"&&pdfFacultadIdx<0&&<fieldset className="space-y-3">
                    <legend className="text-sm text-muted-foreground">Modalidad de generación</legend>
                    {[["individuales","Un informe por cada facultad","Descarga masiva en ZIP."],["general","Informe general institucional","Un PDF consolidado de todas las facultades y carreras."],["ambos","Informes individuales y general","ZIP con los informes por facultad y el consolidado institucional."]].map(([value,title,description])=><label key={value} className="flex cursor-pointer items-start gap-3 text-sm"><input type="radio" name="report-mode" className="mt-1 h-4 w-4 shrink-0 accent-[#1c3247]" checked={pdfMode===value} onChange={()=>{setPdfMode(value);setFailedTargets([]);setProgress("");}}/><span><span className="block font-medium">{title}</span><span className="block text-xs text-muted-foreground mt-1">{description}</span></span></label>)}
                  </fieldset>}
                </fieldset>
                <div className="border-t border-border pt-5 flex items-center gap-3">
                  {(pdfLevel==="carrera"?(pdfFacultadIdx<0||pdfCarreraIdx<0):pdfFacultadIdx<0&&pdfMode!=="general")?<FileArchive className="h-6 w-6 shrink-0 text-[#1c3247]"/>:<FileText className="h-6 w-6 shrink-0 text-[#1c3247]"/>}
                  <div className="flex-1"><p className="text-sm font-semibold">Formato de descarga</p><p className="text-xs text-muted-foreground">{(pdfLevel==="carrera"?(pdfFacultadIdx<0||pdfCarreraIdx<0):pdfFacultadIdx<0&&pdfMode!=="general")?"Archivo ZIP con informes individuales":"Documento PDF"}</p></div>
                  <span className="text-xs text-muted-foreground text-right">{failedTargets.length||targets(data,pdfLevel,pdfFacultadIdx,pdfFacultadIdx<0?-1:pdfCarreraIdx,pdfMode).length} informes</span>
                </div>
                {progress&&<div role="status" className="space-y-2 text-sm text-muted-foreground">{progress}{issuingReport&&<div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full w-1/3 animate-pulse rounded-full bg-[#1c3247]"/></div>}</div>}
                <Button className="w-full h-11 rounded-lg bg-[#1c3247] hover:bg-[#264763] text-white" disabled={issuingReport} onClick={async()=>{
                  if(issuingReport||!versionId)return;
                  const list=failedTargets.length?failedTargets:targets(data,pdfLevel,pdfFacultadIdx,pdfFacultadIdx<0?-1:pdfCarreraIdx,pdfMode);
                  if(!list.length)return;
                  setIssuingReport(true);setFailedTargets([]);
                  const files:{name:string;blob:Blob}[]=[],failed:typeof list=[];
                  const batch=pdfLevel==="carrera"?(pdfFacultadIdx<0||pdfCarreraIdx<0):pdfFacultadIdx<0&&pdfMode!=="general";
                  try{
                    for(let i=0;i<list.length;i++){
                      const t=list[i];setProgress("Generando "+(i+1)+" de "+list.length+": "+(t.career||t.faculty?.nombre||"Institucional"));
                      try{
                        const payload=reportPayload(data,t);
                        const assets={portada:portadaImg,header:pdfTipo==="Docente"?curvadocenteImg:curvaImg,footer:footerImg};
                        const result=await emitirInforme(versionId,pdfTipo,payload,dedicacionSeleccionada,v=>pdfTipo==="Docente"?generarReportePDFDocente(payload,assets,v):generarReportePDF(payload,assets,v));
                        const name=safeName(payload.carrera)+"_"+result.code+".pdf";
                        files.push({name:batch&&t.scope==="carrera"?safeName(payload.facultad)+"/"+name:name,blob:result.blob});
                      }catch(e){failed.push(t);console.error(e);}
                    }
                    setProgress("Preparando descarga...");
                    if(files.length){if(batch||files.length>1)download(await zipReports(files),"Informes_"+pdfTipo+"_"+safeName(data.periodo)+".zip");else download(files[0].blob,files[0].name);}
                    setFailedTargets(failed);setProgress(files.length+" emitidos; "+failed.length+" fallidos.");
                    if(failed.length)toast.error("Algunos informes no se emitieron. Puede reintentar los fallidos.");else{toast.success("Informes emitidos");setModalPDF(false);}
                  }catch(e){toast.error(e instanceof Error?e.message:"Error preparando descarga");}finally{setIssuingReport(false);}
                }}><Download className="mr-2 h-4 w-4"/>{issuingReport?"Generando...":failedTargets.length?"Reintentar fallidos":"Generar informes"}</Button>
              </div>
            </DialogContent>
          </Dialog>

          <Button
            className="bg-accent hover:bg-accent/90 text-white rounded-lg h-12 text-base font-semibold font-aventura w-full sm:w-auto"
            onClick={() =>
              navigate(`/datasets/${data.datasetName}/versions/${versionId}/share-links`)
            }
          >
            <Share2 className="mr-2 h-5 w-5" /> Gestionar Links
          </Button>

          <Button
            className="bg-[#3c7aa0] hover:bg-[#3c7aa0]/90 text-white rounded-lg h-12 text-base font-semibold font-aventura w-full sm:w-auto"
            onClick={async () => {
              try {
                const res = await fetch(
                  `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-public-dashboard-link`,
                  {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      apikey: import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
                      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY}`,
                    },
                    body: JSON.stringify({ versionId }),
                  }
                );

                const { url } = await res.json();
                await navigator.clipboard.writeText(url);
                alert("Link público copiado:\n" + url);
              } catch (err) {
                alert("Error al generar link público.");
              }
            }}
          >
            <Share2 className="mr-2 h-5 w-5" /> Compartir Dashboard
          </Button>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#1c3247] font-aventura">
          Dashboard de Facultades y Carreras
        </h1>

        <div className="mt-4 text-base sm:text-lg font-avenir">
          <strong className="text-[#fc7e00] ml-3">Período:</strong> {data.periodo}
        </div>

        {/* ✅ NUEVO: Filtro DEDICACION (solo si existe en dataset_rows.data) */}
        {dedicaciones.length > 0 && (
          <div className="mt-4 max-w-sm">
            <label className="block text-sm font-semibold font-avenir text-[#1c3247] mb-1">
              Dedicación
            </label>

            <Select
              value={dedicacionSeleccionada}
              onValueChange={(v) => setDedicacionSeleccionada(v)}
            >
              <SelectTrigger className="font-avenir">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todas</SelectItem>
                {dedicaciones.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center gap-4 mt-6">
          <span className="text-lg sm:text-xl font-bold text-[#1c3247] font-aventura">
            Porcentaje Global:
          </span>
          <div className="bg-[#fc7e00] text-white text-3xl sm:text-4xl font-bold px-8 sm:px-10 py-3 sm:py-4 rounded-xl font-aventura">
            {data.global.toFixed(2)}%
          </div>
        </div>

        <h2 className="text-[#1c3247] text-lg sm:text-xl mt-10 font-aventura">
          Resumen General de Facultades
        </h2>
        <div style={{ height: window.innerWidth < 768 ? "300px" : "400px" }}>
          <canvas ref={canvases.facultades}></canvas>
        </div>

        <h2 className="text-[#1c3247] text-lg sm:text-xl mt-10 mb-3 font-aventura">
          Resumen por Facultad
        </h2>

        <div className="overflow-x-auto mt-4">
          <table className="w-full border-collapse rounded-lg overflow-hidden shadow-md">
            <thead className="bg-[#1c3247] text-white">
              <tr>
                <th className="p-2 sm:p-3 text-left text-sm sm:text-base font-aventura">
                  Facultad
                </th>
                <th className="p-2 sm:p-3 text-center text-sm sm:text-base font-aventura">
                  Total Global
                </th>
                <th className="p-2 sm:p-3 text-left text-sm sm:text-base font-aventura">
                  Carrera Mejor Puntuada
                </th>
                <th className="p-2 sm:p-3 text-left text-sm sm:text-base font-aventura">
                  Carrera Menor Puntuada
                </th>
              </tr>
            </thead>
            <tbody className="font-avenir text-sm sm:text-base">
              {data.facultades.map((fac, idx) => {
                const carrerasOrdenadas = [...fac.carreras].sort(
                  (a, b) => b.total - a.total
                );
                const mejor = carrerasOrdenadas[0];
                const peor = carrerasOrdenadas[carrerasOrdenadas.length - 1];

                return (
                  <tr key={idx} className="border-b hover:bg-gray-50">
                    <td className="p-2 sm:p-3 font-semibold">
                      {toTitle(fac.nombre)}
                    </td>
                    <td className="p-2 sm:p-3 text-center">
                      <span
                        className="px-2 sm:px-3 py-1 rounded-full text-white font-semibold font-aventura text-xs sm:text-base"
                        style={{
                          background:
                            fac.total < 75
                              ? "#c0392b"
                              : fac.total < 80
                              ? "#f39c12"
                              : "#27ae60",
                        }}
                      >
                        {fac.total.toFixed(2)}%
                      </span>
                    </td>
                    <td className="p-2 sm:p-3">
                      {toTitle(mejor.nombre)} ({mejor.total.toFixed(2)}%)
                    </td>
                    <td className="p-2 sm:p-3">
                      {toTitle(peor.nombre)} ({peor.total.toFixed(2)}%)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ height: "50px" }}></div>
        <h2 className="text-[#1c3247] text-lg sm:text-xl mt-10 font-aventura">
          Porcentaje Global por Criterio
        </h2>
        <div style={{ height: window.innerWidth < 768 ? "250px" : "300px" }}>
          <canvas ref={canvases.globalCriterios}></canvas>
        </div>

        <h2 className="text-[#1c3247] text-lg sm:text-xl mt-10 font-aventura">
          Detalle por Facultad
        </h2>

        <select
          value={selectedFacIdx}
          onChange={(e) => {
            setSelectedFacIdx(+e.target.value);
            setSelectedCarIdx(0);
          }}
          className="mt-3 border-2 border-[#3c7aa0] rounded-md p-2 text-base sm:text-lg font-avenir w-full sm:w-auto"
        >
          {data.facultades.map((f, i) => (
            <option key={i} value={i}>
              {toTitle(f.nombre)}
            </option>
          ))}
        </select>

        <h3 className="mt-4 text-lg sm:text-xl font-semibold font-aventura">
          {toTitle(fac.nombre)} ({fac.total.toFixed(2)}%)
        </h3>

        <table className="w-full mt-4 border-collapse">
          <thead className="bg-[#1c3247] text-white">
            <tr>
              <th className="p-2 text-left text-sm sm:text-base font-aventura">
                Carrera
              </th>
              <th className="p-2 text-center text-sm sm:text-base font-aventura">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="font-avenir text-sm sm:text-base">
            {fac.carreras.map((car, i) => {
              const color =
                car.total < 75
                  ? "#c0392b"
                  : car.total < 80
                  ? "#f39c12"
                  : "#27ae60";
              return (
                <tr key={i}>
                  <td className="p-2 border-b">{toTitle(car.nombre)}</td>
                  <td
                    className="p-2 text-center font-bold border-b font-aventura"
                    style={{ color }}
                  >
                    {car.total.toFixed(2)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <select
          value={selectedCarIdx}
          onChange={(e) => setSelectedCarIdx(+e.target.value)}
          className="mt-6 mb-4 border-2 border-[#fc7e00] rounded-md p-2 text-base sm:text-lg font-avenir w-full"
        >
          {fac.carreras.map((c, i) => (
            <option key={i} value={i}>
              {toTitle(c.nombre)}
            </option>
          ))}
        </select>

        <div style={{ height: window.innerWidth < 768 ? "250px" : "300px" }}>
          <canvas ref={canvases.detalle}></canvas>
        </div>

        <h3 className="text-[#1c3247] text-lg sm:text-xl mt-12 font-aventura">
          Radar de la Carrera
        </h3>
        <div style={{ height: window.innerWidth < 768 ? "300px" : "450px" }}>
          <canvas ref={canvases.radar}></canvas>
        </div>
      </div>
    </div>
  );
}
