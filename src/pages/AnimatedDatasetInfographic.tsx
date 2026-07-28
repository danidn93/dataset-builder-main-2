import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useParams } from "react-router-dom";

import Chart from "chart.js/auto";

import {
  Award,
  BarChart3,
  CheckCircle2,
  GraduationCap,
  Loader2,
  ShieldCheck,
  Target,
  TrendingDown,
  Users,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";

const FACULTY_COLORS = [
  "#1976c9",
  "#13a9ab",
  "#f48720",
  "#8155ad",
  "#35a64b",
  "#df4a3f",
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

interface DashboardData {
  global: number;
  criterios: string[];
  facultades: Facultad[];
  datasetName: string;
  periodo: string;
}

interface CriterionSummary {
  nombre: string;
  promedio: number;
  index: number;
}

interface RankingRibbonProps {
  position: number;
}

function normalizeNumber(value: unknown): number {
  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : 0;
}

function formatNumber(value: number): string {
  return value.toLocaleString("es-EC", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Convierte el nombre original de la facultad
 * a la denominación solicitada para la infografía.
 */
function displayFacultyName(
  facultyName: string,
): string {
  const normalizedName = String(
    facultyName || "",
  )
    .trim()
    .toLocaleUpperCase("es")
    .replace(/\s+/g, " ");

  const facultyNameMap: Record<string, string> = {
    FCI: "FACI",
    FACI: "FACI",

    FSSS: "FACS",
    FACS: "FACS",

    FCSECD: "FACSECYD",
    FACSECYD: "FACSECYD",

    "FACULTAD DE EDUC": "FACE",
    "FACULTAD DE EDUC.": "FACE",
    "FACULTAD DE EDUCACIÓN": "FACE",
    "FACULTAD DE EDUCACION": "FACE",
    FACE: "FACE",
  };

  if (facultyNameMap[normalizedName]) {
    return facultyNameMap[normalizedName];
  }

  if (
    normalizedName.includes(
      "CIENCIAS E INGENIERÍA",
    ) ||
    normalizedName.includes(
      "CIENCIAS E INGENIERIA",
    )
  ) {
    return "FACI";
  }

  if (
    normalizedName.includes(
      "CIENCIAS DE LA SALUD",
    ) ||
    normalizedName.includes("SALUD")
  ) {
    return "FACS";
  }

  if (
    normalizedName.includes(
      "CIENCIAS SOCIALES",
    ) ||
    normalizedName.includes(
      "EDUCACIÓN COMERCIAL",
    ) ||
    normalizedName.includes(
      "EDUCACION COMERCIAL",
    )
  ) {
    return "FACSECYD";
  }

  if (
    normalizedName.includes("EDUCACIÓN") ||
    normalizedName.includes("EDUCACION")
  ) {
    return "FACE";
  }

  return normalizedName;
}

function wrapText(
  value: string,
  maxLength = 28,
): string[] {
  const words = String(value || "")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return [""];
  }

  const lines: string[] = [];
  let currentLine = words[0];

  for (
    let index = 1;
    index < words.length;
    index += 1
  ) {
    const candidate =
      `${currentLine} ${words[index]}`;

    if (candidate.length <= maxLength) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = words[index];
    }
  }

  lines.push(currentLine);

  return lines;
}

function useAnimatedNumber(
  finalValue: number,
  duration = 1600,
): number {
  const [displayValue, setDisplayValue] =
    useState(0);

  useEffect(() => {
    let animationFrame = 0;
    let startTimestamp: number | null = null;

    const targetValue = Number.isFinite(
      finalValue,
    )
      ? finalValue
      : 0;

    const animate = (timestamp: number) => {
      if (startTimestamp === null) {
        startTimestamp = timestamp;
      }

      const elapsed =
        timestamp - startTimestamp;

      const progress = Math.min(
        elapsed / duration,
        1,
      );

      const easedProgress =
        1 - Math.pow(1 - progress, 3);

      setDisplayValue(
        targetValue * easedProgress,
      );

      if (progress < 1) {
        animationFrame =
          requestAnimationFrame(animate);
      }
    };

    animationFrame =
      requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [finalValue, duration]);

  return displayValue;
}

function RankingRibbon({
  position,
}: RankingRibbonProps) {
  const variants: Record<
    number,
    {
      body: string;
      left: string;
      right: string;
    }
  > = {
    1: {
      body:
        "from-[#ffd743] via-[#f9bc12] to-[#df9300]",
      left: "border-t-[#bd7900]",
      right: "border-t-[#986100]",
    },

    2: {
      body:
        "from-[#edf0f2] via-[#aeb7bd] to-[#768087]",
      left: "border-t-[#626b71]",
      right: "border-t-[#4f575c]",
    },

    3: {
      body:
        "from-[#f2a150] via-[#d76a13] to-[#a94200]",
      left: "border-t-[#923b00]",
      right: "border-t-[#743000]",
    },

    4: {
      body:
        "from-[#1876bb] via-[#075292] to-[#063967]",
      left: "border-t-[#042b50]",
      right: "border-t-[#03213d]",
    },
  };

  const variant =
    variants[position] || variants[4];

  return (
    <div
      className="relative h-[74px] w-[58px] shrink-0 drop-shadow-lg"
      aria-label={`Puesto ${position}`}
    >
      <div
        className={[
          "absolute left-0 top-0 z-10",
          "flex h-[53px] w-[58px]",
          "items-center justify-center",
          "rounded-t-md",
          "bg-gradient-to-b",
          variant.body,
        ].join(" ")}
      >
        <div className="absolute inset-[4px] rounded-t-sm border border-white/45" />

        <span className="relative text-[25px] font-black text-white drop-shadow-md">
          {position}
        </span>
      </div>

      <div
        className={[
          "absolute bottom-0 left-0",
          "h-0 w-0",
          "border-l-[29px]",
          "border-r-0",
          "border-t-[25px]",
          "border-l-transparent",
          variant.left,
        ].join(" ")}
      />

      <div
        className={[
          "absolute bottom-0 right-0",
          "h-0 w-0",
          "border-l-0",
          "border-r-[29px]",
          "border-t-[25px]",
          "border-r-transparent",
          variant.right,
        ].join(" ")}
      />

      <div className="absolute bottom-[15px] left-[22px] z-20 h-0 w-0 border-l-[7px] border-r-[7px] border-t-[9px] border-l-transparent border-r-transparent border-t-white/25" />
    </div>
  );
}

export default function AnimatedDatasetInfographic() {
  const { versionId } = useParams();

  const facultyCanvas =
    useRef<HTMLCanvasElement | null>(null);

  const radarCanvas =
    useRef<HTMLCanvasElement | null>(null);

  const facultyChart =
    useRef<Chart | null>(null);

  const radarChart =
    useRef<Chart | null>(null);

  const [data, setData] =
    useState<DashboardData | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  useEffect(() => {
    const previousTitle =
      document.title;

    const previousMargin =
      document.body.style.margin;

    const previousBackground =
      document.body.style.background;

    const previousOverflow =
      document.body.style.overflowX;

    document.title =
      "Resultados de satisfacción";

    document.body.style.margin = "0";
    document.body.style.background =
      "#e9eef2";

    document.body.style.overflowX =
      "auto";

    return () => {
      document.title = previousTitle;

      document.body.style.margin =
        previousMargin;

      document.body.style.background =
        previousBackground;

      document.body.style.overflowX =
        previousOverflow;
    };
  }, []);

  useEffect(() => {
    const loadData = async () => {
      if (!versionId) {
        setErrorMessage(
          "No se encontró el identificador de la versión.",
        );

        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setErrorMessage("");

        const {
          data: versionData,
          error: versionError,
        } = await supabase
          .from("dataset_versions")
          .select(
            "periodo, dataset_id",
          )
          .eq("id", versionId)
          .single();

        if (versionError) {
          throw versionError;
        }

        const {
          data: datasetData,
          error: datasetError,
        } = await supabase
          .from("datasets")
          .select("nombre")
          .eq(
            "id",
            versionData.dataset_id,
          )
          .single();

        if (datasetError) {
          throw datasetError;
        }

        const {
          data: analysisData,
          error: analysisError,
        } =
          await supabase.functions.invoke(
            "analisis-version",
            {
              body: {
                versionId,
                dedicacion: null,
              },
            },
          );

        if (analysisError) {
          throw analysisError;
        }

        if (!analysisData) {
          throw new Error(
            "La función analisis-version no devolvió resultados.",
          );
        }

        const normalizedFaculties: Facultad[] =
          Array.isArray(
            analysisData.facultades,
          )
            ? analysisData.facultades.map(
                (faculty: any) => ({
                  nombre:
                    displayFacultyName(
                      faculty.nombre,
                    ),

                  total:
                    normalizeNumber(
                      faculty.total,
                    ),

                  carreras: Array.isArray(
                    faculty.carreras,
                  )
                    ? faculty.carreras.map(
                        (career: any) => ({
                          nombre:
                            career.nombre ||
                            "Sin carrera",

                          total:
                            normalizeNumber(
                              career.total,
                            ),

                          criterios:
                            Array.isArray(
                              career.criterios,
                            )
                              ? career.criterios.map(
                                  normalizeNumber,
                                )
                              : [],
                        }),
                      )
                    : [],
                }),
              )
            : [];

        setData({
          global: normalizeNumber(
            analysisData.global,
          ),

          criterios: Array.isArray(
            analysisData.criterios,
          )
            ? analysisData.criterios.map(
                String,
              )
            : [],

          facultades:
            normalizedFaculties,

          datasetName:
            datasetData?.nombre ||
            "Dataset institucional",

          periodo:
            versionData?.periodo || "",
        });
      } catch (error: any) {
        console.error(
          "Error al cargar la infografía:",
          error,
        );

        setData(null);

        setErrorMessage(
          error?.message ||
            "No se pudo cargar la infografía.",
        );
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, [versionId]);

  const criterionSummaries =
    useMemo<CriterionSummary[]>(
      () => {
        if (!data) {
          return [];
        }

        return data.criterios.map(
          (
            criterion,
            criterionIndex,
          ) => {
            let total = 0;
            let count = 0;

            data.facultades.forEach(
              (faculty) => {
                faculty.carreras.forEach(
                  (career) => {
                    const value = Number(
                      career.criterios[
                        criterionIndex
                      ],
                    );

                    if (
                      Number.isFinite(value)
                    ) {
                      total += value;
                      count += 1;
                    }
                  },
                );
              },
            );

            return {
              nombre: criterion,
              promedio:
                count > 0
                  ? total / count
                  : 0,
              index: criterionIndex,
            };
          },
        );
      },
      [data],
    );

  const rankedFaculties =
    useMemo(() => {
      if (!data) {
        return [];
      }

      return [...data.facultades].sort(
        (first, second) =>
          second.total - first.total,
      );
    }, [data]);

  const bestCriterion =
    useMemo(() => {
      return [
        ...criterionSummaries,
      ].sort(
        (first, second) =>
          second.promedio -
          first.promedio,
      )[0];
    }, [criterionSummaries]);

  const improvementCriterion =
    useMemo(() => {
      return [
        ...criterionSummaries,
      ].sort(
        (first, second) =>
          first.promedio -
          second.promedio,
      )[0];
    }, [criterionSummaries]);

  const strengths = useMemo(() => {
    return [...criterionSummaries]
      .sort(
        (first, second) =>
          second.promedio -
          first.promedio,
      )
      .slice(0, 2);
  }, [criterionSummaries]);

  const opportunities =
    useMemo(() => {
      return [...criterionSummaries]
        .sort(
          (first, second) =>
            first.promedio -
            second.promedio,
        )
        .slice(0, 3);
    }, [criterionSummaries]);

  const animatedGlobal =
    useAnimatedNumber(
      data?.global || 0,
      1700,
    );

  const animatedBest =
    useAnimatedNumber(
      bestCriterion?.promedio || 0,
      1500,
    );

  const animatedImprovement =
    useAnimatedNumber(
      improvementCriterion?.promedio ||
        0,
      1500,
    );

  useEffect(() => {
    if (
      !data ||
      !facultyCanvas.current ||
      !radarCanvas.current
    ) {
      return;
    }

    facultyChart.current?.destroy();
    radarChart.current?.destroy();

    const barValuesPlugin = {
      id: "infographicBarValues",

      afterDatasetsDraw(chart: Chart) {
        if (
          chart.config.type !== "bar"
        ) {
          return;
        }

        const context = chart.ctx;

        context.save();

        context.textAlign =
          "center";

        context.textBaseline =
          "bottom";

        context.fillStyle =
          "#121820";

        context.font =
          "700 15px Arial, Helvetica, sans-serif";

        chart.data.datasets.forEach(
          (
            dataset,
            datasetIndex,
          ) => {
            const metadata =
              chart.getDatasetMeta(
                datasetIndex,
              );

            metadata.data.forEach(
              (
                element,
                valueIndex,
              ) => {
                const value =
                  normalizeNumber(
                    dataset.data[
                      valueIndex
                    ],
                  );

                const position =
                  element.tooltipPosition();

                context.fillText(
                  formatNumber(value),
                  position.x,
                  position.y - 8,
                );
              },
            );
          },
        );

        context.restore();
      },
    };

    const institutionalAveragePlugin =
      {
        id: "institutionalAverageLine",

        afterDraw(chart: Chart) {
          if (
            chart.config.type !==
            "bar"
          ) {
            return;
          }

          const yScale =
            chart.scales.y;

          if (
            !yScale ||
            !chart.chartArea
          ) {
            return;
          }

          const context = chart.ctx;

          const yPosition =
            yScale.getPixelForValue(
              data.global,
            );

          context.save();

          context.setLineDash([
            8,
            6,
          ]);

          context.strokeStyle =
            "#1ea8d8";

          context.lineWidth = 2;

          context.beginPath();

          context.moveTo(
            chart.chartArea.left,
            yPosition,
          );

          context.lineTo(
            chart.chartArea.right,
            yPosition,
          );

          context.stroke();

          context.setLineDash([]);

          context.fillStyle =
            "#0872b5";

          context.textAlign =
            "right";

          context.font =
            "700 10px Arial, Helvetica, sans-serif";

          context.fillText(
            `Promedio general: ${formatNumber(
              data.global,
            )}`,
            chart.chartArea.right,
            yPosition - 7,
          );

          context.restore();
        },
      };

    facultyChart.current =
      new Chart(
        facultyCanvas.current,
        {
          type: "bar",

          data: {
            labels:
              data.facultades.map(
                (faculty) =>
                  displayFacultyName(
                    faculty.nombre,
                  ),
              ),

            datasets: [
              {
                data:
                  data.facultades.map(
                    (faculty) =>
                      faculty.total,
                  ),

                backgroundColor:
                  data.facultades.map(
                    (_, index) =>
                      FACULTY_COLORS[
                        index %
                          FACULTY_COLORS.length
                      ],
                  ),

                borderRadius: 6,
                borderSkipped: false,
                maxBarThickness: 72,
              },
            ],
          },

          plugins: [
            barValuesPlugin,
            institutionalAveragePlugin,
          ],

          options: {
            responsive: true,
            maintainAspectRatio: false,

            animation: {
              duration: 1800,
              easing: "easeOutQuart",

              delay(context) {
                if (
                  context.type !==
                  "data"
                ) {
                  return 0;
                }

                return (
                  context.dataIndex *
                  180
                );
              },
            },

            interaction: {
              intersect: false,
              mode: "index",
            },

            plugins: {
              legend: {
                display: false,
              },

              tooltip: {
                backgroundColor:
                  "rgba(3, 47, 88, 0.96)",

                padding: 12,
                cornerRadius: 8,

                callbacks: {
                  title(items) {
                    const index =
                      items[0]
                        ?.dataIndex ??
                      0;

                    return displayFacultyName(
                      data.facultades[
                        index
                      ]?.nombre || "",
                    );
                  },

                  label(context) {
                    return `Promedio: ${formatNumber(
                      normalizeNumber(
                        context.raw,
                      ),
                    )}`;
                  },
                },
              },
            },

            scales: {
              x: {
                grid: {
                  display: false,
                },

                border: {
                  display: false,
                },

                ticks: {
                  color: "#141a20",

                  font: {
                    size: 13,
                    weight: "bold",
                  },
                },
              },

              y: {
                beginAtZero: true,
                max: 100,

                border: {
                  display: false,
                },

                grid: {
                  color:
                    "rgba(4, 56, 101, 0.12)",
                },

                ticks: {
                  stepSize: 20,
                  color: "#343b42",
                },
              },
            },
          },
        },
      );

    const facultyCriterionAverages =
      data.facultades.map(
        (faculty) =>
          data.criterios.map(
            (
              _,
              criterionIndex,
            ) => {
              let total = 0;
              let count = 0;

              faculty.carreras.forEach(
                (career) => {
                  const value = Number(
                    career.criterios[
                      criterionIndex
                    ],
                  );

                  if (
                    Number.isFinite(
                      value,
                    )
                  ) {
                    total += value;
                    count += 1;
                  }
                },
              );

              return count > 0
                ? total / count
                : 0;
            },
          ),
      );

    radarChart.current =
      new Chart(
        radarCanvas.current,
        {
          type: "radar",

          data: {
            labels:
              data.criterios.map(
                (
                  criterion,
                  index,
                ) =>
                  wrapText(
                    `${index + 1}) ${criterion}`,
                    31,
                  ),
              ),

            datasets:
              data.facultades.map(
                (
                  faculty,
                  facultyIndex,
                ) => {
                  const color =
                    FACULTY_COLORS[
                      facultyIndex %
                        FACULTY_COLORS.length
                    ];

                  return {
                    label:
                      displayFacultyName(
                        faculty.nombre,
                      ),

                    data:
                      facultyCriterionAverages[
                        facultyIndex
                      ],

                    borderColor: color,

                    backgroundColor:
                      `${color}0D`,

                    pointBackgroundColor:
                      color,

                    pointBorderColor:
                      "#ffffff",

                    pointRadius: 3,

                    pointHoverRadius: 6,

                    borderWidth: 2.5,

                    fill: false,
                  };
                },
              ),
          },

          options: {
            responsive: true,
            maintainAspectRatio: false,

            animation: {
              duration: 2200,
              easing: "easeOutQuart",

              delay(context) {
                if (
                  context.type !==
                  "data"
                ) {
                  return 0;
                }

                return (
                  context.datasetIndex *
                    180 +
                  context.dataIndex *
                    35
                );
              },
            },

            plugins: {
              /*
               * Se desactiva la leyenda automática
               * porque abajo se crea una leyenda
               * personalizada con los colores visibles.
               */
              legend: {
                display: false,
              },

              tooltip: {
                backgroundColor:
                  "rgba(3, 47, 88, 0.96)",

                padding: 12,
                cornerRadius: 8,

                callbacks: {
                  title(items) {
                    const index =
                      items[0]
                        ?.dataIndex ??
                      0;

                    return (
                      data.criterios[
                        index
                      ] || "Criterio"
                    );
                  },

                  label(context) {
                    return `${
                      context.dataset
                        .label
                    }: ${formatNumber(
                      normalizeNumber(
                        context.raw,
                      ),
                    )}`;
                  },
                },
              },
            },

            scales: {
              r: {
                min: 0,
                max: 100,
                beginAtZero: true,

                angleLines: {
                  color:
                    "rgba(4, 56, 101, 0.14)",
                },

                grid: {
                  color:
                    "rgba(4, 56, 101, 0.14)",
                },

                ticks: {
                  stepSize: 20,

                  backdropColor:
                    "transparent",

                  color: "#34404a",

                  font: {
                    size: 9,
                  },
                },

                pointLabels: {
                  color: "#111820",
                  padding: 12,

                  font: {
                    size: 10,
                  },
                },
              },
            },
          },
        },
      );

    return () => {
      facultyChart.current?.destroy();
      radarChart.current?.destroy();

      facultyChart.current = null;
      radarChart.current = null;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#052f59]">
        <div className="flex flex-col items-center gap-4 text-white">
          <Loader2 className="h-12 w-12 animate-spin" />

          <div className="text-xl font-semibold">
            Generando resultados...
          </div>
        </div>
      </div>
    );
  }

  if (!data || errorMessage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#052f59] p-6">
        <div className="max-w-lg rounded-2xl bg-white p-8 text-center shadow-2xl">
          <h1 className="text-2xl font-black text-[#083962]">
            No se pudo generar el gráfico
          </h1>

          <p className="mt-3 text-slate-600">
            {errorMessage ||
              "No existen datos disponibles."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-auto bg-[#e9eef2]">
      <style>
        {`
          @keyframes infographicPageEnter {
            from {
              opacity: 0;
              transform: scale(0.985);
            }

            to {
              opacity: 1;
              transform: scale(1);
            }
          }

          @keyframes infographicCardEnter {
            from {
              opacity: 0;
              transform: translateY(24px);
            }

            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          @keyframes infographicIconPulse {
            0%,
            100% {
              transform: scale(1);
            }

            50% {
              transform: scale(1.07);
            }
          }

          .infographic-page {
            animation:
              infographicPageEnter
              650ms
              ease-out
              both;
          }

          .infographic-card {
            opacity: 0;
            animation:
              infographicCardEnter
              700ms
              ease-out
              forwards;
          }

          .infographic-icon {
            animation:
              infographicIconPulse
              2.8s
              ease-in-out
              infinite;
          }

          @media print {
            body {
              background: white !important;
            }

            .infographic-page {
              min-width: 1500px !important;
              box-shadow: none !important;
            }
          }
        `}
      </style>

      <main className="infographic-page mx-auto min-w-[1280px] max-w-[1536px] bg-white shadow-2xl">
        <header className="relative overflow-hidden bg-gradient-to-r from-[#062f59] via-[#064273] to-[#032a50] px-8 py-5 text-white">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute -left-20 -top-24 h-64 w-64 rounded-full border-[32px] border-cyan-300" />

            <div className="absolute -bottom-32 right-48 h-72 w-72 rounded-full border-[34px] border-blue-300" />
          </div>

          <div className="relative grid grid-cols-[230px_1fr_220px] items-center gap-6">
            <div>
              <div className="text-[48px] font-black leading-none tracking-tight">
                UNEMI
              </div>

              <div className="mt-1 text-[11px] font-semibold uppercase">
                Universidad Estatal de Milagro
              </div>
            </div>

            <div className="text-center">
              <h1 className="text-[32px] font-black uppercase tracking-tight">
                Resultados de satisfacción estudiantil{" "}
                {data.periodo ||
                  "2026"}
              </h1>

              <p className="mt-1 text-[21px] font-semibold text-[#28b9e8]">
                UNEMI – Comprometidos con tu formación integral
              </p>
            </div>

            <div className="text-right">
              <div className="text-[19px] font-black leading-tight">
                ¡Evolución
                <br />
                Académica
              </div>

              <div className="text-[20px] italic text-[#32c5f4]">
                para el futuro!
              </div>
            </div>
          </div>
        </header>

        <div className="p-6">
          <section className="grid grid-cols-[410px_1fr] gap-4">
            <article
              className="infographic-card overflow-hidden rounded-xl border border-[#1684be] bg-white shadow-sm"
              style={{
                animationDelay: "80ms",
              }}
            >
              <div className="bg-gradient-to-r from-[#07365f] to-[#06497d] px-5 py-3 text-center text-[18px] font-black uppercase text-white">
                Promedio general institucional
              </div>

              <div className="flex min-h-[170px] items-center justify-center gap-7 px-6 py-5">
                <div className="infographic-icon flex h-24 w-24 items-center justify-center rounded-full bg-blue-50">
                  <Users className="h-16 w-16 text-[#1384c5]" />
                </div>

                <div className="text-center">
                  <div className="text-[72px] font-black leading-none text-[#07365f]">
                    {formatNumber(
                      animatedGlobal,
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-center gap-3 text-[27px] font-bold text-[#0875b6]">
                    <span className="h-[2px] w-14 bg-[#25b9d8]" />

                    / 100

                    <span className="h-[2px] w-14 bg-[#25b9d8]" />
                  </div>
                </div>
              </div>
            </article>

            <div className="grid grid-cols-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <article
                className="infographic-card flex min-h-[220px] flex-col items-center justify-center border-r border-slate-200 px-5 py-4 text-center"
                style={{
                  animationDelay:
                    "160ms",
                }}
              >
                <div className="infographic-icon flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#258ed7] to-[#0862a7] text-white shadow-lg">
                  <Award className="h-11 w-11" />
                </div>

                <div className="mt-3 text-[15px] font-black uppercase text-[#0871b3]">
                  Mejor promedio
                  <br />
                  por criterio
                </div>

                <div className="mt-2 text-[36px] font-black text-[#1384c5]">
                  {formatNumber(
                    animatedBest,
                  )}
                </div>

                <p className="mt-1 line-clamp-3 text-[13px] leading-5 text-slate-800">
                  {bestCriterion?.nombre ||
                    "Sin información"}
                </p>
              </article>

              <article
                className="infographic-card flex min-h-[220px] flex-col items-center justify-center border-r border-slate-200 px-5 py-4 text-center"
                style={{
                  animationDelay:
                    "240ms",
                }}
              >
                <div className="infographic-icon flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#3db74c] to-[#159333] text-white shadow-lg">
                  <ShieldCheck className="h-11 w-11" />
                </div>

                <div className="mt-3 text-[14px] font-black uppercase text-[#23933b]">
                  Criterio con mayor
                  <br />
                  oportunidad de mejora
                </div>

                <div className="mt-2 text-[36px] font-black text-[#34a93c]">
                  {formatNumber(
                    animatedImprovement,
                  )}
                </div>

                <p className="mt-1 line-clamp-3 text-[13px] leading-5 text-slate-800">
                  {improvementCriterion?.nombre ||
                    "Sin información"}
                </p>
              </article>

              <article
                className="infographic-card flex min-h-[220px] flex-col items-center justify-center border-r border-slate-200 px-5 py-4 text-center"
                style={{
                  animationDelay:
                    "320ms",
                }}
              >
                <div className="infographic-icon flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#ff9e30] to-[#ee7210] text-white shadow-lg">
                  <GraduationCap className="h-11 w-11" />
                </div>

                <div className="mt-3 text-[15px] font-black uppercase text-slate-900">
                  Criterios
                  <br />
                  evaluados
                </div>

                <div className="mt-2 text-[38px] font-black text-[#f17a13]">
                  {data.criterios.length}
                </div>

                <p className="mt-1 text-[13px] leading-5 text-slate-800">
                  Aspectos clave de la experiencia estudiantil
                </p>
              </article>

              <article
                className="infographic-card flex min-h-[220px] flex-col items-center justify-center px-5 py-4 text-center"
                style={{
                  animationDelay:
                    "400ms",
                }}
              >
                <div className="infographic-icon flex h-[72px] w-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#9665c2] to-[#70459d] text-white shadow-lg">
                  <BarChart3 className="h-11 w-11" />
                </div>

                <div className="mt-3 text-[15px] font-black uppercase text-[#8151aa]">
                  Facultades
                  <br />
                  evaluadas
                </div>

                <div className="mt-2 text-[38px] font-black text-[#8252aa]">
                  {data.facultades.length}
                </div>

                <p className="mt-1 text-[13px] leading-5 text-slate-800">
                  {data.facultades
                    .map(
                      (faculty) =>
                        displayFacultyName(
                          faculty.nombre,
                        ),
                    )
                    .join(", ")}
                </p>
              </article>
            </div>
          </section>

          <section className="mt-4 grid grid-cols-[405px_475px_1fr] gap-4">
            <article
              className="infographic-card overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              style={{
                animationDelay:
                  "460ms",
              }}
            >
              <div className="bg-gradient-to-r from-[#07365f] to-[#06497d] px-4 py-3 text-center text-[18px] font-black uppercase text-white">
                Ranking de facultades

                <div className="text-[13px] normal-case">
                  (Por promedio general)
                </div>
              </div>

              <div className="px-6 py-3">
                {rankedFaculties.map(
                  (
                    faculty,
                    index,
                  ) => (
                    <div
                      key={`${faculty.nombre}-${index}`}
                      className="flex min-h-[78px] items-center gap-4 border-b border-slate-200 last:border-b-0"
                    >
                      <RankingRibbon
                        position={
                          index + 1
                        }
                      />

                      <div className="min-w-0 flex-1 text-[20px] font-black text-[#083962]">
                        {displayFacultyName(
                          faculty.nombre,
                        )}
                      </div>

                      <div
                        className={[
                          "text-[21px]",
                          "font-black",
                          index <= 1
                            ? "text-[#2cab43]"
                            : index ===
                                2
                              ? "text-[#1681bf]"
                              : "text-[#0b5d96]",
                        ].join(" ")}
                      >
                        {formatNumber(
                          faculty.total,
                        )}
                      </div>
                    </div>
                  ),
                )}
              </div>
            </article>

            <article
              className="infographic-card overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              style={{
                animationDelay:
                  "540ms",
              }}
            >
              <div className="bg-gradient-to-r from-[#07365f] to-[#06497d] px-4 py-3 text-center text-[18px] font-black uppercase text-white">
                Promedio por facultad
              </div>

              <div className="h-[380px] px-3 py-5">
                <canvas
                  ref={facultyCanvas}
                />
              </div>
            </article>

            <article
              className="infographic-card row-span-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              style={{
                animationDelay:
                  "620ms",
              }}
            >
              <div className="bg-gradient-to-r from-[#07365f] to-[#06497d] px-4 py-3 text-center text-[17px] font-black uppercase text-white">
                Comparativo por criterio

                <span className="ml-1 text-[13px] normal-case">
                  (Promedio por Facultad)
                </span>
              </div>

              <div className="flex h-[535px] flex-col px-3 pb-4 pt-3">
                <div className="min-h-0 flex-1">
                  <canvas
                    ref={radarCanvas}
                  />
                </div>

                {/*
                 * Leyenda personalizada.
                 * Cada facultad muestra una línea
                 * con el mismo color utilizado en el radar.
                 */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4">
                  {data.facultades.map(
                    (
                      faculty,
                      facultyIndex,
                    ) => {
                      const color =
                        FACULTY_COLORS[
                          facultyIndex %
                            FACULTY_COLORS.length
                        ];

                      return (
                        <div
                          key={`${faculty.nombre}-${facultyIndex}`}
                          className="flex items-center gap-2"
                        >
                          <span
                            className="block h-[4px] w-9 rounded-full"
                            style={{
                              backgroundColor:
                                color,
                            }}
                          />

                          <span className="text-[14px] font-black text-[#18222b]">
                            {displayFacultyName(
                              faculty.nombre,
                            )}
                          </span>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            </article>

            <div className="col-span-2 grid grid-cols-2 gap-4">
              <article
                className="infographic-card overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                style={{
                  animationDelay:
                    "700ms",
                }}
              >
                <div className="bg-gradient-to-r from-[#83c341] to-[#56aa2b] px-4 py-2 text-center text-[16px] font-black uppercase text-white">
                  Fortalezas destacadas
                </div>

                <div className="grid min-h-[125px] grid-cols-2 divide-x divide-slate-200">
                  {strengths.map(
                    (criterion) => (
                      <div
                        key={
                          criterion.index
                        }
                        className="flex gap-3 px-4 py-4"
                      >
                        <CheckCircle2 className="mt-1 h-7 w-7 shrink-0 text-[#63b53b]" />

                        <div>
                          <p className="text-[12px] leading-5 text-slate-800">
                            <strong>
                              {
                                criterion.nombre
                              }
                            </strong>{" "}
                            es uno de los criterios mejor valorados.
                          </p>

                          <div className="mt-1 text-[17px] font-black text-[#4b9f2b]">
                            {formatNumber(
                              criterion.promedio,
                            )}
                          </div>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </article>

              <article
                className="infographic-card overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                style={{
                  animationDelay:
                    "780ms",
                }}
              >
                <div className="bg-gradient-to-r from-[#f49430] to-[#e47519] px-4 py-2 text-center text-[16px] font-black uppercase text-white">
                  Oportunidades de mejora
                </div>

                <div className="grid min-h-[125px] grid-cols-3 divide-x divide-slate-200">
                  {opportunities.map(
                    (
                      criterion,
                      index,
                    ) => (
                      <div
                        key={
                          criterion.index
                        }
                        className="flex gap-2 px-3 py-4"
                      >
                        {index === 0 ? (
                          <TrendingDown className="mt-1 h-6 w-6 shrink-0 text-[#ef7f1a]" />
                        ) : (
                          <Target className="mt-1 h-6 w-6 shrink-0 text-[#ef7f1a]" />
                        )}

                        <div>
                          <p className="text-[11px] leading-4 text-slate-800">
                            Fortalecer{" "}
                            <strong>
                              {
                                criterion.nombre
                              }
                            </strong>
                            .
                          </p>

                          <div className="mt-1 text-[15px] font-black text-[#e77618]">
                            {formatNumber(
                              criterion.promedio,
                            )}
                          </div>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </article>
            </div>
          </section>
        </div>

        <footer className="relative overflow-hidden bg-gradient-to-r from-[#063561] via-[#07497c] to-[#032e57] px-14 py-5 text-white">
          <div className="relative flex items-center justify-between gap-10">
            <div className="flex items-center gap-6">
              <div className="infographic-icon flex h-16 w-16 items-center justify-center rounded-full border-4 border-white">
                <Target className="h-10 w-10" />
              </div>

              <div className="text-[27px] font-bold">
                Escuchamos a nuestros estudiantes para{" "}
                <span className="text-[#25bfe9]">
                  seguir mejorando
                </span>{" "}
                cada día.
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-[#1595d1] to-[#1bb7e2] px-9 py-3 text-center text-[19px] font-black uppercase leading-tight shadow-lg">
              Juntos construimos
              <br />
              un mejor futuro
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}