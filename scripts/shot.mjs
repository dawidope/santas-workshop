#!/usr/bin/env node
// Screenshot helper for visual verification.
//   node scripts/shot.mjs <url> <out.png> <W>x<H> [waitMs=3000]
// Launches headless Chrome, drives it over CDP with Node's global WebSocket, waits waitMs of
// real time after navigation and writes a PNG of the viewport. <out.png> is resolved against the
// current directory; the absolute path written is printed.
// Env: CHROME (path to chrome.exe; otherwise Program Files, then %LOCALAPPDATA%, is looked in),
//      SHOT_SCALE (device scale factor, default 1), SHOT_REDUCED=1 (prefers-reduced-motion: reduce).
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const CHROME_EXE = 'Google/Chrome/Application/chrome.exe'
const USAGE = 'Usage: node scripts/shot.mjs <url> <out.png> <W>x<H> [waitMs=3000]'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let chrome = null
let profileDir = null
let ws = null

function cleanup() {
  try { ws?.close() } catch { /* already closed */ }
  if (chrome && chrome.exitCode === null) {
    try {
      if (process.platform === 'win32') {
        // Chrome on Windows leaves helper processes behind unless the whole tree is killed.
        spawnSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' })
      } else {
        chrome.kill('SIGKILL')
      }
    } catch { /* already gone */ }
  }
  if (profileDir) {
    try { rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* temp dir, best effort */ }
  }
}

// CHROME if set (it must exist), else the first chrome.exe found in Program Files, then in %LOCALAPPDATA%.
function findChrome() {
  if (process.env.CHROME) {
    if (!existsSync(process.env.CHROME)) fail(`Chrome not found at "${process.env.CHROME}" (from CHROME).`)
    return process.env.CHROME
  }
  const tried = [
    join(process.env.ProgramFiles || process.env.PROGRAMFILES || 'C:/Program Files', CHROME_EXE),
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, CHROME_EXE) : null,
  ].filter(Boolean)
  const found = tried.find((p) => existsSync(p))
  if (!found) fail(`Chrome not found in:\n  ${tried.join('\n  ')}\nSet the CHROME env variable to chrome.exe.`)
  return found
}

function fail(message) {
  console.error(`shot: ${message}`)
  cleanup()
  process.exit(1)
}

async function findPort(stderrText) {
  const portFile = join(profileDir, 'DevToolsActivePort')
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    if (chrome.exitCode !== null) throw new Error(`Chrome exited early with code ${chrome.exitCode}.\n${stderrText()}`)
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, 'utf8').split(/\r?\n/)[0])
      if (port > 0) return port
    }
    const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(stderrText())
    if (m) return Number(m[1])
    await sleep(100)
  }
  throw new Error(`Chrome did not report a DevTools port within 20 s.\n${stderrText()}`)
}

async function findPageSocket(port) {
  const base = `http://127.0.0.1:${port}`
  const deadline = Date.now() + 10000
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const targets = await (await fetch(`${base}/json/list`)).json()
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page.webSocketDebuggerUrl
      const created = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json()
      if (created.webSocketDebuggerUrl) return created.webSocketDebuggerUrl
    } catch (e) {
      lastError = e
    }
    await sleep(150)
  }
  throw new Error(`No page target on DevTools port ${port}${lastError ? `: ${lastError.message}` : ''}`)
}

function connect(url) {
  return new Promise((ok, bad) => {
    const socket = new WebSocket(url)
    const pending = new Map()
    const listeners = new Map()
    let nextId = 1
    socket.addEventListener('open', () => {
      ok({
        close: () => socket.close(),
        send(method, params = {}, timeoutMs = 30000) {
          const id = nextId++
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              pending.delete(id)
              rej(new Error(`${method} timed out after ${timeoutMs} ms`))
            }, timeoutMs)
            pending.set(id, { res, rej, timer, method })
            socket.send(JSON.stringify({ id, method, params }))
          })
        },
        once(event) {
          return new Promise((res) => listeners.set(event, res))
        },
      })
    })
    socket.addEventListener('error', () => bad(new Error(`Could not open the DevTools socket ${url}`)))
    socket.addEventListener('close', () => {
      for (const { rej, timer, method } of pending.values()) {
        clearTimeout(timer)
        rej(new Error(`DevTools socket closed during ${method}`))
      }
      pending.clear()
    })
    socket.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'))
      if (msg.id && pending.has(msg.id)) {
        const { res, rej, timer, method } = pending.get(msg.id)
        pending.delete(msg.id)
        clearTimeout(timer)
        if (msg.error) rej(new Error(`${method}: ${msg.error.message}`))
        else res(msg.result)
      } else if (msg.method && listeners.has(msg.method)) {
        const res = listeners.get(msg.method)
        listeners.delete(msg.method)
        res(msg.params)
      }
    })
  })
}

async function main() {
  const [url, out, size, waitArg] = process.argv.slice(2)
  if (!url || !out || !size) fail(USAGE)
  const sizeMatch = /^(\d+)x(\d+)$/i.exec(size)
  if (!sizeMatch) fail(`size must look like 1280x800, got "${size}".\n${USAGE}`)
  const width = Number(sizeMatch[1])
  const height = Number(sizeMatch[2])
  const waitMs = waitArg === undefined ? 3000 : Number(waitArg)
  if (!Number.isFinite(waitMs) || waitMs < 0) fail(`waitMs must be a non-negative number, got "${waitArg}".`)
  const scale = Number(process.env.SHOT_SCALE ?? 1)
  if (!(scale > 0)) fail(`SHOT_SCALE must be a positive number, got "${process.env.SHOT_SCALE}".`)
  if (typeof WebSocket !== 'function') fail('this Node has no global WebSocket; use Node 22 or newer.')

  const chromePath = findChrome()

  profileDir = mkdtempSync(join(tmpdir(), 'sw-shot-'))
  let stderr = ''
  chrome = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--hide-scrollbars',
    '--mute-audio',
    `--window-size=${width},${height}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  chrome.stderr.on('data', (d) => { stderr = (stderr + d).slice(-8000) })
  let started = false
  const spawnError = new Promise((_, rej) => chrome.on('error', (e) => rej(new Error(`Chrome at "${chromePath}": ${e.message}`))))
  // Before Chrome is up, the race below reports the error. One that comes later must not be an unhandled rejection.
  spawnError.catch((e) => { if (started) console.error(`shot: warning: ${e.message}`) })

  const port = await Promise.race([findPort(() => stderr), spawnError])
  started = true
  ws = await connect(await findPageSocket(port))

  await ws.send('Page.enable')
  await ws.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
  if (process.env.SHOT_REDUCED === '1') await ws.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const loaded = ws.once('Page.loadEventFired')
  const nav = await ws.send('Page.navigate', { url })
  if (nav.errorText) throw new Error(`Could not open ${url}: ${nav.errorText}`)

  await sleep(waitMs)
  // A page that is still loading after waitMs gets a little grace, then is captured as it is.
  const late = await Promise.race([loaded.then(() => false), sleep(10000).then(() => true)])
  if (late) console.error(`shot: warning: ${url} had not finished loading; capturing anyway.`)

  const shot = await ws.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, 60000)
  const outPath = resolve(process.cwd(), out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, Buffer.from(shot.data, 'base64'))
  console.log(`shot: ${outPath} (${width}x${height}${scale !== 1 ? ` @${scale}x` : ''}, waited ${waitMs} ms)`)
  cleanup()
  process.exit(0)
}

process.on('SIGINT', () => fail('interrupted.'))
main().catch((e) => fail(e?.message ?? String(e)))
