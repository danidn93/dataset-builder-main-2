import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function safeNumber(value: any): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function round2(value: any): number | null {
  const n = safeNumber(value);
  if (n === null) return null;
  return Math.round(n * 100) / 100;
}

async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delayMs = 500
): Promise<T> {
  let lastError: any;

  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (i < attempts - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, delayMs * (i + 1))
        );
      }
    }
  }

  throw lastError;
}

type Carrera = {
  nombre: string;
  total: number;
  criterios: number[];
};

type Facultad = {
  nombre: string;
  total: number;
  criterios?: number[];
  carreras: Carrera[];
};

type AnalisisVersionResponse = {
  fromCache?: boolean;
  global: number;
  criterios: string[];
  facultades: Facultad[];
  votos_por_numero?: any;
  dedicacion_aplicada?: string | null;
  total_rows_usadas?: number;
};

type AnalisisIAUnit = {
  comentario_positivo: string;
  comentario_negativo: string;
  recomendaciones: string;
};

type FacultyBatchIA = {
  facultad: AnalisisIAUnit;
  carreras: Array<{
    carrera_nombre: string;
    comentario_positivo: string;
    comentario_negativo: string;
    recomendaciones: string;
  }>;
};

type AnalisisComentarioRow = {
  id?: string;
  version_id: string;
  nivel: "GLOBAL" | "FACULTAD" | "CARRERA";
  facultad_nombre: string | null;
  carrera_nombre: string | null;
  version_anterior_id: string | null;
  cambio_total: number | null;
  comentario_positivo: string | null;
  comentario_negativo: string | null;
  recomendaciones: string | null;
  modelo_ia: string | null;
  raw_respuesta?: unknown | null;
  updated_at: string;
};

function mapFacultadesByName(facultades: Facultad[] = []) {
  const map = new Map<string, Facultad>();
  for (const f of facultades) {
    map.set((f.nombre || "").trim(), f);
  }
  return map;
}

function mapCarrerasByName(carreras: Carrera[] = []) {
  const map = new Map<string, Carrera>();
  for (const c of carreras) {
    map.set((c.nombre || "").trim(), c);
  }
  return map;
}

function buildComparisonPayload(
  actual: AnalisisVersionResponse,
  anterior: AnalisisVersionResponse | null,
  versionActual: any,
  versionAnterior: any | null
) {
  const facAnteriorMap = mapFacultadesByName(anterior?.facultades || []);

  const facultadesComparadas = (actual.facultades || []).map((facActual) => {
    const facAnterior = facAnteriorMap.get((facActual.nombre || "").trim());
    const carrerasAnteriorMap = mapCarrerasByName(facAnterior?.carreras || []);

    const carreras = (facActual.carreras || []).map((carActual) => {
      const carAnterior = carrerasAnteriorMap.get((carActual.nombre || "").trim());

      return {
        nombre: carActual.nombre,
        total_actual: round2(carActual.total),
        total_anterior: round2(carAnterior?.total ?? null),
        variacion_total:
          carAnterior?.total != null
            ? round2(Number(carActual.total) - Number(carAnterior.total))
            : null,
        criterios_actuales: (actual.criterios || []).map((crit, idx) => ({
          criterio: crit,
          actual: round2(carActual.criterios?.[idx] ?? null),
          anterior: round2(carAnterior?.criterios?.[idx] ?? null),
          variacion:
            carAnterior?.criterios?.[idx] != null
              ? round2(
                  Number(carActual.criterios?.[idx] ?? 0) -
                    Number(carAnterior.criterios?.[idx] ?? 0)
                )
              : null,
        })),
      };
    });

    return {
      nombre: facActual.nombre,
      total_actual: round2(facActual.total),
      total_anterior: round2(facAnterior?.total ?? null),
      variacion_total:
        facAnterior?.total != null
          ? round2(Number(facActual.total) - Number(facAnterior.total))
          : null,
      criterios_actuales: (actual.criterios || []).map((crit, idx) => ({
        criterio: crit,
        actual: round2(facActual.criterios?.[idx] ?? null),
        anterior: round2(facAnterior?.criterios?.[idx] ?? null),
        variacion:
          facAnterior?.criterios?.[idx] != null
            ? round2(
                Number(facActual.criterios?.[idx] ?? 0) -
                  Number(facAnterior.criterios?.[idx] ?? 0)
              )
            : null,
      })),
      carreras,
    };
  });

  return {
    dataset: {
      version_actual_id: versionActual.id,
      version_actual_numero: versionActual.version_number,
      periodo_actual: versionActual.periodo,
      version_anterior_id: versionAnterior?.id ?? null,
      version_anterior_numero: versionAnterior?.version_number ?? null,
      periodo_anterior: versionAnterior?.periodo ?? null,
    },
    resumen_global: {
      total_actual: round2(actual.global ?? null),
      total_anterior: round2(anterior?.global ?? null),
      variacion_total:
        anterior?.global != null && actual.global != null
          ? round2(Number(actual.global) - Number(anterior.global))
          : null,
      criterios: (actual.criterios || []).map((crit, idx) => {
        const actuales = (actual.facultades || [])
          .map((f) => safeNumber(f.criterios?.[idx]))
          .filter((x): x is number => x !== null);

        const anteriores = (anterior?.facultades || [])
          .map((f) => safeNumber(f.criterios?.[idx]))
          .filter((x): x is number => x !== null);

        const promActual =
          actuales.length > 0
            ? actuales.reduce((a, b) => a + b, 0) / actuales.length
            : null;

        const promAnterior =
          anteriores.length > 0
            ? anteriores.reduce((a, b) => a + b, 0) / anteriores.length
            : null;

        return {
          criterio: crit,
          actual: round2(promActual),
          anterior: round2(promAnterior),
          variacion:
            promActual != null && promAnterior != null
              ? round2(promActual - promAnterior)
              : null,
        };
      }),
    },
    facultades: facultadesComparadas,
  };
}

async function callAnalisisVersion(
  supabaseUrl: string,
  serviceRoleKey: string,
  versionId: string,
  dedicacion: string | null = null
): Promise<AnalisisVersionResponse> {
  const resp = await fetch(`${supabaseUrl}/functions/v1/analisis-version`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      versionId,
      dedicacion,
    }),
  });

  const raw = await resp.json();

  if (!resp.ok) {
    throw new Error(raw?.message || "Error al llamar analisis-version");
  }

  if (
    typeof raw?.global !== "number" ||
    !Array.isArray(raw?.criterios) ||
    !Array.isArray(raw?.facultades)
  ) {
    throw new Error("analisis-version devolvió una estructura inválida");
  }

  return raw as AnalisisVersionResponse;
}

async function callOpenAIUnit(
  apiKey: string,
  payload: unknown
): Promise<{ model: string; parsed: AnalisisIAUnit }> {
  const developerPrompt = `
Eres un analista institucional experto en evaluación académica universitaria.

Reglas:
1. Responde SOLO en JSON válido, sin texto adicional.
2. No inventes datos.
3. Sé técnico, claro y breve.
4. Analiza fortalezas, debilidades y recomendaciones.
5. Si no existe versión anterior, indícalo naturalmente sin inventar comparación.
6. Límites:
   - comentario_positivo: máximo 700 caracteres
   - comentario_negativo: máximo 700 caracteres
   - recomendaciones: máximo 900 caracteres
`;

  const userPrompt = `
Devuelve EXACTAMENTE este JSON:

{
  "comentario_positivo": "string",
  "comentario_negativo": "string",
  "recomendaciones": "string"
}

Datos:
${JSON.stringify(payload)}
`;

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: developerPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const raw = await resp.json();

  if (!resp.ok) {
    throw new Error(raw?.error?.message || "Error OpenAI");
  }

  const content = raw?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI no devolvió contenido");
  }

  const clean = content.replace(/```json/gi, "").replace(/```/g, "").trim();

  let parsed: AnalisisIAUnit;
  try {
    parsed = JSON.parse(clean);
  } catch {
    console.error("Respuesta IA no parseable:", content);
    throw new Error("La respuesta no es JSON válido");
  }

  if (
    typeof parsed?.comentario_positivo !== "string" ||
    typeof parsed?.comentario_negativo !== "string" ||
    typeof parsed?.recomendaciones !== "string"
  ) {
    throw new Error("La IA no devolvió la estructura esperada");
  }

  return {
    model: raw?.model || "gpt-4o-mini",
    parsed,
  };
}

async function callOpenAIFacultyBatch(
  apiKey: string,
  payload: unknown
): Promise<{ model: string; parsed: FacultyBatchIA }> {
  const developerPrompt = `
Eres un analista institucional experto en evaluación académica universitaria.

Reglas:
1. Responde SOLO en JSON válido, sin texto adicional.
2. No inventes datos.
3. Debes analizar una facultad y TODAS sus carreras.
4. Debes devolver una entrada para cada carrera enviada.
5. Sé técnico, claro y breve.
6. Si no existe versión anterior, indícalo naturalmente.
7. Límites:
   - comentario_positivo: máximo 700 caracteres
   - comentario_negativo: máximo 700 caracteres
   - recomendaciones: máximo 900 caracteres
`;

  const userPrompt = `
Devuelve EXACTAMENTE este JSON:

{
  "facultad": {
    "comentario_positivo": "string",
    "comentario_negativo": "string",
    "recomendaciones": "string"
  },
  "carreras": [
    {
      "carrera_nombre": "string",
      "comentario_positivo": "string",
      "comentario_negativo": "string",
      "recomendaciones": "string"
    }
  ]
}

IMPORTANTE:
- Debes devolver TODAS las carreras recibidas.
- No omitas ninguna.

Datos:
${JSON.stringify(payload)}
`;

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: developerPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const raw = await resp.json();

  if (!resp.ok) {
    throw new Error(raw?.error?.message || "Error OpenAI");
  }

  const content = raw?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI no devolvió contenido");
  }

  const clean = content.replace(/```json/gi, "").replace(/```/g, "").trim();

  let parsed: FacultyBatchIA;
  try {
    parsed = JSON.parse(clean);
  } catch {
    console.error("Respuesta IA no parseable:", content);
    throw new Error("La respuesta no es JSON válido");
  }

  if (
    !parsed?.facultad ||
    typeof parsed.facultad.comentario_positivo !== "string" ||
    typeof parsed.facultad.comentario_negativo !== "string" ||
    typeof parsed.facultad.recomendaciones !== "string" ||
    !Array.isArray(parsed.carreras)
  ) {
    throw new Error("La IA no devolvió la estructura esperada");
  }

  return {
    model: raw?.model || "gpt-4o-mini",
    parsed,
  };
}

async function getSavedAnalysis(supabase: any, versionId: string) {
  const { data, error } = await supabase
    .from("analisis_comentarios")
    .select(`
      id,
      version_id,
      nivel,
      facultad_nombre,
      carrera_nombre,
      comentario_positivo,
      comentario_negativo,
      recomendaciones,
      version_anterior_id,
      cambio_total,
      modelo_ia,
      created_at,
      updated_at
    `)
    .eq("version_id", versionId)
    .order("nivel", { ascending: true })
    .order("facultad_nombre", { ascending: true })
    .order("carrera_nombre", { ascending: true });

  if (error) throw error;
  return data || [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { versionId, forceRegenerate = false, dedicacion = null } = await req.json();

    if (!versionId) {
      return jsonResponse({ ok: false, message: "Falta versionId" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openaiApiKey = Deno.env.get("OPENAI_API_KEY");

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return jsonResponse(
        { ok: false, message: "Faltan variables de entorno de Supabase" },
        500
      );
    }

    if (!openaiApiKey) {
      return jsonResponse(
        { ok: false, message: "Falta OPENAI_API_KEY" },
        500
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });

    const existingRows = await withRetry(
      () => getSavedAnalysis(supabase, versionId),
      3,
      600
    );

    if (existingRows.length > 0 && !forceRegenerate && !dedicacion) {
      return jsonResponse({
        ok: true,
        source: "existing",
        message: "El análisis ya existía y se devolvió desde la base de datos.",
        rows: existingRows,
      });
    }

    const { data: versionActual, error: versionActualError } = await withRetry(
      () =>
        supabase
          .from("dataset_versions")
          .select("id, dataset_id, version_number, periodo")
          .eq("id", versionId)
          .single(),
      3,
      600
    );

    if (versionActualError || !versionActual) {
      throw new Error("No se encontró la versión actual");
    }

    const { data: versionAnterior, error: versionAnteriorError } = await withRetry(
      () =>
        supabase
          .from("dataset_versions")
          .select("id, dataset_id, version_number, periodo")
          .eq("dataset_id", versionActual.dataset_id)
          .lt("version_number", versionActual.version_number)
          .order("version_number", { ascending: false })
          .limit(1)
          .maybeSingle(),
      3,
      600
    );

    if (versionAnteriorError) {
      throw versionAnteriorError;
    }

    const analysisActual = await withRetry(
      () =>
        callAnalisisVersion(
          supabaseUrl,
          supabaseServiceRoleKey,
          versionActual.id,
          dedicacion
        ),
      3,
      700
    );

    let analysisAnterior: AnalisisVersionResponse | null = null;
    if (versionAnterior?.id) {
      analysisAnterior = await withRetry(
        () =>
          callAnalisisVersion(
            supabaseUrl,
            supabaseServiceRoleKey,
            versionAnterior.id,
            dedicacion
          ),
        3,
        700
      );
    }

    const comparisonPayload = buildComparisonPayload(
      analysisActual,
      analysisAnterior,
      versionActual,
      versionAnterior || null
    );

    const now = new Date().toISOString();
    const allRows: AnalisisComentarioRow[] = [];

    const iaGlobal = await callOpenAIUnit(openaiApiKey, {
      dataset: comparisonPayload.dataset,
      resumen_global: comparisonPayload.resumen_global,
    });

    allRows.push({
      version_id: versionActual.id,
      nivel: "GLOBAL",
      facultad_nombre: null,
      carrera_nombre: null,
      version_anterior_id: versionAnterior?.id ?? null,
      cambio_total: comparisonPayload.resumen_global.variacion_total,
      comentario_positivo: iaGlobal.parsed.comentario_positivo,
      comentario_negativo: iaGlobal.parsed.comentario_negativo,
      recomendaciones: iaGlobal.parsed.recomendaciones,
      modelo_ia: iaGlobal.model,
      raw_respuesta: {
        model: iaGlobal.model,
        generated_at: now,
        source: "analisis-version",
        dedicacion,
        tipo: "GLOBAL",
      },
      updated_at: now,
    });

    for (const fac of comparisonPayload.facultades) {
      const iaFacBatch = await callOpenAIFacultyBatch(openaiApiKey, {
        dataset: comparisonPayload.dataset,
        facultad: fac,
      });

      allRows.push({
        version_id: versionActual.id,
        nivel: "FACULTAD",
        facultad_nombre: fac.nombre,
        carrera_nombre: null,
        version_anterior_id: versionAnterior?.id ?? null,
        cambio_total: fac.variacion_total ?? null,
        comentario_positivo: iaFacBatch.parsed.facultad.comentario_positivo,
        comentario_negativo: iaFacBatch.parsed.facultad.comentario_negativo,
        recomendaciones: iaFacBatch.parsed.facultad.recomendaciones,
        modelo_ia: iaFacBatch.model,
        raw_respuesta: null,
        updated_at: now,
      });

      const carrerasEsperadas = new Set(fac.carreras.map((c) => c.nombre.trim()));
      const carrerasDevueltas = new Map(
        iaFacBatch.parsed.carreras.map((c) => [c.carrera_nombre.trim(), c])
      );

      for (const car of fac.carreras) {
        const carreraIA = carrerasDevueltas.get(car.nombre.trim());

        if (!carreraIA) {
          const fallback = await callOpenAIUnit(openaiApiKey, {
            dataset: comparisonPayload.dataset,
            facultad_nombre: fac.nombre,
            carrera: car,
          });

          allRows.push({
            version_id: versionActual.id,
            nivel: "CARRERA",
            facultad_nombre: fac.nombre,
            carrera_nombre: car.nombre,
            version_anterior_id: versionAnterior?.id ?? null,
            cambio_total: car.variacion_total ?? null,
            comentario_positivo: fallback.parsed.comentario_positivo,
            comentario_negativo: fallback.parsed.comentario_negativo,
            recomendaciones: fallback.parsed.recomendaciones,
            modelo_ia: fallback.model,
            raw_respuesta: { fallback: true },
            updated_at: now,
          });
          continue;
        }

        allRows.push({
          version_id: versionActual.id,
          nivel: "CARRERA",
          facultad_nombre: fac.nombre,
          carrera_nombre: car.nombre,
          version_anterior_id: versionAnterior?.id ?? null,
          cambio_total: car.variacion_total ?? null,
          comentario_positivo: carreraIA.comentario_positivo,
          comentario_negativo: carreraIA.comentario_negativo,
          recomendaciones: carreraIA.recomendaciones,
          modelo_ia: iaFacBatch.model,
          raw_respuesta: null,
          updated_at: now,
        });
      }
    }

    if (!dedicacion) {
      const { error: deleteError } = await withRetry(
        () =>
          supabase
            .from("analisis_comentarios")
            .delete()
            .eq("version_id", versionActual.id),
        3,
        600
      );

      if (deleteError) {
        throw deleteError;
      }

      const { error: insertError } = await withRetry(
        () => supabase.from("analisis_comentarios").insert(allRows),
        3,
        600
      );

      if (insertError) {
        throw insertError;
      }
    }

    const rowsToReturn = !dedicacion
      ? await withRetry(() => getSavedAnalysis(supabase, versionActual.id), 3, 600)
      : allRows;

    return jsonResponse({
      ok: true,
      source: "generated",
      message: "Análisis IA generado correctamente",
      resumen: {
        version_actual: versionActual.version_number,
        version_anterior: versionAnterior?.version_number ?? null,
        global_guardado: 1,
        facultades_guardadas: comparisonPayload.facultades.length,
        carreras_guardadas: comparisonPayload.facultades.reduce(
          (acc, fac) => acc + fac.carreras.length,
          0
        ),
        dedicacion_aplicada: dedicacion,
        fuente_analisis: "analisis-version",
      },
      rows: rowsToReturn,
    });
  } catch (error: any) {
    console.error("Error generar-analisis-ia:", error);

    return jsonResponse(
      {
        ok: false,
        message: error?.message || "Error interno al generar análisis IA",
      },
      500
    );
  }
});