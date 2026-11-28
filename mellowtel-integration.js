const { app, BrowserWindow } = require('electron')
const mellowtelModule = require('mellowtel-electron')
const Mellowtel = mellowtelModule.default || mellowtelModule
const setupMellowtelApp = mellowtelModule.setupMellowtelApp

const INTEGRATION_ID = 'intgr-o2Q4k8AqVD'
const PRODUCT_NAME = "MedVoz"
let sdk = null
let supportWindow = null
let introTimer = null

if (typeof setupMellowtelApp === 'function') setupMellowtelApp()

function getSdk() {
  if (!sdk) sdk = new Mellowtel(INTEGRATION_ID, { disableLogs: app.isPackaged })
  return sdk
}

async function startIfAllowed() {
  const mellowtel = getSdk()
  if (mellowtel.getOptInStatus() === true) await mellowtel.init()
}

function supportHtml() {
  const status = getSdk().getOptInStatus() === true
  const counts = getSdk().getRequestCounts()
  const title = status ? 'Participação ativa' : 'Participação desativada'
  const color = status ? '#22c55e' : '#94a3b8'
  const action = status ? 'Gerenciar ou desativar' : 'Quero participar'
  const actionUrl = status ? 'mellowtel://settings' : 'mellowtel://accept'
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Apoiar ${PRODUCT_NAME}</title><style>
  *{box-sizing:border-box}body{margin:0;background:#0a0d14;color:#f4f5f7;font-family:Segoe UI,Arial,sans-serif;padding:28px}.card{background:#151b2a;border:1px solid rgba(255,255,255,.08);border-radius:18px;padding:22px;margin-bottom:16px}h1{font-size:25px;margin:0 0 6px}.sub{color:#94a3b8;margin:0 0 22px}.label{font-size:11px;letter-spacing:1.2px;color:#f59e0b;font-weight:800;text-transform:uppercase}p{color:#cbd5e1;line-height:1.65;font-size:14px}.status{font-size:18px;font-weight:800;color:${color};margin:8px 0 16px}.btn{display:inline-block;background:#f59e0b;color:#111827;text-decoration:none;font-weight:800;padding:13px 18px;border-radius:11px}.muted{font-size:12px;color:#94a3b8}.stats{display:flex;gap:12px}.stat{flex:1;background:#0f172a;border-radius:12px;padding:14px}.num{font-size:22px;font-weight:900}
  </style></head><body><h1>🤝 Apoiar ${PRODUCT_NAME}</h1><p class="sub">Participação voluntária para ajudar a financiar atualizações e suporte.</p>
  <div class="card"><div class="label">Como funciona</div><p>Com sua autorização, o Mellowtel utiliza uma pequena parte da conexão ociosa para acessar páginas públicas solicitadas por empresas parceiras. As requisições usam uma sessão isolada, sem seus cookies, histórico, arquivos ou contas conectadas. Os sites acessados enxergam o IP público desta conexão.</p><p class="muted">Ative somente se você administra esta conexão ou recebeu autorização da empresa. Fica desligado por padrão e pode ser encerrado a qualquer momento.</p></div>
  <div class="card"><div class="label">Estado</div><div class="status">${title}</div><a class="btn" href="${actionUrl}">${action}</a><p class="muted">${status ? 'Obrigado por apoiar o desenvolvimento.' : 'Nada é compartilhado enquanto estiver desativado.'}</p></div>
  <div class="stats"><div class="stat"><div class="muted">Requisições hoje</div><div class="num">${counts.daily || 0}</div></div><div class="stat"><div class="muted">Total processado</div><div class="num">${counts.total || 0}</div></div></div>
  </body></html>`
}

function loadSupportPage() {
  if (!supportWindow || supportWindow.isDestroyed()) return
  supportWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(supportHtml()))
}

function openSupport(parent) {
  if (supportWindow && !supportWindow.isDestroyed()) {
    supportWindow.focus()
    return
  }
  supportWindow = new BrowserWindow({
    width: 620, height: 720, minWidth: 520, minHeight: 620,
    title: `Apoiar ${PRODUCT_NAME}`,
    parent: parent && !parent.isDestroyed() ? parent : undefined,
    modal: false, autoHideMenuBar: true, backgroundColor: '#0a0d14',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  supportWindow.on('closed', () => { supportWindow = null })
  supportWindow.webContents.on('will-navigate', async (event, url) => {
    if (!url.startsWith('mellowtel://')) return
    event.preventDefault()
    const mellowtel = getSdk()
    try {
      if (url === 'mellowtel://accept') {
        if (mellowtel.getOptInStatus() === undefined) {
          await mellowtel.requestConsent(parent || supportWindow, `Apoie as atualizações do ${PRODUCT_NAME} compartilhando uma pequena parte da conexão ociosa.`)
        } else {
          await mellowtel.showConsentSettings(parent || supportWindow)
        }
      } else if (url === 'mellowtel://settings') {
        await mellowtel.showConsentSettings(parent || supportWindow)
      }
      if (mellowtel.getOptInStatus() === true) await mellowtel.init()
      else await mellowtel.shutdown().catch(() => {})
    } finally {
      loadSupportPage()
    }
  })
  loadSupportPage()
}

function injectSupportButton(win) {
  if (!win || win.isDestroyed() || win === supportWindow) return
  const url = win.webContents.getURL()
  if (!url.startsWith('file:') || /licen[cç]a/i.test(url)) return
  win.webContents.executeJavaScript(`
    (() => {
      if (document.getElementById('ghz-mellowtel-support')) return;
      const button = document.createElement('button');
      button.id = 'ghz-mellowtel-support';
      button.type = 'button';
      button.textContent = '🤝 Apoiar';
      button.title = 'Apoiar o desenvolvimento e gerenciar a participação';
      Object.assign(button.style, {
        position:'fixed',left:'16px',bottom:'16px',zIndex:'2147483647',
        border:'1px solid rgba(255,255,255,.18)',borderRadius:'999px',
        background:'#f59e0b',color:'#111827',padding:'10px 15px',
        font:'700 13px Segoe UI,Arial,sans-serif',cursor:'pointer',
        boxShadow:'0 6px 24px rgba(0,0,0,.35)'
      });
      button.addEventListener('click', () => { location.href = 'mellowtel://support'; });
      document.body.appendChild(button);
    })()
  `).catch(() => {})
}

function attachWindow(win) {
  if (!win || win.isDestroyed()) return
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== 'mellowtel://support') return
    event.preventDefault()
    openSupport(win)
  })
  win.webContents.on('did-finish-load', () => {
    injectSupportButton(win)
    clearTimeout(introTimer)
    if (getSdk().getOptInStatus() === undefined && !/licen[cç]a/i.test(win.webContents.getURL())) {
      introTimer = setTimeout(() => openSupport(win), 1400)
    }
  })
  injectSupportButton(win)
}

app.on('browser-window-created', (_event, win) => attachWindow(win))
app.whenReady().then(async () => {
  BrowserWindow.getAllWindows().forEach(attachWindow)
  await startIfAllowed().catch(error => console.warn('[Mellowtel]', error?.message || error))
})
app.on('before-quit', () => {
  clearTimeout(introTimer)
  if (sdk) sdk.shutdown().catch(() => {})
})

module.exports = { openSupport, startIfAllowed }


