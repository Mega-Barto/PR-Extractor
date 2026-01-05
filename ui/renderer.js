// UI Elements
const configForm = document.getElementById('configForm');
const extractBtn = document.getElementById('extractBtn');
const resultsSection = document.getElementById('resultsSection');
const errorSection = document.getElementById('errorSection');
const statsGrid = document.getElementById('statsGrid');
const prList = document.getElementById('prList');
const errorMessage = document.getElementById('errorMessage');

// Estado global de PRs
let currentPRs = [];
let customItems = [];

// Mapeo de campos de configuración
const CONFIG_FIELD_MAPPING = {
  token: 'token',
  owner: 'owner',
  repo: 'repo',
  month: 'month',
  author: 'author',
  cobradorNombre: 'cobradorNombre',
  cobradorDocumento: 'cobradorDocumento',
  clienteNombre: 'clienteNombre',
  clienteDocumento: 'clienteDocumento',
  valorTotal: 'valorTotal',
  ciudad: 'ciudad',
  cuentaBancaria: 'cuentaBancaria'
};

// Cargar configuración del .env
async function loadEnvConfig() {
  try {
    const config = await window.electronAPI.getEnvConfig();
    
    // Verificar si el autocompletado está habilitado
    if (!config.autoFill) {
      return;
    }
    
    // Iterar sobre el mapeo y llenar campos
    Object.entries(CONFIG_FIELD_MAPPING).forEach(([configKey, fieldId]) => {
      const element = document.getElementById(fieldId);
      if (element && config[configKey]) {
        element.value = config[configKey];
      }
    });
    
    // Cargar imagen de firma si existe la ruta
    if (config.firmaPath) {
      const response = await window.electronAPI.readFileAsBase64(config.firmaPath);
      if (response.success) {
        // Crear un objeto File simulado para el input file
        const firmaInput = document.getElementById('firmaImagen');
        if (firmaInput) {
          // Deshabilitar el input ya que la imagen se carga desde .env
          firmaInput.disabled = true;
          firmaInput.style.opacity = '0.6';
          firmaInput.style.cursor = 'not-allowed';
          
          // Mostrar mensaje de que la imagen se cargó desde .env
          const parentDiv = firmaInput.parentElement;
          let infoSpan = parentDiv.querySelector('.firma-loaded-info');
          if (!infoSpan) {
            infoSpan = document.createElement('small');
            infoSpan.className = 'form-hint firma-loaded-info';
            infoSpan.style.color = 'var(--success)';
            infoSpan.style.fontWeight = '500';
            parentDiv.appendChild(infoSpan);
          }
          infoSpan.textContent = `✓ Imagen cargada automáticamente desde .env: ${config.firmaPath.split('\\').pop()}`;
          
          // Guardar el base64 en un atributo data para usarlo después
          firmaInput.setAttribute('data-firma-base64', response.data);
        }
      }
    }
  } catch (error) {
    console.error('Error cargando configuración:', error);
  }
}

// Inicializar al cargar la página
window.addEventListener('DOMContentLoaded', () => {
  loadEnvConfig();
  setupCustomItemsHandlers();
});

// Configurar handlers para items personalizados
function setupCustomItemsHandlers() {
  const btnAdd = document.getElementById('btnAddCustomItemDirect');
  const input = document.getElementById('customItemInput');
  
  if (btnAdd && input) {
    btnAdd.addEventListener('click', () => {
      const text = input.value.trim();
      if (text) {
        customItems.push(text);
        input.value = '';
        renderCustomItemsList();
      }
    });
    
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        btnAdd.click();
      }
    });
  }
}

// Renderizar lista de items personalizados
function renderCustomItemsList() {
  const container = document.getElementById('customItemsList');
  if (!container) return;
  
  if (customItems.length === 0) {
    container.innerHTML = '<div class="custom-item-empty">No hay items personalizados aún</div>';
    return;
  }
  
  container.innerHTML = customItems.map((item, index) => `
    <div class="custom-item">
      <span class="custom-item-text">${escapeHtml(item)}</span>
      <button class="btn-icon btn-danger" data-custom-index="${index}" title="Eliminar">
        <i data-feather="x"></i>
      </button>
    </div>
  `).join('');
  
  feather.replace();
  
  // Agregar event listeners para eliminar
  container.querySelectorAll('.btn-icon[data-custom-index]').forEach(btn => {
    btn.addEventListener('click', () => {
      const index = parseInt(btn.getAttribute('data-custom-index'));
      customItems.splice(index, 1);
      renderCustomItemsList();
    });
  });
}

// Toggle password visibility
function togglePassword() {
  const tokenInput = document.getElementById('token');
  const icon = document.getElementById('toggleIcon');
  
  if (tokenInput.type === 'password') {
    tokenInput.type = 'text';
    icon.setAttribute('data-feather', 'eye-off');
  } else {
    tokenInput.type = 'password';
    icon.setAttribute('data-feather', 'eye');
  }
  feather.replace();
}

// Toggle collapsible section
function toggleCollapsible(button) {
  const content = button.nextElementSibling;
  const chevron = button.querySelector('.icon-chevron');
  
  button.classList.toggle('active');
  
  if (content.style.maxHeight) {
    content.style.maxHeight = null;
    chevron.setAttribute('data-feather', 'chevron-down');
  } else {
    content.style.maxHeight = content.scrollHeight + 'px';
    chevron.setAttribute('data-feather', 'chevron-up');
  }
  
  feather.replace();
}

// Formatear valor a formato de dinero
function formatCurrency(value) {
  // Remover todo excepto números
  const numbers = value.replace(/\D/g, '');
  
  if (!numbers) return '';
  
  // Convertir a número y formatear con separadores de miles
  const num = parseInt(numbers);
  return '$' + num.toLocaleString('es-CO');
}

// Normalizar valor a formato estándar para el PDF
function normalizeValue(value) {
  // Extraer solo números
  const numbers = value.replace(/\D/g, '');
  if (!numbers) return '$0';
  
  const num = parseInt(numbers);
  return '$' + num.toLocaleString('es-CO');
}

// Clear results
function clearResults() {
  resultsSection.style.display = 'none';
  statsGrid.innerHTML = '';
  prList.innerHTML = '';
  currentPRs = [];
}

// Show toast notification
function showToast(message, type = 'success', action = null) {
  const toastContainer = document.getElementById('toastContainer');
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const content = document.createElement('div');
  content.className = 'toast-content';
  
  const icon = type === 'success' ? 'check-circle' : 'alert-circle';
  content.innerHTML = `
    <i data-feather="${icon}" class="icon-inline"></i>
    <span>${message}</span>
  `;
  
  toast.appendChild(content);
  
  // Agregar botón de acción si existe
  if (action) {
    const actionBtn = document.createElement('button');
    actionBtn.className = 'toast-action-btn';
    actionBtn.innerHTML = `<i data-feather="${action.icon}"></i> ${action.text}`;
    actionBtn.onclick = action.callback;
    toast.appendChild(actionBtn);
  }
  
  // Botón de cerrar
  const closeBtn = document.createElement('button');
  closeBtn.className = 'toast-close';
  closeBtn.innerHTML = '<i data-feather="x"></i>';
  closeBtn.onclick = () => removeToast(toast);
  toast.appendChild(closeBtn);
  
  toastContainer.appendChild(toast);
  feather.replace();
  
  // Mostrar con animación
  setTimeout(() => toast.classList.add('show'), 10);
  
  // Auto-cerrar después de 10 segundos si no hay acción
  if (!action) {
    setTimeout(() => removeToast(toast), 10000);
  }
}

function removeToast(toast) {
  toast.classList.remove('show');
  setTimeout(() => toast.remove(), 300);
}

// Clear error
function clearError() {
  errorSection.style.display = 'none';
}

// Show error
function showError(message) {
  errorMessage.textContent = message;
  errorSection.style.display = 'block';
  resultsSection.style.display = 'none';
  
  // Scroll to error
  errorSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Show loading state
function setLoading(isLoading) {
  const btnText = extractBtn.querySelector('.btn-text');
  const loader = extractBtn.querySelector('.loader');
  
  if (isLoading) {
    extractBtn.disabled = true;
    btnText.textContent = 'Extrayendo...';
    loader.style.display = 'inline-block';
  } else {
    extractBtn.disabled = false;
    btnText.textContent = 'Extraer Pull Requests';
    loader.style.display = 'none';
  }
}

// Render statistics
function renderStats(results) {
  const merged = results.filter(pr => pr.merged).length;
  const open = results.filter(pr => pr.estado === 'open').length;
  const closed = results.filter(pr => pr.estado === 'closed' && !pr.merged).length;

  statsGrid.innerHTML = `
    <div class="stat-card">
      <div class="stat-value">${results.length}</div>
      <div class="stat-label">Total PRs</div>
    </div>
    <div class="stat-card success">
      <div class="stat-value">${merged}</div>
      <div class="stat-label">Mergeados</div>
    </div>
    <div class="stat-card warning">
      <div class="stat-value">${open}</div>
      <div class="stat-label">Abiertos</div>
    </div>
    <div class="stat-card danger">
      <div class="stat-value">${closed}</div>
      <div class="stat-label">Cerrados</div>
    </div>
  `;
}

// Render PR list
function renderPRList(results) {

  const itemsHtml = results.map((pr, index) => {
    const statusClass = pr.merged ? 'merged' : pr.estado;
    const badgeClass = pr.merged ? 'merged' : pr.estado;
    const badgeText = pr.merged ? 'Merged' : pr.estado;
    const isCustom = pr.isCustom || false;
    
    return `
      <div class="pr-item ${statusClass}" data-index="${index}">
        <div class="pr-header">
          <div class="pr-title">${escapeHtml(pr.titulo)}</div>
          <div style="display: flex; align-items: center; gap: 8px;">
            ${!isCustom ? `<div class="pr-number">#${pr.numero}</div>` : ''}
            <button class="btn-icon btn-danger btn-remove-item" data-index="${index}" title="Eliminar">
              <i data-feather="x"></i>
            </button>
          </div>
        </div>
        ${!isCustom ? `
        <div class="pr-meta">
          <span class="pr-badge ${badgeClass}">${badgeText}</span>
          <span><i data-feather="user" class="icon-inline"></i> ${escapeHtml(pr.autor)}</span>
          <span><i data-feather="calendar" class="icon-inline"></i> ${new Date(pr.fecha_creacion).toLocaleDateString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })}</span>
          ${pr.fecha_cierre ? `<span><i data-feather="lock" class="icon-inline"></i> ${new Date(pr.fecha_cierre).toLocaleDateString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })}</span>` : ''}
        </div>
        <a href="#" class="pr-link" data-url="${pr.url}">
          <i data-feather="external-link" class="icon-inline"></i> Ver en GitHub
        </a>
        ` : ''}
        <div class="pr-additional-info">
          <label class="label-small">Información adicional (opcional):</label>
          <input type="text" class="input-additional" data-index="${index}" 
                 value="${escapeHtml(pr.infoAdicional || '')}" 
                 placeholder="Añadir detalles sobre este item...">
        </div>
      </div>
    `;
  }).join('');

  prList.innerHTML = itemsHtml;
  
  // Inicializar iconos de Feather
  feather.replace();
  
  // Configurar event listeners para elementos dinámicos
  setupDynamicEventListeners();
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Configurar event listeners para elementos dinámicos
function setupDynamicEventListeners() {
  // Botón agregar item personalizado
  const btnAddCustom = document.getElementById('btnAddCustomItem');
  if (btnAddCustom) {
    btnAddCustom.addEventListener('click', addCustomItem);
  }
  
  // Botones de eliminar
  document.querySelectorAll('.btn-remove-item').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const index = parseInt(btn.getAttribute('data-index'));
      removePRItem(index);
    });
  });
  
  // Inputs de información adicional
  document.querySelectorAll('.input-additional').forEach(input => {
    input.addEventListener('input', (e) => {
      const index = parseInt(input.getAttribute('data-index'));
      updatePRAdditionalInfo(index, input.value);
    });
  });
  
  // Enlaces externos
  document.querySelectorAll('.pr-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const url = link.getAttribute('data-url');
      if (url) {
        window.electronAPI.openExternal(url);
      }
    });
  });
}

// Open file
async function openFile(filename) {
  await window.electronAPI.openFile(filename);
}

// Update PR additional info
function updatePRAdditionalInfo(index, value) {
  if (currentPRs[index]) {
    currentPRs[index].infoAdicional = value;
  }
}

// Remove PR item
function removePRItem(index) {
  currentPRs.splice(index, 1);
  renderStats(currentPRs);
  renderPRList(currentPRs);
}

// Add custom item
function addCustomItem() {
  const titulo = prompt('Ingrese el texto del item:');
  if (titulo && titulo.trim()) {
    currentPRs.push({
      numero: 0,
      titulo: titulo.trim(),
      isCustom: true,
      infoAdicional: ''
    });
    
    // Mostrar sección de resultados si está oculta
    const resultsSection = document.getElementById('resultsSection');
    if (resultsSection.style.display === 'none') {
      resultsSection.style.display = 'block';
    }
    
    renderStats(currentPRs);
    renderPRList(currentPRs);
  }
}

// Read file as base64
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Generate PDF with current PRs
async function generatePDFWithCurrentPRs() {
  // Combinar PRs extraídos con items personalizados
  const allItems = [
    ...currentPRs,
    ...customItems.map(text => ({
      numero: 0,
      titulo: text,
      isCustom: true,
      infoAdicional: ''
    }))
  ];
  
  if (allItems.length === 0) {
    showToast('No hay items para generar el PDF', 'error');
    return;
  }

  // Obtener datos de facturación del formulario
  const formData = new FormData(configForm);
  
  // Leer imagen de firma: primero del .env, luego del input
  let firmaBase64 = null;
  const firmaInput = document.getElementById('firmaImagen');
  const firmaFromEnv = firmaInput ? firmaInput.getAttribute('data-firma-base64') : null;
  
  if (firmaFromEnv) {
    firmaBase64 = firmaFromEnv;
  } else {
    const firmaFile = formData.get('firmaImagen');
    if (firmaFile && firmaFile.size > 0) {
      firmaBase64 = await readFileAsBase64(firmaFile);
    }
  }
  
  const billingInfo = {
    cobradorNombre: formData.get('cobradorNombre'),
    cobradorDocumento: formData.get('cobradorDocumento'),
    clienteNombre: formData.get('clienteNombre'),
    clienteDocumento: formData.get('clienteDocumento'),
    valorTotal: normalizeValue(formData.get('valorTotal')),
    ciudad: formData.get('ciudad'),
    cuentaBancaria: formData.get('cuentaBancaria'),
    firmaBase64: firmaBase64
  };

  // Obtener mes
  const month = formData.get('month');
  let monthLabel = 'Servicios prestados';
  if (month) {
    const [year, monthNum] = month.split('-').map(Number);
    const date = new Date(year, monthNum - 1, 1);
    monthLabel = date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long' });
  }

  try {
    const response = await window.electronAPI.generatePDF({
      results: allItems,
      billingInfo,
      monthLabel
    });

    if (response.success) {
      const fileName = response.filename.split('\\').pop().split('/').pop();
      showToast('Cuenta de cobro generada exitosamente', 'success', {
        text: 'Abrir PDF',
        icon: 'file',
        callback: () => openFile(response.filename)
      });
    } else {
      if (response.error !== 'Guardado cancelado por el usuario') {
        showToast('Error al generar PDF: ' + response.error, 'error');
      }
    }
  } catch (error) {
    showToast('Error inesperado: ' + error.message, 'error');
  }
}

// Form submission
configForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  // Clear previous results and errors
  clearResults();
  clearError();
  setLoading(true);

  // Get form data
  const formData = new FormData(configForm);
  
  // Leer imagen de firma: primero del .env, luego del input
  let firmaBase64 = null;
  const firmaInput = document.getElementById('firmaImagen');
  const firmaFromEnv = firmaInput ? firmaInput.getAttribute('data-firma-base64') : null;
  
  if (firmaFromEnv) {
    firmaBase64 = firmaFromEnv;
  } else {
    const firmaFile = formData.get('firmaImagen');
    if (firmaFile && firmaFile.size > 0) {
      firmaBase64 = await readFileAsBase64(firmaFile);
    }
  }
  
  const config = {
    token: formData.get('token'),
    owner: formData.get('owner'),
    repo: formData.get('repo'),
    month: formData.get('month') || null,
    author: formData.get('author') || null,
    formats: ['pdf'],  // Siempre generar PDF
    billingInfo: {
      cobradorNombre: formData.get('cobradorNombre'),
      cobradorDocumento: formData.get('cobradorDocumento'),
      clienteNombre: formData.get('clienteNombre'),
      clienteDocumento: formData.get('clienteDocumento'),
      valorTotal: normalizeValue(formData.get('valorTotal')),
      ciudad: formData.get('ciudad'),
      cuentaBancaria: formData.get('cuentaBancaria'),
      firmaBase64: firmaBase64
    }
  };

  try {
    // Call Electron API
    const response = await window.electronAPI.extractPRs(config);
    
    if (response.success) {
      const { results, files } = response.data;
      
      // Guardar resultados en estado global
      currentPRs = results;
      
      // Show results
      resultsSection.style.display = 'block';
      renderStats(currentPRs);
      renderPRList(currentPRs);
      
      // Scroll to results
      resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      // Show error
      let errorMsg = `Error: ${response.error}`;
      
      if (response.status === 401) {
        errorMsg += '\n\n💡 Sugerencia: Verifica que tu token sea válido y tenga los permisos necesarios.';
      } else if (response.status === 404) {
        errorMsg += '\n\n💡 Sugerencia: Verifica el nombre del repositorio y que tengas acceso a él.';
      }
      
      showError(errorMsg);
    }
  } catch (error) {
    showError(`Error inesperado: ${error.message}`);
  } finally {
    setLoading(false);
  }
});

// Load saved config on startup (optional)
window.addEventListener('DOMContentLoaded', () => {
  // Establecer mes anterior por defecto
  const monthInput = document.getElementById('month');
  if (monthInput) {
    const now = new Date();
    // Restar un mes
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const year = previousMonth.getFullYear();
    const month = String(previousMonth.getMonth() + 1).padStart(2, '0');
    monthInput.value = `${year}-${month}`;
  }
  
  // Configurar formateo automático del valor total
  const valorTotalInput = document.getElementById('valorTotal');
  if (valorTotalInput) {
    valorTotalInput.addEventListener('input', (e) => {
      const cursorPosition = e.target.selectionStart;
      const oldValue = e.target.value;
      const formatted = formatCurrency(oldValue);
      
      if (formatted !== oldValue) {
        e.target.value = formatted;
        // Intentar mantener el cursor en una posición razonable
        const newPosition = Math.min(cursorPosition + (formatted.length - oldValue.length), formatted.length);
        e.target.setSelectionRange(newPosition, newPosition);
      }
    });
    
    // Formatear al perder el foco
    valorTotalInput.addEventListener('blur', (e) => {
      if (e.target.value) {
        e.target.value = formatCurrency(e.target.value);
      }
    });
  }
  
  console.log('PR Extractor initialized');
});
