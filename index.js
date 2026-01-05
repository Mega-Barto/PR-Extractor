const { Octokit } = require("@octokit/rest");
const PDFDocument = require("pdfkit");
const fs = require("fs");
require("dotenv").config();

// Configuración
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const OWNER = process.env.REPO_OWNER; // Ej: "microsoft"
const REPO = process.env.REPO_NAME;   // Ej: "vscode"
const START_DATE = process.env.START_DATE; // Formato: YYYY-MM-DD
const END_DATE = process.env.END_DATE;     // Formato: YYYY-MM-DD
const OUTPUT_FORMAT = process.env.OUTPUT_FORMAT || "terminal"; // terminal, json, pdf, all

// Validar configuración
if (!GITHUB_TOKEN || !OWNER || !REPO) {
  console.error("❌ Error: Faltan variables de entorno requeridas");
  console.error("Asegúrate de configurar GITHUB_TOKEN, REPO_OWNER y REPO_NAME en el archivo .env");
  process.exit(1);
}

// Inicializar Octokit
const octokit = new Octokit({
  auth: GITHUB_TOKEN,
});

// Función para convertir fecha a objeto Date
function parseDate(dateString) {
  return dateString ? new Date(dateString) : null;
}

// Función para generar PDF
function generatePDF(results, owner, repo, startDate, endDate) {
  const doc = new PDFDocument({ margin: 50 });
  const filename = "pull_requests.pdf";
  
  doc.pipe(fs.createWriteStream(filename));

  // Título
  doc.fontSize(20).font("Helvetica-Bold").text("Pull Requests Report", { align: "center" });
  doc.moveDown();
  doc.fontSize(12).font("Helvetica").text(`Repository: ${owner}/${repo}`, { align: "center" });
  
  if (startDate || endDate) {
    const dateRange = `Date Range: ${startDate ? new Date(startDate).toLocaleDateString() : "Start"} - ${endDate ? new Date(endDate).toLocaleDateString() : "Now"}`;
    doc.text(dateRange, { align: "center" });
  }
  
  doc.moveDown();
  doc.fontSize(10).text(`Generated: ${new Date().toLocaleString()}`, { align: "center" });
  doc.moveDown(2);

  // Resumen estadístico
  const merged = results.filter(pr => pr.merged).length;
  const open = results.filter(pr => pr.estado === "open").length;
  const closed = results.filter(pr => pr.estado === "closed" && !pr.merged).length;

  doc.fontSize(14).font("Helvetica-Bold").text("Summary", { underline: true });
  doc.moveDown(0.5);
  doc.fontSize(11).font("Helvetica");
  doc.text(`Total PRs: ${results.length}`);
  doc.text(`Merged: ${merged}`);
  doc.text(`Open: ${open}`);
  doc.text(`Closed (not merged): ${closed}`);
  doc.moveDown(2);

  // Lista de PRs
  doc.fontSize(14).font("Helvetica-Bold").text("Pull Requests Details", { underline: true });
  doc.moveDown();

  results.forEach((pr, index) => {
    // Verificar si necesitamos una nueva página
    if (doc.y > 700) {
      doc.addPage();
    }

    doc.fontSize(11).font("Helvetica-Bold");
    doc.text(`#${pr.numero} - ${pr.titulo}`, { continued: false });
    
    doc.fontSize(9).font("Helvetica");
    doc.text(`   State: ${pr.estado}${pr.merged ? " (merged)" : ""}`);
    doc.text(`   Author: ${pr.autor}`);
    doc.text(`   Created: ${new Date(pr.fecha_creacion).toLocaleString()}`);
    if (pr.fecha_cierre) {
      doc.text(`   Closed: ${new Date(pr.fecha_cierre).toLocaleString()}`);
    }
    doc.fontSize(8).fillColor("blue").text(`   ${pr.url}`, { link: pr.url });
    doc.fillColor("black");
    doc.moveDown(0.8);
  });

  doc.end();
  return filename;
}

// Función principal para extraer PRs
async function extractPullRequests() {
  try {
    console.log(`\n🔍 Extrayendo Pull Requests de ${OWNER}/${REPO}...\n`);
    
    const startDate = parseDate(START_DATE);
    const endDate = parseDate(END_DATE);
    
    if (START_DATE && !startDate) {
      console.error("❌ Formato de START_DATE inválido. Use YYYY-MM-DD");
      return;
    }
    if (END_DATE && !endDate) {
      console.error("❌ Formato de END_DATE inválido. Use YYYY-MM-DD");
      return;
    }

    let allPRs = [];
    let page = 1;
    let hasMore = true;

    // Obtener PRs paginados
    while (hasMore) {
      const response = await octokit.pulls.list({
        owner: OWNER,
        repo: REPO,
        state: "all", // 'open', 'closed', o 'all'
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

    console.log(`\n✅ Total de PRs obtenidos: ${allPRs.length}`);

    // Filtrar por rango de fechas
    const filteredPRs = allPRs.filter((pr) => {
      const createdAt = new Date(pr.created_at);
      
      if (startDate && createdAt < startDate) return false;
      if (endDate && createdAt > endDate) return false;
      
      return true;
    });

    console.log(`📊 PRs en el rango de fechas: ${filteredPRs.length}\n`);

    // Formatear resultados
    const results = filteredPRs.map((pr) => ({
      numero: pr.number,
      titulo: pr.title,
      estado: pr.state,
      autor: pr.user.login,
      fecha_creacion: pr.created_at,
      fecha_cierre: pr.closed_at,
      url: pr.html_url,
      merged: pr.merged_at ? true : false,
    }));

    // Resumen estadístico
    const merged = results.filter(pr => pr.merged).length;
    const open = results.filter(pr => pr.estado === 'open').length;
    const closed = results.filter(pr => pr.estado === 'closed' && !pr.merged).length;

    // Generar salidas según OUTPUT_FORMAT
    const format = OUTPUT_FORMAT.toLowerCase();

    if (format === "terminal" || format === "all") {
      // Mostrar en terminal
      console.log("═══════════════════════════════════════════════════════════");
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

    if (format === "json" || format === "all") {
      // Guardar en JSON
      const jsonFile = "pull_requests.json";
      fs.writeFileSync(jsonFile, JSON.stringify(results, null, 2), "utf-8");
      console.log(`💾 JSON guardado en: ${jsonFile}`);
    }

    if (format === "pdf" || format === "all") {
      // Generar PDF
      console.log("📄 Generando PDF...");
      const pdfFile = generatePDF(results, OWNER, REPO, START_DATE, END_DATE);
      console.log(`📕 PDF guardado en: ${pdfFile}`);
    }

    if (!["terminal", "json", "pdf", "all"].includes(format)) {
      console.warn(`⚠️  Formato '${OUTPUT_FORMAT}' no reconocido. Opciones: terminal, json, pdf, all`);
      console.log("   Usando formato terminal por defecto...\n");
    }

  } catch (error) {
    console.error("❌ Error al extraer PRs:", error.message);
    if (error.status === 401) {
      console.error("   → Token inválido o sin permisos");
    } else if (error.status === 404) {
      console.error("   → Repositorio no encontrado o sin acceso");
    }
  }
}

// Ejecutar
extractPullRequests();
