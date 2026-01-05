const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const { extractPullRequests } = require('./prExtractor');
require('dotenv').config();

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    backgroundColor: '#1e1e1e',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true  // Oculta la barra de menú (Alt para mostrarla)
  });

  // Remover completamente el menú
  Menu.setApplicationMenu(null);

  mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));

  // Abrir DevTools en desarrollo (opcional)
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
ipcMain.handle('extract-prs', async (event, config) => {
  try {
    const results = await extractPullRequests(config);
    return { success: true, data: results };
  } catch (error) {
    return { 
      success: false, 
      error: error.message,
      status: error.status 
    };
  }
});

ipcMain.handle('save-config', async (event, config) => {
  // Aquí puedes implementar guardar la configuración en un archivo local
  // Por ahora solo la devolvemos
  return { success: true };
});

ipcMain.handle('open-file', async (event, filename) => {
  const path = require('path');
  const { shell } = require('electron');
  // Si ya es una ruta absoluta, usarla directamente; si no, concatenar con cwd
  const filePath = path.isAbsolute(filename) ? filename : path.join(process.cwd(), filename);
  await shell.openPath(filePath);
  return { success: true };
});

ipcMain.handle('generate-pdf', async (event, data) => {
  try {
    const { dialog } = require('electron');
    const path = require('path');
    
    // Mostrar diálogo para seleccionar ubicación
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar Cuenta de Cobro',
      defaultPath: path.join(require('os').homedir(), 'Downloads', 'cuenta_cobro.pdf'),
      filters: [
        { name: 'PDF', extensions: ['pdf'] }
      ]
    });
    
    // Si el usuario canceló
    if (result.canceled) {
      return { success: false, error: 'Guardado cancelado por el usuario' };
    }
    
    const { generatePDF } = require('./pdfGenerator');
    const filename = generatePDF(data.results, data.billingInfo, data.monthLabel, result.filePath);
    return { success: true, filename };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('get-env-config', async () => {
  const autoFill = process.env.AUTO_FILL_FROM_ENV === 'true';
  
  if (!autoFill) {
    return { autoFill: false };
  }
  
  return {
    autoFill: true,
    token: process.env.GITHUB_TOKEN || '',
    owner: process.env.REPO_OWNER || '',
    repo: process.env.REPO_NAME || '',
    month: process.env.MONTH || '',
    author: process.env.AUTHOR || '',
    cobradorNombre: process.env.COBRADOR_NOMBRE || '',
    cobradorDocumento: process.env.COBRADOR_DOCUMENTO || '',
    clienteNombre: process.env.CLIENTE_NOMBRE || '',
    clienteDocumento: process.env.CLIENTE_DOCUMENTO || '',
    valorTotal: process.env.VALOR_TOTAL || '',
    ciudad: process.env.CIUDAD || '',
    cuentaBancaria: process.env.CUENTA_BANCARIA || '',
    firmaPath: process.env.FIRMA_PATH || ''
  };
});

ipcMain.handle('read-file-as-base64', async (event, filePath) => {
  try {
    const fs = require('fs');
    const path = require('path');
    
    // Resolver ruta relativa al directorio del proyecto
    const absolutePath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
    
    // Verificar que el archivo existe
    if (!fs.existsSync(absolutePath)) {
      return { success: false, error: 'Archivo no encontrado' };
    }
    
    // Leer archivo y convertir a base64
    const fileBuffer = fs.readFileSync(absolutePath);
    const base64 = fileBuffer.toString('base64');
    
    // Detectar tipo MIME basado en extensión
    const ext = path.extname(absolutePath).toLowerCase();
    let mimeType = 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
    else if (ext === '.gif') mimeType = 'image/gif';
    else if (ext === '.bmp') mimeType = 'image/bmp';
    
    return { success: true, data: `data:${mimeType};base64,${base64}` };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('open-external', async (event, url) => {
  try {
    const { shell } = require('electron');
    await shell.openExternal(url);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
