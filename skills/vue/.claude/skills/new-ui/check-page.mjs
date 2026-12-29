#!/usr/bin/env node
// Opens a page of a running App in a headless browser as each development user, and reports what's wrong with it.
//
//   node check-page.mjs /bookings
//   node check-page.mjs /bookings --users employee@email.com,anonymous
//   node check-page.mjs /bookings --users employee@email.com --run steps.mjs
//
//   --users   Emails to sign in with, or anonymous. Default: the users in AGENTS.md and anonymous
//   --run     A module to try the page with: export default async ({ page, user, shot }) => { ... }
//             `page` is a Playwright page, `shot(name)` saves a screenshot. Throw an error to fail
//   --url     The App's local URL. Default: https://localhost:5001
//   --out     Where to save screenshots. Default: a new temporary folder
//   --password  Default: the development users' password in AGENTS.md or Configure.Db.Migrations.cs
//
// Uses Playwright, which is installed in ~/.cache/check-page the first time instead of being added to the project.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs, stripVTControlCharacters } from 'node:util'

const { values: args, positionals: [route] } = parseArgs({
    allowPositionals: true,
    options: { users: { type: 'string' }, run: { type: 'string' }, url: { type: 'string' }, out: { type: 'string' }, password: { type: 'string' } },
})
const fail = message => { console.error(message); process.exit(2) }
if (!route) fail('Usage: node check-page.mjs /page [--users email,anonymous] [--run steps.mjs] [--url https://localhost:5001]')

const base = new URL(args.url ?? 'https://localhost:5001')
if (!/^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(base.hostname)) fail(`Only for Apps running locally, not ${base.hostname}`)
const target = new URL(route, base)
if (target.origin !== base.origin) fail(`${route} isn't a page in ${base.origin}`)

// --- development users -----------------------------------------------------

// This folder and those it's in. The one with the App's projects has the guide that lists its users
const folders = []
for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    folders.push(dir)
    if (dir === path.dirname(dir)) break
}
const read = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
const emailsIn = text => [...new Set([...text.matchAll(/`([^`\s@]+@[^`\s@]+\.[a-z]+)`/g)].map(x => x[1]))]
const root = folders.find(x => emailsIn(read(path.join(x, 'AGENTS.md'))).length) ?? process.cwd()
const guideText = read(path.join(root, 'AGENTS.md'))
const users = args.users?.split(',').map(x => x.trim()).filter(Boolean) ?? [...emailsIn(guideText), 'anonymous']

function findPassword() {
    const inGuide = guideText.match(/password[^\n`]*`([^`\s]+)`/i)?.[1]
    if (inGuide) return inGuide
    for (const dir of fs.readdirSync(root)) {
        const found = read(path.join(root, dir, 'Configure.Db.Migrations.cs')).match(/EnsureUserAsync\([^,\n]+,\s*"([^"]+)"/)?.[1]
        if (found) return found
    }
}
const password = args.password ?? findPassword()
if (!password && users.some(x => x !== 'anonymous')) fail("Couldn't find the development users' password, use --password")

// --- browser ---------------------------------------------------------------

function loadPlaywright() {
    const cache = path.join(os.homedir(), '.cache', 'check-page')
    const load = () => createRequire(path.join(cache, 'package.json'))('playwright-core')
    try { return { cache, playwright: load() } } catch { /* not installed */ }
    console.log(`Installing Playwright in ${cache}`)
    fs.mkdirSync(cache, { recursive: true })
    fs.writeFileSync(path.join(cache, 'package.json'), '{"private":true}')
    execFileSync('npm', ['install', 'playwright-core', '--no-audit', '--no-fund', '--silent'], { cwd: cache, stdio: 'inherit', shell: process.platform === 'win32' })
    return { cache, playwright: load() }
}

async function launch() {
    const { cache, playwright: { chromium } } = loadPlaywright()
    for (const channel of ['chrome', 'msedge', undefined])
        try { return await chromium.launch({ channel }) } catch { /* not installed */ }
    console.log('Installing a browser for Playwright')
    execFileSync(process.execPath, [path.join(cache, 'node_modules/playwright-core/cli.js'), 'install', 'chromium-headless-shell'], { stdio: 'inherit' })
    return await chromium.launch()
}

// --- check -----------------------------------------------------------------

const steps = args.run ? (await import(pathToFileURL(path.resolve(args.run)))).default : null
const out = args.out ? path.resolve(args.out) : fs.mkdtempSync(path.join(os.tmpdir(), 'check-page-'))
fs.mkdirSync(out, { recursive: true })
const short = s => stripVTControlCharacters(s).replace(/\s+/g, ' ').trim().slice(0, 300)
const pathOf = url => { const x = new URL(url); return x.origin === base.origin ? x.pathname + x.search : url }

async function open(browser, user, { width = 1280, height = 900, theme = 'light', name }) {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height }, colorScheme: theme })
    context.setDefaultTimeout(15_000)
    await context.addInitScript(x => { try { localStorage.setItem('color-scheme', x) } catch {} }, theme)
    const problems = new Set()
    if (user !== 'anonymous') {
        const response = await context.request.post(new URL('/api/Authenticate', base).href, { data: { provider: 'credentials', userName: user, password } })
        if (!response.ok()) throw new Error(`Couldn't sign in as ${user}: ${response.status()} ${short(await response.text())}`)
    }
    const page = await context.newPage()
    const pending = []
    page.on('pageerror', e => problems.add(`Error: ${short(e.message)}`))
    page.on('console', m => {
        // failed requests are reported with their response below
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.add(`Console: ${short(m.text())}`)
    })
    page.on('requestfailed', r => {
        const reason = r.failure()?.errorText
        if (reason !== 'net::ERR_ABORTED') problems.add(`Request: ${r.method()} ${pathOf(r.url())} ${reason}`)
    })
    page.on('response', r => {
        if (r.status() < 400) return
        const url = pathOf(r.url())
        // how Apps find out that no one's signed in
        if (user === 'anonymous' && r.status() === 401 && /^\/(api\/Authenticate|auth)\b/i.test(url)) return
        pending.push(r.text().catch(() => '').then(body => {
            let message = ''
            try { const status = JSON.parse(body).responseStatus; message = `${status.errorCode}: ${status.message}` } catch { /* not an API error */ }
            problems.add(`Request: ${r.request().method()} ${url} returned ${r.status()} ${short(message)}`.trim())
        }))
    })
    const settle = async () => {
        await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
        await page.waitForTimeout(500) // for animations
        await Promise.all(pending)
    }
    const shots = []
    const shot = async label => {
        const file = path.join(out, `${name}${label ? '-' + label : ''}.png`)
        await page.screenshot({ path: file, fullPage: true })
        shots.push(file)
    }
    try {
        // the first request of a page can be slow while it's compiled
        await page.goto(target.href, { timeout: 60_000 })
    } catch (e) {
        await context.close()
        throw new Error(/ERR_CONNECTION_REFUSED/.test(e.message) ? `Nothing is running at ${base.origin}` : short(e.message))
    }
    await settle()
    return { context, page, problems, shot, shots, settle }
}

const nameOf = user => user.replace(/@.*/, '')
const browser = await launch()
let failed = false

async function check(user) {
    const lines = []
    const { context, page, problems, shot, shots, settle } = await open(browser, user, { name: nameOf(user) })
    const openedPage = new URL(page.url()).pathname.replace(/\/$/, '') === target.pathname.replace(/\/$/, '')
    await shot()
    if (!openedPage) lines.push(`Redirected to ${pathOf(page.url())}`)
    const heading = await page.locator('h1, h2').first().innerText({ timeout: 1_000 }).catch(() => '')
    if (heading) lines.push(`Heading: ${short(heading)}`)
    if (steps) {
        try {
            await steps({ page, user, shot })
            await settle()
            lines.push('Steps passed')
        } catch (e) {
            await shot('failed')
            problems.add(`Steps failed: ${short(e.message)}`)
        }
    }
    await context.close()
    return { user, openedPage, lines, problems, shots }
}

/** Dark mode and small screens, as one user who can open the page */
async function checkLayouts(user) {
    const variants = [{ label: 'dark', theme: 'dark' }, { label: 'mobile', width: 390, height: 844 }]
    return Promise.all(variants.map(async ({ label, ...options }) => {
        const { context, page, problems, shots, shot } = await open(browser, user, { ...options, name: `${nameOf(user)}-${label}` })
        await shot()
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        if (extra > 1) problems.add(`The page is ${extra}px wider than the screen`)
        await context.close()
        return { label, problems, shots }
    }))
}

function report(title, lines, problems, shots) {
    console.log(`\n${title}`)
    for (const x of lines) console.log(`  ${x}`)
    for (const x of problems) console.log(`  PROBLEM ${x}`)
    for (const x of shots) console.log(`  ${x}`)
    if (problems.size) failed = true
}

try {
    const results = await Promise.all(users.map(check))
    for (const x of results) report(x.user, x.lines, x.problems, x.shots)
    const user = results.find(x => x.openedPage && x.user !== 'anonymous') ?? results.find(x => x.openedPage)
    if (user) for (const x of await checkLayouts(user.user)) report(`${user.user}, ${x.label}`, [], x.problems, x.shots)
    console.log(failed ? '\nFound problems. Look at the screenshots too' : '\nNo errors found. Look at the screenshots to check how it looks')
} catch (e) {
    console.error(e.message)
    failed = true
}
await browser.close()
process.exit(failed ? 1 : 0)
