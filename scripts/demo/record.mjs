// Grava a demonstração do README em dois vídeos .webm (site e GitHub Actions).
//
// Somente leitura: o roteiro só navega e faz GET. Qualquer requisição com outro
// método (POST do NPS, rotas de escrita) e qualquer navegação para /admin são
// abortadas pelo guarda abaixo.
//
// Uso (container oficial do Playwright, sem instalar nada no host):
//   mkdir -p /tmp/demo-out
//   docker run --rm --ipc=host -v "$PWD:/repo:ro" -v /tmp/demo-out:/out -w /tmp/demo \
//     mcr.microsoft.com/playwright:v1.65.2-noble \
//     sh -c 'npm init -y >/dev/null && npm i -s playwright@1.65.2 && \
//            cp /repo/scripts/demo/record.mjs . && node record.mjs'
// Depois: scripts/demo/make-gif.sh /tmp/demo-out
//
// Variáveis: SITE_URL (padrão: produção; use http://localhost com `make dev`),
// REPO (dono/repositório no GitHub), OUT_DIR (padrão /out).
import { chromium } from 'playwright'
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'

const SITE = (process.env.SITE_URL ?? 'https://diogoportfolio.opiniaolivre.com').replace(/\/$/, '')
const REPO = process.env.REPO ?? 'DiogoBenicio/backend-portfolio'
const OUT = process.env.OUT_DIR ?? '/out'
const VIEWPORT = { width: 1280, height: 720 }
const pause = (page, ms) => page.waitForTimeout(ms) // ritmo de leitura, depois de o elemento aparecer

mkdirSync(OUT, { recursive: true })
// Vídeos de uma gravação anterior entrariam na concatenação do make-gif.sh.
for (const f of readdirSync(OUT)) if (f.endsWith('.webm')) rmSync(`${OUT}/${f}`)
const browser = await chromium.launch()

async function record(name, script) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: OUT, size: VIEWPORT },
    locale: 'pt-BR',
    colorScheme: 'light',
  })
  // Guarda de somente leitura.
  await context.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(req.method())
    if (!readOnly || url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/auth')) {
      console.warn(`bloqueado: ${req.method()} ${req.url()}`)
      return route.abort('blockedbyclient')
    }
    return route.continue()
  })
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  await script(page)
  const video = page.video()
  await context.close()
  const target = `${OUT}/${name}.webm`
  await video.saveAs(target)
  await video.delete()
  const size = statSync(target).size
  if (size === 0) throw new Error(`${target} vazio`)
  console.log(`${target} (${size} bytes)`)
}

// 1. Site: home, clima com busca, mapa, NPS (só leitura) e observabilidade.
await record('1-site', async (page) => {
  await page.goto(`${SITE}/`, { waitUntil: 'load' })
  await page.locator('h1').first().waitFor()
  await pause(page, 2500)

  await page.goto(`${SITE}/dashboard/weather`, { waitUntil: 'domcontentloaded' })
  const search = page.getByPlaceholder(/Buscar cidade/)
  await search.waitFor()
  await pause(page, 1200)
  await search.click()
  await search.pressSequentially('Uberlândia', { delay: 90 })
  await page.locator('ul li button').first().waitFor({ timeout: 10_000 }).catch(() => {})
  await pause(page, 1800)
  await search.press('Escape')

  await page.goto(`${SITE}/dashboard/map`, { waitUntil: 'domcontentloaded' })
  await page.locator('.leaflet-container').first().waitFor()
  await page.locator('.leaflet-tile-loaded').first().waitFor({ timeout: 15_000 }).catch(() => {})
  await pause(page, 3000)

  await page.goto(`${SITE}/dashboard/nps`, { waitUntil: 'load' })
  await pause(page, 2500)

  await page.goto(`${SITE}/dashboard/ecosystem`, { waitUntil: 'load' })
  await pause(page, 3000)
})

// 2. GitHub Actions: lista de runs do CI e o último run (página pública, sem login).
await record('2-actions', async (page) => {
  const api = await fetch(
    `https://api.github.com/repos/${REPO}/actions/workflows/ci.yml/runs?per_page=1`,
    { headers: { Accept: 'application/vnd.github+json' } },
  )
  const run = api.ok ? (await api.json()).workflow_runs?.[0] : undefined
  if (!run) throw new Error(`nenhum run do CI encontrado em ${REPO} (HTTP ${api.status})`)
  console.log(`último run: ${run.html_url} (${run.status}/${run.conclusion})`)

  await page.goto(`https://github.com/${REPO}/actions/workflows/ci.yml`, { waitUntil: 'domcontentloaded' })
  await page.getByText(run.display_title).first().waitFor().catch(() => {})
  await pause(page, 2500)

  await page.goto(run.html_url, { waitUntil: 'domcontentloaded' })
  await page.getByText(/deploy \(OCI\)|imagem nginx|gateway-api/).first().waitFor().catch(() => {})
  await pause(page, 4000)
})

await browser.close()
