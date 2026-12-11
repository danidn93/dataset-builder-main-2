import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  BarChart3,
  Plus,
  FileText,
  ExternalLink,
  Share2,
  Calculator,
  Sparkles,
  RefreshCcw,
  Loader2,
  Trash2
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/sonner";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "@/components/ui/dialog";

interface Version {
  id: string;
  version_number: number;
  file_path: string;
  created_at: string;
  total_rows: number | null;
}

interface AnalisisComentario {
  id: string;
  version_id: string;
  nivel: "GLOBAL" | "FACULTAD" | "CARRERA";
  facultad_nombre: string | null;
  carrera_nombre: string | null;
  comentario_positivo: string | null;
  comentario_negativo: string | null;
  recomendaciones: string | null;
  version_anterior_id: string | null;
  cambio_total: number | null;
  modelo_ia: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const DatasetVersions = () => {
  const navigate = useNavigate();
  const { datasetId } = useParams();

  const [versions, setVersions] = useState<Version[]>([]);
  const [datasetName, setDatasetName] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteVersion,setDeleteVersion]=useState<Version|null>(null);
  const [deleting,setDeleting]=useState(false);

  const [analysisMap, setAnalysisMap] = useState<Record<string, number>>({});
  const [loadingAnalysisId, setLoadingAnalysisId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedVersionLabel, setSelectedVersionLabel] = useState("");
  const [analysisRows, setAnalysisRows] = useState<AnalisisComentario[]>([]);
  const [analysisSource, setAnalysisSource] = useState<"existing" | "generated" | "">("");

  useEffect(() => {
    if (!datasetId) return;
    loadVersions();
  }, [datasetId]);

  const loadVersions = async () => {
    try {
      setLoading(true);

      const { data: datasetData, error: datasetError } = await supabase
        .from("datasets")
        .select("nombre")
        .eq("id", datasetId)
        .single();

      if (datasetError) throw datasetError;
      setDatasetName(datasetData.nombre);

      const { data: versionsData, error: versionsError } = await supabase
        .from("dataset_versions")
        .select("*")
        .eq("dataset_id", datasetId)
        .order("version_number", { ascending: false });

      if (versionsError) throw versionsError;

      const versiones = versionsData || [];
      setVersions(versiones);

      if (versiones.length > 0) {
        await loadAnalysisStatus(versiones.map((v) => v.id));
      }
    } catch (error: any) {
      toast.error(error.message || "Error al cargar versiones");
    } finally {
      setLoading(false);
    }
  };

  const loadAnalysisStatus = async (versionIds: string[]) => {
    try {
      if (versionIds.length === 0) {
        setAnalysisMap({});
        return;
      }

      const { data, error } = await supabase
        .from("analisis_comentarios")
        .select("version_id")
        .in("version_id", versionIds);

      if (error) throw error;

      const counts: Record<string, number> = {};
      for (const id of versionIds) counts[id] = 0;

      (data || []).forEach((row: any) => {
        counts[row.version_id] = (counts[row.version_id] || 0) + 1;
      });

      setAnalysisMap(counts);
    } catch (error: any) {
      toast.error(error.message || "No se pudo verificar el estado de análisis");
    }
  };

  const openAnalysis = async (
    version: Version,
    forceRegenerate = false
  ) => {
    try {
      setLoadingAnalysisId(version.id);
      setSelectedVersionLabel(`v${version.version_number}`);
      setModalOpen(true);
      setAnalysisRows([]);
      setAnalysisSource("");

      const { data, error } = await supabase.functions.invoke("generar-analisis-ia", {
        body: {
          versionId: version.id,
          forceRegenerate,
        },
      });

      if (error) throw error;
      if (!data?.ok) throw new Error(data?.message || "No se pudo obtener el análisis");

      setAnalysisRows(data.rows || []);
      setAnalysisSource(data.source || "");

      await loadAnalysisStatus(versions.map((v) => v.id));

      toast.success(
        data.source === "generated"
          ? "Análisis IA generado correctamente"
          : "Análisis IA cargado desde la base de datos"
      );
    } catch (error: any) {
      toast.error(error.message || "Error al procesar análisis IA");
      setModalOpen(false);
    } finally {
      setLoadingAnalysisId(null);
    }
  };

  const globalRow = analysisRows.find((r) => r.nivel === "GLOBAL");
  const facultadesRows = analysisRows.filter((r) => r.nivel === "FACULTAD");
  const carrerasRows = analysisRows.filter((r) => r.nivel === "CARRERA");

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary via-primary to-secondary flex items-center justify-center">
        <div className="text-primary-foreground text-xl">Cargando versiones...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary via-primary to-secondary p-6">
      <div className="max-w-7xl mx-auto">
        <Button
          variant="ghost"
          onClick={() => navigate("/datasets")}
          className="mb-6 text-primary-foreground hover:bg-primary-foreground/10"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Volver a Datasets
        </Button>

        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold text-primary-foreground mb-2">
              Versiones del Dataset
            </h1>
            <p className="text-primary-foreground/80">{datasetName}</p>
          </div>

          <Button
            onClick={() => navigate(`/datasets/${datasetId}/versions/create`)}
            size="lg"
            className="bg-accent hover:bg-accent/90 text-accent-foreground shadow-lg hover:shadow-xl transition-all"
          >
            <Plus className="mr-2 h-5 w-5" />
            Nueva Versión
          </Button>
        </div>

        <div className="space-y-4">
          {versions.map((version) => {
            const recordsCount = version.total_rows ?? 0;
            const hasAnalysis = (analysisMap[version.id] || 0) > 0;
            const isLoadingThis = loadingAnalysisId === version.id;

            return (
              <Card
                key={version.id}
                className="border-0 shadow-elegant hover:shadow-xl transition-all"
              >
                <CardHeader>
                  <div className="flex justify-between items-start gap-6 flex-col xl:flex-row">
                    <div>
                      <CardTitle className="flex items-center gap-3">
                        <span className="text-2xl font-bold text-accent">
                          v{version.version_number}
                        </span>
                        <Badge className="bg-success">Lista</Badge>
                        {hasAnalysis ? (
                          <Badge variant="secondary">Con análisis IA</Badge>
                        ) : (
                          <Badge variant="outline">Sin análisis IA</Badge>
                        )}
                      </CardTitle>

                      <CardDescription className="flex items-center gap-2 mt-2">
                        <FileText className="h-4 w-4" />
                        {version.file_path}
                      </CardDescription>
                    </div>

                    <div className="flex gap-3 flex-wrap">
                      <Button variant="outline" className="text-red-600 border-red-300" onClick={()=>setDeleteVersion(version)}><Trash2 className="mr-2 h-4 w-4"/>Eliminar versión</Button>
                      <Button
                        onClick={() =>
                          navigate(`/datasets/${datasetId}/versions/${version.id}/tables`)
                        }
                        variant="outline"
                        className="border-accent text-accent hover:bg-accent/10"
                      >
                        <Calculator className="mr-2 h-4 w-4" />
                        Tablas Detalladas
                      </Button>

                      <Button
                        onClick={() =>
                          navigate(
                            `/datasets/${datasetId}/versions/${version.id}/dashboard?versionId=${version.id}`
                          )
                        }
                        className="bg-secondary hover:bg-secondary/90"
                      >
                        <ExternalLink className="mr-2 h-4 w-4" />
                        Ver Dashboard
                      </Button>

                      <Button
                        onClick={() =>
                          navigate(
                            `/datasets/${datasetId}/versions/${version.id}/share-links`
                          )
                        }
                        variant="outline"
                        className="border-accent text-accent hover:bg-accent/10 hover:text-accent-foreground"
                      >
                        <Share2 className="mr-2 h-4 w-4" />
                        Links
                      </Button>

                      <Button
                        onClick={() => {
                          const infographicUrl = new URL(
                            `/datasets/${datasetId}/versions/${version.id}/infographic`,
                            window.location.origin,
                          );

                          window.open(
                            infographicUrl.toString(),
                            "_blank",
                            "noopener,noreferrer",
                          );
                        }}
                        variant="outline"
                        className="border-indigo-500 text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <BarChart3 className="mr-2 h-4 w-4" />
                        Ver gráfica
                      </Button>

                      <Button
                        onClick={() => openAnalysis(version, false)}
                        disabled={isLoadingThis}
                        className="bg-purple-600 hover:bg-purple-700 text-white"
                      >
                        {isLoadingThis ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="mr-2 h-4 w-4" />
                        )}
                        {hasAnalysis ? "Ver análisis IA" : "Generar análisis IA"}
                      </Button>

                      {hasAnalysis && (
                        <Button
                          onClick={() => openAnalysis(version, true)}
                          disabled={isLoadingThis}
                          variant="outline"
                          className="border-purple-500 text-purple-700 hover:bg-purple-50 hover:text-purple-800"
                        >
                          {isLoadingThis ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCcw className="mr-2 h-4 w-4" />
                          )}
                          Regenerar
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground">Registros:</span>
                      <p className="font-semibold text-lg">
                        {recordsCount.toLocaleString()}
                      </p>
                    </div>

                    <div>
                      <span className="text-muted-foreground">
                        Fecha de creación:
                      </span>
                      <p className="font-semibold">
                        {new Date(version.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    <div>
                      <span className="text-muted-foreground">Estado:</span>
                      <p className="font-semibold capitalize">Lista</p>
                    </div>

                    <div>
                      <span className="text-muted-foreground">Análisis IA:</span>
                      <p className="font-semibold">
                        {hasAnalysis ? "Disponible" : "Pendiente"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {versions.length === 0 && (
          <Card className="border-0 shadow-elegant mt-10">
            <CardContent className="flex flex-col items-center justify-center py-16">
              <FileText className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold mb-2">No hay versiones</h3>
              <p className="text-muted-foreground mb-6">
                Comienza creando tu primera versión
              </p>
              <Button
                onClick={() => navigate(`/datasets/${datasetId}/versions/create`)}
                className="bg-accent hover:bg-accent/90"
              >
                <Plus className="mr-2 h-4 w-4" />
                Nueva Versión
              </Button>
            </CardContent>
          </Card>
        )}

        <Dialog open={!!deleteVersion} onOpenChange={open=>{if(!open&&!deleting)setDeleteVersion(null);}}>
          <DialogContent><DialogHeader><DialogTitle>Eliminar versión v{deleteVersion?.version_number}</DialogTitle><DialogDescription>Se eliminarán los datos de esta versión y se renumerarán las restantes. Los PDF emitidos conservarán su validación. Esta acción no se puede deshacer.</DialogDescription></DialogHeader>
          <div className="flex justify-end gap-2"><Button variant="outline" disabled={deleting} onClick={()=>setDeleteVersion(null)}>Cancelar</Button><Button variant="destructive" disabled={deleting} onClick={async()=>{if(!deleteVersion)return;setDeleting(true);try{const {error}=await (supabase as any).rpc("delete_dataset_version",{p_version_id:deleteVersion.id});if(error)throw error;setDeleteVersion(null);toast.success("Versión eliminada y numeración actualizada");await loadVersions();}catch(e:any){toast.error(e.message||"No se pudo eliminar");}finally{setDeleting(false);}}}>{deleting?"Eliminando...":"Eliminar definitivamente"}</Button></div></DialogContent>
        </Dialog>
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Análisis IA {selectedVersionLabel}</DialogTitle>
              <DialogDescription>
                {analysisSource === "existing"
                  ? "Mostrando análisis guardado en base de datos."
                  : analysisSource === "generated"
                  ? "Mostrando análisis recién generado."
                  : "Detalle del análisis institucional."}
              </DialogDescription>
            </DialogHeader>

            {analysisRows.length === 0 ? (
              <div className="py-10 text-center text-muted-foreground">
                No hay datos de análisis para mostrar.
              </div>
            ) : (
              <div className="space-y-8">
                {globalRow && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Resumen Global</CardTitle>
                      <CardDescription>
                        Variación total:{" "}
                        {globalRow.cambio_total !== null && globalRow.cambio_total !== undefined
                          ? `${globalRow.cambio_total > 0 ? "+" : ""}${globalRow.cambio_total}%`
                          : "Sin comparación"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <h4 className="font-semibold text-green-700 mb-1">Fortalezas</h4>
                        <p className="text-sm leading-6 whitespace-pre-line">
                          {globalRow.comentario_positivo || "Sin contenido"}
                        </p>
                      </div>
                      <div>
                        <h4 className="font-semibold text-red-700 mb-1">Debilidades</h4>
                        <p className="text-sm leading-6 whitespace-pre-line">
                          {globalRow.comentario_negativo || "Sin contenido"}
                        </p>
                      </div>
                      <div>
                        <h4 className="font-semibold text-blue-700 mb-1">Recomendaciones</h4>
                        <p className="text-sm leading-6 whitespace-pre-line">
                          {globalRow.recomendaciones || "Sin contenido"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {facultadesRows.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-xl font-bold">Análisis por Facultad</h3>
                    {facultadesRows.map((row) => (
                      <Card key={row.id}>
                        <CardHeader>
                          <CardTitle>{row.facultad_nombre}</CardTitle>
                          <CardDescription>
                            Variación total:{" "}
                            {row.cambio_total !== null && row.cambio_total !== undefined
                              ? `${row.cambio_total > 0 ? "+" : ""}${row.cambio_total}%`
                              : "Sin comparación"}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div>
                            <h4 className="font-semibold text-green-700 mb-1">Fortalezas</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.comentario_positivo || "Sin contenido"}
                            </p>
                          </div>
                          <div>
                            <h4 className="font-semibold text-red-700 mb-1">Debilidades</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.comentario_negativo || "Sin contenido"}
                            </p>
                          </div>
                          <div>
                            <h4 className="font-semibold text-blue-700 mb-1">Recomendaciones</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.recomendaciones || "Sin contenido"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}

                {carrerasRows.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-xl font-bold">Análisis por Carrera</h3>
                    {carrerasRows.map((row) => (
                      <Card key={row.id}>
                        <CardHeader>
                          <CardTitle>
                            {row.carrera_nombre}
                          </CardTitle>
                          <CardDescription>
                            {row.facultad_nombre} · Variación total:{" "}
                            {row.cambio_total !== null && row.cambio_total !== undefined
                              ? `${row.cambio_total > 0 ? "+" : ""}${row.cambio_total}%`
                              : "Sin comparación"}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div>
                            <h4 className="font-semibold text-green-700 mb-1">Fortalezas</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.comentario_positivo || "Sin contenido"}
                            </p>
                          </div>
                          <div>
                            <h4 className="font-semibold text-red-700 mb-1">Debilidades</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.comentario_negativo || "Sin contenido"}
                            </p>
                          </div>
                          <div>
                            <h4 className="font-semibold text-blue-700 mb-1">Recomendaciones</h4>
                            <p className="text-sm leading-6 whitespace-pre-line">
                              {row.recomendaciones || "Sin contenido"}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default DatasetVersions;