// A stand-in for Supabase in tests: a signed-in admin of one hospital, a few seeded rows, and an empty answer for
// everything else, so every screen can be opened and checked without a real database.
const fs = require('fs')
const path = require('path')

const HOSPITAL_ID = '11111111-1111-4111-8111-111111111111'
const USER = { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'admin@hospital.test', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: {} }

function projectRef() {
  const env = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8')
  const url = (env.match(/^VITE_SUPABASE_URL=(.*)$/m) || [])[1] || ''
  return new URL(url.trim()).hostname.split('.')[0]
}

function fakeJwt() {
  const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, email: USER.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`
}

const BASE_TABLES = () => ({
  hospital_users: [{ user_id: USER.id, hospital_id: HOSPITAL_ID, role: 'admin', active: true, is_primary: true, hospitals: { name: 'Kijani Mission Hospital' } }],
  hospitals: [{ id: HOSPITAL_ID, name: 'Kijani Mission Hospital', owner_email: USER.email, status: 'Active' }],
  hospital_settings: [{ hospital_id: HOSPITAL_ID, branding_config: {}, user_security_config: {} }],
  staff: [{ id: 's1', hospital_id: HOSPITAL_ID, email: USER.email, full_name: 'Amina Otieno', role: 'admin', status: 'Active', department: 'Administration' }],
  departments: ['Outpatient', 'Laboratory', 'Pharmacy', 'Maternity', 'Radiology'].map((name, i) => ({ id: `d${i}`, hospital_id: HOSPITAL_ID, name, active: true })),
})

class MockSupabase {
  constructor() { this.tables = BASE_TABLES(); this.rpcs = {}; this.functions = {} }
  seed(table, rows) { this.tables[table] = rows }
  async install(page, { signedIn = true } = {}) {
    const ref = projectRef()
    if (signedIn) {
      const session = { access_token: fakeJwt(), refresh_token: 'refresh', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: USER }
      await page.addInitScript(([key, value, uid]) => {
        localStorage.setItem(key, value)
        // The first-sign-in quick start counts as seen, so it does not cover the screens under test.
        const getItem = Storage.prototype.getItem
        Storage.prototype.getItem = function (k) { return String(k).startsWith(`rc-quickstart-seen:${uid}:`) ? 'test' : getItem.call(this, k) }
      }, [`sb-${ref}-auth-token`, JSON.stringify(session), USER.id])
    }
    const json = (route, status, body, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', ...headers }, body: JSON.stringify(body) })
    await page.route(`https://${ref}.supabase.co/**`, async route => {
      const request = route.request()
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      const url = new URL(request.url())
      const p = url.pathname
      if (p.startsWith('/auth/v1/user')) return json(route, 200, USER)
      if (p.startsWith('/auth/v1/')) return json(route, 200, {})
      if (p.startsWith('/functions/v1/')) {
        const handler = this.functions[p.slice('/functions/v1/'.length)]
        return json(route, 200, handler ? await handler(request.postDataJSON()) : {})
      }
      if (p.startsWith('/rest/v1/rpc/')) {
        const handler = this.rpcs[p.slice('/rest/v1/rpc/'.length)]
        return json(route, 200, handler ? await handler(request.postDataJSON() || {}) : null)
      }
      if (p.startsWith('/rest/v1/')) {
        const table = p.slice('/rest/v1/'.length)
        const method = request.method()
        let rows = this.tables[table] || []
        if (method === 'GET' || method === 'HEAD') {
          for (const [key, value] of url.searchParams) {
            if (['select', 'order', 'limit', 'offset', 'or', 'and'].includes(key)) continue
            const m = value.match(/^eq\.(.*)$/)
            if (m) rows = rows.filter(r => r[key] === undefined || String(r[key]) === m[1])
          }
          const wantsObject = (request.headers()['accept'] || '').includes('vnd.pgrst.object')
          const headers = { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` }
          if (wantsObject) return rows.length ? json(route, 200, rows[0], headers) : json(route, 406, { code: 'PGRST116', message: 'No rows' })
          return json(route, 200, rows, headers)
        }
        const body = request.postDataJSON()
        // An update changes the seeded rows it matches (eq filters only), so a reload sees it.
        if (method === 'PATCH' && body && !Array.isArray(body)) {
          let hits = rows
          for (const [key, value] of url.searchParams) {
            const m = value.match(/^eq\.(.*)$/)
            if (m) hits = hits.filter(r => String(r[key]) === m[1])
          }
          hits.forEach(row => Object.assign(row, body))
          return json(route, 200, hits)
        }
        return json(route, method === 'POST' ? 201 : 200, Array.isArray(body) ? body : body ? [body] : [])
      }
      return json(route, 200, {})
    })
    await page.route(/(googleapis|gstatic|cloudflare)\./, route => route.fulfill({ status: 204, body: '' }))
  }
}

module.exports = { MockSupabase, HOSPITAL_ID, USER }
