import jsPDF from "jspdf";

export interface CriterioData {
  nombre: string;
  valor: number;
}

export interface ReporteData {
  facultad: string;
  carrera: string;
  scope?: "carrera"|"facultad"|"institucional";
  comparison?: {nombre:string;nivel:string;muestra:number;porcentajeSatisfaccion:number;criterios:CriterioData[]}[];
  periodo: string;
  muestra?: number; // Opcional, se calcula si no se proporciona
  criterios: CriterioData[];
  promedioGeneral: number;
  porcentajeSatisfaccion: number;
  conteo?: any; // Datos del dataset_analysis.conteo para calcular muestra
}

export interface ReporteImages {
  portada: string; // base64 - Header que va en todas las páginas (21.01cm x 2.9cm)
  header: string;  // base64 - Curva que va solo en página 1 (12.09cm x 3.78cm)
  footer: string;  // base64 - Footer desde página 3 en adelante (21.01cm x 0.79cm)
}

// -----------------------------------------------
// FUNCIÓN PARA CALCULAR MUESTRA DESDE CONTEO
// -----------------------------------------------
export const calcularMuestraDesdeConteo = (
  conteo: any,
  facultad: string,
  carrera: string
): number => {
  if (!conteo?.criterio_carrera) return 0;

  // Buscar la clave que coincida con FACULTAD|||CARRERA
  const claveCarrera = `${facultad.toUpperCase()}|||${carrera.toUpperCase()}`;

  // Tomar el primer criterio (todos tienen la misma cantidad de votos)
  const primerCriterio = Object.values(conteo.criterio_carrera)[0] as any;
  
  if (!primerCriterio) return 0;

  // Buscar por clave exacta o similar
  const datosCarrera = primerCriterio[claveCarrera];
  
  if (!datosCarrera) {
    // Intentar buscar con coincidencia parcial
    const claveEncontrada = Object.keys(primerCriterio).find(
      (k) => k.includes(facultad.toUpperCase()) && k.includes(carrera.toUpperCase())
    );
    
    if (!claveEncontrada) return 0;
    
    const datos = primerCriterio[claveEncontrada];
    return (datos["1"] || 0) + (datos["2"] || 0) + (datos["3"] || 0) + (datos["4"] || 0) + (datos["5"] || 0);
  }

  // Sumar todos los votos (1, 2, 3, 4, 5)
  return (
    (datosCarrera["1"] || 0) +
    (datosCarrera["2"] || 0) +
    (datosCarrera["3"] || 0) +
    (datosCarrera["4"] || 0) +
    (datosCarrera["5"] || 0)
  );
};

const COLORES = {
  azulUnemi: [28, 50, 71] as [number, number, number],
  azulClaro: [60, 122, 160] as [number, number, number],
  gris: [100, 100, 100] as [number, number, number],
  grisClaro: [245, 245, 245] as [number, number, number],
};

// =======================================================
// FUNCIÓN PARA AGREGAR TEXTO JUSTIFICADO EN JSPDDF
// =======================================================
const drawJustifiedText = (
  pdf: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number = 5
) => {
  // cortar líneas normalmente
  const lines = pdf.splitTextToSize(text, maxWidth) as string[];

  lines.forEach((line, index) => {
    const isLastLine = index === lines.length - 1;

    if (isLastLine) {
      // última línea: izquierda normal
      pdf.text(line, x, y);
    } else {
      const words = line.split(" ");
      if (words.length === 1) {
        pdf.text(line, x, y);
      } else {
        const lineWithoutSpaces = words.join("");
        const textWidth = pdf.getTextWidth(lineWithoutSpaces);
        const totalSpaces = words.length - 1;
        const extraSpace = (maxWidth - textWidth) / totalSpaces;

        let cursorX = x;
        words.forEach((word, idx) => {
          pdf.text(word, cursorX, y);
          cursorX += pdf.getTextWidth(word) + extraSpace;
        });
      }
    }

    y += lineHeight;
  });

  return y;
};

export const generarReportePDFDocente = async (
  data: ReporteData,
  images: ReporteImages,
  validation: { qr: string; url: string; id: string; code: string }
) => {
  // Calcular muestra si no fue proporcionada
  const muestra = data.muestra ?? 
    (data.conteo ? calcularMuestraDesdeConteo(data.conteo, data.facultad, data.carrera) : 0);

  const subject = data.scope === "institucional" ? "la institución" : data.scope === "facultad" ? "la facultad " + data.facultad : "la carrera de " + data.carrera;
  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 20;
  let y = margin;

  const safeAddImage = (
    img: string | undefined,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    if (!img) {
      console.error("❌ Imagen faltante");
      return;
    }
    try {
      pdf.addImage(img, "PNG", x, y, w, h);
    } catch (err) {
      console.error("❌ Error al insertar imagen:", err);
    }
  };

  // ============================================================
  // PÁGINA 1: PORTADA
  // ============================================================
  // Header arriba (21.01cm x 2.9cm = 210mm x 29mm)
  safeAddImage(images.portada, 0, 0, 210.1, 29);

  pdf.setTextColor(0, 0, 0);
  pdf.setFont("helvetica", "bold");
  
  pdf.setFontSize(28);
  pdf.text("Reporte de Satisfacción Docente", pageWidth / 2, 100, {
    align: "center",
  });

  pdf.setFontSize(22);
  const carreraLines = pdf.splitTextToSize(data.carrera, pageWidth - 40);
  pdf.text(carreraLines, pageWidth / 2, 120, { align: "center" });

  pdf.setFontSize(20);
  pdf.text(data.periodo, pageWidth / 2, 120 + (carreraLines.length * 8), { align: "center" });

  // Curva en esquina inferior derecha (12.09cm x 3.78cm = 120.9mm x 37.8mm)
  safeAddImage(images.header, pageWidth - 120.9, pageHeight - 91.7, 120.9, 91.7);

  // ============================================================
  // PÁGINA 2: ÍNDICE (DOS COLUMNAS)
  // ============================================================
  pdf.addPage();
  // Header arriba (21.01cm x 2.9cm)
  safeAddImage(images.portada, 0, 0, 210.1, 29);
  y = 50;

  // Columna izquierda: "Índice"
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(24);
  pdf.text("Índice", margin, y);

  // Columna derecha: Items del índice
  const indiceX = pageWidth / 2;
  let indiceY = y;
  
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(14);
  pdf.setTextColor(0, 0, 0);

  const indiceItems = [
    "Introducción",
    "Metodología",
    "Resultados",
    "Conclusiones",
    "Recomendaciones"
  ];

  indiceItems.forEach((item) => {
    pdf.text(item, indiceX, indiceY);
    indiceY += 10;
  });

  // Footer con número de página
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORES.gris);

  // ============================================================
  // PÁGINA 3: INTRODUCCIÓN Y METODOLOGÍA
  // ============================================================
  pdf.addPage();
  // Header arriba
  safeAddImage(images.portada, 0, 0, 210.1, 29);
  y = 40;

  // Título pequeño arriba
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORES.gris);
  pdf.text("Reporte de Satisfacción Docente", margin, y);
  y += 10;

  // Datos de la carrera
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text(`Facultad: ${data.facultad}`, margin, y);
  y += 8;
  pdf.text(`Alcance: ${data.scope === "institucional" ? "Institucional" : data.scope === "facultad" ? "Facultad" : data.carrera}`, margin, y);
  y += 8;
  pdf.text(`Periodo: ${data.periodo}`, margin, y);
  y += 15;

  // 1. Introducción
  pdf.setFontSize(16);
  pdf.text("1. Introducción", margin, y);
  y += 8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);

  const introText = `En el marco del fortalecimiento de la calidad académica y de los servicios institucionales, la Dirección de Aseguramiento de la Calidad aplicó la Encuesta de Satisfacción Docente correspondiente al ${data.periodo} a ${subject} con el propósito de evaluar el nivel de satisfacción de los docentes y establecer acciones de mejora.`;
  
  y = drawJustifiedText(pdf, introText, margin, y, pageWidth - 2 * margin);
  y += 5;

  const introText2 = "Este proceso permite identificar fortalezas y oportunidades, facilitando la toma de decisiones estratégicas. Los resultados obtenidos servirán como insumo para la planificación académica y la optimización de los recursos institucionales.";
  y = drawJustifiedText(pdf, introText2, margin, y, pageWidth - 2 * margin);
  y += 10;

  // 2. Metodología
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("2. Metodología", margin, y);
  y += 8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);

  const metodologiaItems = [
    `Instrumento: Encuesta en línea con escala de Likert de 5 niveles: (20: Muy insatisfecho – 100: Muy satisfecho).`,
    `Población objetivo: Docentes de ${subject}.`,
    `Muestra efectiva: ${muestra} docentes respondieron la encuesta.`,
    `Periodo de aplicación: ${data.periodo}`,
    `Criterios evaluados:`
  ];

  metodologiaItems.forEach((item) => {
    const lines = pdf.splitTextToSize(item, pageWidth - 2 * margin);
    y = drawJustifiedText(pdf, item, margin, y, pageWidth - 2 * margin);
    y += 3;
  });

  y += 3;

  // Lista numerada con sangría francesa, ajuste de ancho y paginación.
  const criterionNumberX = margin + 5;
  const criterionTextX = criterionNumberX + 9;
  const criterionWidth = pageWidth - margin - criterionTextX;
  const criterionLineHeight = 5;
  const methodologyBottom = pageHeight - 22;
  const continueMethodology = () => {
    safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
    pdf.addPage();
    safeAddImage(images.portada, 0, 0, 210.1, 29);
    y = 45;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor(...COLORES.azulUnemi);
    pdf.text("2. Metodología (continuación)", margin, y);
    y += 8;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(0, 0, 0);
    pdf.text("Criterios evaluados (continuación):", margin, y);
    y += 8;
  };
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);
  data.criterios.forEach((criterio, idx) => {
    const name = criterio.nombre.trim();
    const text = /[.!?…]$/.test(name) ? name : name + ".";
    const lines: string[] = pdf.splitTextToSize(text, criterionWidth);
    const required = Math.max(1, lines.length) * criterionLineHeight + 2;
    if (y + required > methodologyBottom && required <= methodologyBottom - 61) continueMethodology();
    if (y > methodologyBottom) continueMethodology();
    pdf.text(String(idx + 1) + ".", criterionNumberX, y);
    for (const line of lines) {
      if (y > methodologyBottom) continueMethodology();
      pdf.text(line, criterionTextX, y);
      y += criterionLineHeight;
    }
    y += 2;
  });

  // Footer desde página 3 (21.01cm x 0.79cm = 210mm x 7.9mm)
  safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORES.gris);

  // ============================================================
  // PÁGINA 4: RESULTADOS
  // ============================================================
  pdf.addPage();
  // Header arriba
  safeAddImage(images.portada, 0, 0, 210.1, 29);
  y = 50;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("3. Resultados", margin, y);
  y += 10;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);
  
  const resultadosText = "A continuación, se presentan los resultados obtenidos en cada uno de los criterios evaluados en la encuesta de satisfacción docente. Estos reflejan la percepción de los docentes sobre diversos aspectos que inciden en su experiencia académica y formativa.";
  y = drawJustifiedText(pdf, resultadosText, margin, y, pageWidth - 2 * margin);
  y += 8;

  // Tres columnas dentro del ancho útil: criterio, barra y porcentaje.
  const usableWidth = pageWidth - 2 * margin;
  const columnGap = 4;
  const valueWidth = 23;
  const maxTextWidth = usableWidth * 0.54;
  const barStartX = margin + maxTextWidth + columnGap;
  const maxBarWidth = usableWidth - maxTextWidth - valueWidth - 2 * columnGap;
  const resultsBottom = pageHeight - 22;
  const continueResults = () => {
    safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
    pdf.addPage();
    safeAddImage(images.portada, 0, 0, 210.1, 29);
    y = 45;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.setTextColor(...COLORES.azulUnemi);
    pdf.text("3. Resultados (continuación)", margin, y);
    y += 9;
  };
  const criteriosOrdenados = [...data.criterios].sort((a, b) => a.valor - b.valor);
  for (const criterio of criteriosOrdenados) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    const lines: string[] = pdf.splitTextToSize(criterio.nombre, maxTextWidth);
    const lineHeight = 4.5;
    let remaining = lines.length ? lines : [""];
    let first = true;
    while (remaining.length) {
      if (y + Math.min(Math.max(remaining.length * lineHeight + 3, 10), 35) > resultsBottom) continueResults();
      const capacity = Math.max(1, Math.floor((resultsBottom - y - 3) / lineHeight));
      const chunk = remaining.slice(0, capacity);
      remaining = remaining.slice(chunk.length);
      const rowHeight = Math.max(chunk.length * lineHeight + 3, 10);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(0, 0, 0);
      const baseline = y + (rowHeight - chunk.length * lineHeight) / 2 + 3;
      chunk.forEach((line, i) => pdf.text(line, margin, baseline + i * lineHeight));
      if (first) {
        const barY = y + rowHeight / 2 - 2.5;
        const value = Number.isFinite(criterio.valor) ? criterio.valor : 0;
        pdf.setFillColor(235, 239, 243);
        pdf.rect(barStartX, barY, maxBarWidth, 5, "F");
        pdf.setFillColor(...COLORES.azulClaro);
        pdf.rect(barStartX, barY, Math.max(0, Math.min(100, value)) / 100 * maxBarWidth, 5, "F");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.text(value.toFixed(2) + "%", pageWidth - margin, y + rowHeight / 2 + 1, { align: "right" });
      }
      first = false;
      y += rowHeight + 2;
      if (remaining.length) continueResults();
    }
  }
  y += 8;
  if (y + 65 > resultsBottom) continueResults();

  // Porcentaje General de Satisfacción
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("Porcentaje General de Satisfacción", margin, y);
  y += 8;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);
  
  const satisfaccionText = `El promedio general de satisfacción obtenido por ${subject} fue de ${data.promedioGeneral.toFixed(2)} puntos sobre 5, equivalente a un ${data.porcentajeSatisfaccion.toFixed(1)}% de satisfacción global.`;
  const satisfaccionLines = pdf.splitTextToSize(satisfaccionText, pageWidth - 2 * margin);
  y = drawJustifiedText(pdf, satisfaccionText, margin, y, pageWidth - 2 * margin);
  y += 5;

  const fortalezasText = "Las fortalezas más destacadas se identifican según los promedios más altos de las áreas evaluadas, mientras que las oportunidades de mejora corresponden a los aspectos con puntuaciones más bajas.";
  const fortalezasLines = pdf.splitTextToSize(fortalezasText, pageWidth - 2 * margin);
  y = drawJustifiedText(pdf, fortalezasText, margin, y, pageWidth - 2 * margin);

  // Footer de página 4
  safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORES.gris);

  // ============================================================
  // PÁGINA 5: CONCLUSIONES Y RECOMENDACIONES
  // ============================================================
  pdf.addPage();
  // Header arriba
  safeAddImage(images.portada, 0, 0, 210.1, 29);
  y = 50;

  // 4. Conclusiones
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("4. Conclusiones", margin, y);
  y += 10;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);

  const porcentaje = data.porcentajeSatisfaccion;

  let conclusionNivel: string;

  if (porcentaje < 21) {
    conclusionNivel = `${subject.charAt(0).toUpperCase() + subject.slice(1)} presenta un nivel de satisfacción crítico (${porcentaje.toFixed(1)}%), evidenciando una percepción altamente desfavorable por parte de los docentes.`;
  } else if (porcentaje < 51) {
    conclusionNivel = `${subject.charAt(0).toUpperCase() + subject.slice(1)} alcanza un nivel de satisfacción bajo (${porcentaje.toFixed(1)}%), lo que refleja importantes oportunidades de mejora desde la percepción docente.`;
  } else if (porcentaje < 71) {
    conclusionNivel = `${subject.charAt(0).toUpperCase() + subject.slice(1)} registra un nivel de satisfacción medio (${porcentaje.toFixed(1)}%), indicando una percepción aceptable con aspectos relevantes por fortalecer.`;
  } else {
    conclusionNivel = `${subject.charAt(0).toUpperCase() + subject.slice(1)} alcanzó un nivel de satisfacción del ${porcentaje.toFixed(1)}%, reflejando una percepción positiva por parte de los docentes.`;
  }

  const conclusionesTexts = [
    conclusionNivel,
    "Los aspectos mejor valorados representan fortalezas institucionales que deben ser mantenidas y consolidadas.",
    "Las áreas con menor puntuación requieren atención prioritaria para el desarrollo de estrategias de mejora continua."
  ];

  conclusionesTexts.forEach((texto, idx) => {
    const lines = pdf.splitTextToSize(`${idx + 1}. ${texto}`, pageWidth - 2 * margin -5);
    y = drawJustifiedText(pdf, `${idx + 1}. ${texto}`, margin + 5, y, pageWidth - 2 * margin - 5);
    y += 5;
  });

  y += 10;

  // 5. Recomendaciones (generadas dinámicamente)
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("5. Recomendaciones", margin, y);
  y += 10;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(0, 0, 0);

  // Identificar los 2 criterios con mejor y peor valoración
  const criteriosOrdenadosDesc = [...data.criterios].sort((a, b) => b.valor - a.valor);
  const mejoresCriterios = criteriosOrdenadosDesc.slice(0, 2);
  const peoresCriterios = criteriosOrdenadosDesc.slice(-2).reverse();

  const recomendaciones = [
    `Mantener y fortalecer los aspectos mejor evaluados: "${mejoresCriterios[0].nombre}" y "${(mejoresCriterios[1] || mejoresCriterios[0]).nombre}", mediante la asignación de recursos adecuados y el reconocimiento del trabajo realizado.`,
    `Implementar planes de acción específicos para mejorar: "${peoresCriterios[0].nombre}" y "${(peoresCriterios[1] || peoresCriterios[0]).nombre}", priorizando la asignación de recursos y el establecimiento de metas concretas.`,
    "Realizar un seguimiento periódico de los indicadores de satisfacción docente para evaluar el impacto de las acciones implementadas.",
    "Socializar los resultados con la comunidad académica (docentes, estudiantes y autoridades) para promover la mejora continua y la toma de decisiones informadas.",
    "Implementar mecanismos de retroalimentación que permitan a los docentes participar activamente en los procesos de mejora institucional."
  ];

  recomendaciones.forEach((rec, idx) => {
    const lines = pdf.splitTextToSize(`${idx + 1}. ${rec}`, pageWidth - 2 * margin - 5);
    y = drawJustifiedText(pdf, `${idx + 1}. ${rec}`, margin + 5, y, pageWidth - 2 * margin - 5);
    y += 5;
  });

  if (data.comparison?.length) {
    safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
    const next = () => {pdf.addPage();safeAddImage(images.portada,0,0,210.1,29);y=45;};
    next();
    pdf.setFont("helvetica","bold");pdf.setFontSize(15);pdf.setTextColor(...COLORES.azulUnemi);
    pdf.text("6. Resultados desagregados",margin,y);y+=10;
    for(const row of data.comparison){
      pdf.setFontSize(11);pdf.setFont("helvetica","bold");
      const heading=pdf.splitTextToSize(row.nombre+" | "+row.nivel,pageWidth-2*margin);
      if(y+heading.length*5+18>pageHeight-20){safeAddImage(images.footer,0,pageHeight-7.9,210.1,7.9);next();}
      pdf.text(heading,margin,y);y+=heading.length*5;
      pdf.setFont("helvetica","normal");pdf.setFontSize(10);
      pdf.text("Respuestas (primer criterio): "+row.muestra+" | Satisfacción: "+row.porcentajeSatisfaccion.toFixed(2)+"%",margin,y);y+=6;
      for(const c of row.criterios){
        const lines=pdf.splitTextToSize(c.nombre+": "+c.valor.toFixed(2)+"%",pageWidth-2*margin);
        if(y+lines.length*4>pageHeight-20){safeAddImage(images.footer,0,pageHeight-7.9,210.1,7.9);next();}
        pdf.text(lines,margin,y);y+=lines.length*4+1;
      }
      y+=7;
    }
  }
  y += 4;
  // Bloque horizontal de validación institucional.
  const qrSize = 29;
  const blockHeight = 37;
  if (y + blockHeight > pageHeight - 18) {
    safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
    pdf.addPage();
    safeAddImage(images.portada, 0, 0, 210.1, 29);
    y = 45;
  }
  pdf.setDrawColor(220, 225, 229);
  pdf.setLineWidth(0.25);
  pdf.line(margin, y, pageWidth - margin, y);
  const qrY = y + 6;
  pdf.addImage(validation.qr, "PNG", margin, qrY, qrSize, qrSize);
  pdf.link(margin, qrY, qrSize, qrSize, { url: validation.url });
  const textX = margin + qrSize + 5;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(...COLORES.azulUnemi);
  pdf.text("Validación institucional", textX, qrY + 5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(65, 75, 85);
  const description = pdf.splitTextToSize("Documento generado por el Sistema de Informes de Satisfacción de la UNEMI.", pageWidth - margin - textX);
  pdf.text(description, textX, qrY + 11);
  const codeY = qrY + 11 + description.length * 4 + 1;
  pdf.text("Código: " + validation.code, textX, codeY);
  pdf.text("Escanee el QR para verificar su autenticidad.", textX, codeY + 5);

  // Footer final
  safeAddImage(images.footer, 0, pageHeight - 7.9, 210.1, 7.9);
  pdf.setFontSize(10);
  pdf.setTextColor(...COLORES.gris);

  // ============================================================
  // GUARDAR PDF
  // ============================================================
  for(let page=2;page<=pdf.getNumberOfPages();page++){pdf.setPage(page);pdf.setFont("helvetica","normal");pdf.setFontSize(10);pdf.setTextColor(...COLORES.gris);pdf.text("Página "+page+" de "+pdf.getNumberOfPages(),pageWidth-margin,pageHeight-12,{align:"right"});}
  return pdf.output("blob");
};
