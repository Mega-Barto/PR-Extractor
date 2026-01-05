const { Octokit } = require("@octokit/rest");
const fs = require("fs");
const { generatePDF } = require("./pdfGenerator");

// Función para convertir fecha a objeto Date
function parseDate(dateString) {
  return dateString ? new Date(dateString) : null;
}

// Función para calcular el rango de fechas de un mes específico
function getMonthRange(monthStr) {
  if (!monthStr) {
    throw new Error('El mes es obligatorio. Use formato YYYY-MM (ejemplo: 2025-12)');
  }
  
  const [year, month] = monthStr.split('-').map(Number);
  
  if (!year || !month || month < 1 || month > 12) {
    throw new Error('Formato de mes inválido. Use YYYY-MM (ejemplo: 2025-12)');
  }
  
  // Primer día del mes
  const startDate = new Date(year, month - 1, 1);
  
  // Último día del mes
  const endDate = new Date(year, month, 0, 23, 59, 59, 999);
  
  // Label del mes para mostrar
  const monthLabel = startDate.toLocaleDateString('es-ES', { year: 'numeric', month: 'long' });
  
  return { startDate, endDate, monthLabel };
}

// Función principal para extraer PRs (puede ser llamada desde CLI o Electron)
async function extractPullRequests(config = {}) {
  // Configuración desde parámetros o variables de entorno
  const token = config.token || process.env.GITHUB_TOKEN;
  const owner = config.owner || process.env.REPO_OWNER;
  const repo = config.repo || process.env.REPO_NAME;
  const monthStr = config.month || process.env.MONTH;
  const author = config.author || null;
  const formats = config.formats || (process.env.OUTPUT_FORMAT || "pdf").split(',');

  // Validar configuración
  if (!token || !owner || !repo) {
    throw new Error("Faltan parámetros requeridos: token, owner, repo");
  }
  
  if (!monthStr) {
    throw new Error("El mes es obligatorio. Use formato YYYY-MM (ejemplo: 2025-12)");
  }

  // Inicializar Octokit
  const octokit = new Octokit({ auth: token });

  // Calcular rango del mes
  const { startDate, endDate, monthLabel } = getMonthRange(monthStr);

  let allPRs = [];
  let page = 1;
  let hasMore = true;

  console.log(`🔍 Extrayendo Pull Requests de ${owner}/${repo}...`);
  if (monthLabel) {
    console.log(`📅 Mes seleccionado: ${monthLabel}`);
  }

  // Obtener PRs paginados
  while (hasMore) {
    const response = await octokit.pulls.list({
      owner,
      repo,
      state: "all",
      per_page: 100,
      page: page,
      sort: "created",
      direction: "desc",
    });

    if (response.data.length === 0) {
      hasMore = false;
      break;
    }

    allPRs = allPRs.concat(response.data);
    console.log(`📄 Página ${page}: ${response.data.length} PRs obtenidos`);

    // Si tenemos fecha de inicio y el último PR es anterior, podemos parar
    if (startDate && response.data.length > 0) {
      const lastPRDate = new Date(response.data[response.data.length - 1].created_at);
      if (lastPRDate < startDate) {
        hasMore = false;
      }
    }

    page++;
  }

  console.log(`✅ Total de PRs obtenidos: ${allPRs.length}`);

  // Filtrar por mes y autor
  const filteredPRs = allPRs.filter((pr) => {
    const createdAt = new Date(pr.created_at);
    if (startDate && createdAt < startDate) return false;
    if (endDate && createdAt > endDate) return false;
    if (author && pr.user.login !== author) return false;
    return true;
  });

  console.log(`PRs en ${monthLabel}: ${filteredPRs.length}`);
  if (author) {
    console.log(`Filtrado por autor: ${author}`);
  }

  // Formatear resultados y ordenar por fecha ascendente (más antiguo primero)
  const results = filteredPRs
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .map((pr) => ({
      numero: pr.number,
      titulo: pr.title,
      estado: pr.state,
      autor: pr.user.login,
      fecha_creacion: pr.created_at,
      fecha_cierre: pr.closed_at,
      url: pr.html_url,
      merged: pr.merged_at ? true : false,
      infoAdicional: '' // Campo opcional para información adicional
    }));

  // Resumen estadístico
  const merged = results.filter(pr => pr.merged).length;
  const open = results.filter(pr => pr.estado === 'open').length;
  const closed = results.filter(pr => pr.estado === 'closed' && !pr.merged).length;

  const filesGenerated = [];

  // Generar salidas según formato
  if (formats.includes("terminal") || formats.includes("all")) {
    console.log("\n═══════════════════════════════════════════════════════════");
    results.forEach((pr) => {
      console.log(`\n#${pr.numero} - ${pr.titulo}`);
      console.log(`   Estado: ${pr.estado} ${pr.merged ? "(merged)" : ""}`);
      console.log(`   Autor: ${pr.autor}`);
      console.log(`   Fecha: ${new Date(pr.fecha_creacion).toLocaleDateString()}`);
      console.log(`   URL: ${pr.url}`);
    });
    console.log("\n═══════════════════════════════════════════════════════════");

    console.log(`\n📈 Resumen:`);
    console.log(`   Total: ${results.length} PRs`);
    console.log(`   Mergeados: ${merged}`);
    console.log(`   Abiertos: ${open}`);
    console.log(`   Cerrados (sin merge): ${closed}\n`);
  }

  if (formats.includes("json") || formats.includes("all")) {
    const jsonFile = "pull_requests.json";
    fs.writeFileSync(jsonFile, JSON.stringify(results, null, 2), "utf-8");
    console.log(`💾 JSON guardado en: ${jsonFile}`);
    filesGenerated.push("json");
  }

  if (formats.includes("pdf") || formats.includes("all")) {
    console.log("Generando cuenta de cobro en PDF...");
    const pdfFile = generatePDF(results, config.billingInfo || {}, monthLabel);
    console.log(`PDF guardado en: ${pdfFile}`);
    filesGenerated.push("pdf");
  }

  return {
    results,
    stats: { total: results.length, merged, open, closed },
    files: filesGenerated,
    monthLabel
  };
}

// Exportar para uso en Electron o como módulo
module.exports = { extractPullRequests, generatePDF };

// Si se ejecuta directamente desde CLI
if (require.main === module) {
  require("dotenv").config();

  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  const OWNER = process.env.REPO_OWNER;
  const REPO = process.env.REPO_NAME;

  if (!GITHUB_TOKEN || !OWNER || !REPO) {
    console.error("❌ Error: Faltan variables de entorno requeridas");
    console.error("Asegúrate de configurar GITHUB_TOKEN, REPO_OWNER y REPO_NAME en el archivo .env");
    process.exit(1);
  }

  extractPullRequests()
    .then(() => {
      console.log("\n✨ Proceso completado exitosamente");
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ Error:", error.message);
      if (error.status === 401) {
        console.error("   → Token inválido o sin permisos");
      } else if (error.status === 404) {
        console.error("   → Repositorio no encontrado o sin acceso");
      }
      process.exit(1);
    });
}
