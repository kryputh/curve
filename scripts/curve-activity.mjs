import pg from 'pg'
import { execFile } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'

const url = process.env.CURVE_DATABASE_URL
if (!url) {
  console.error('Set CURVE_DATABASE_URL or restore output/production.env.')
  process.exit(1)
}
const once = process.argv.includes('--once')
const clean = value => String(value).replace(/[\p{Cc}\p{Cf}]/gu, ' ')
const seen = new Set()
const toast = `
Add-Type -AssemblyName System.Windows.Forms
$icon = New-Object System.Windows.Forms.NotifyIcon
try {
  $icon.Icon = [System.Drawing.SystemIcons]::Information
  $icon.Visible = $true
  $icon.ShowBalloonTip(6000, 'Curve activity', $env:CURVE_ALERT, 'Info')
  Start-Sleep -Seconds 7
} finally { $icon.Dispose() }`

async function readActivity() {
  const client = new pg.Client({connectionString:url, connectionTimeoutMillis:10000, query_timeout:15000})
  try {
    await client.connect()
    const {rows}=await client.query(`
      SELECT 'signup' AS kind, a.id, a.username, NULL AS name, NULL AS domain, NULL AS created_at
      FROM account_profiles f JOIN accounts a ON a.id=f.account_id
      UNION ALL
      SELECT 'project', p.id, a.username, p.name, p.domain, p.created_at
      FROM projects p LEFT JOIN accounts a ON a.id=p.owner_id
      WHERE NOT p.is_demo
      ORDER BY created_at DESC NULLS LAST, username`)
    return rows
  } finally { await client.end() }
}

let initialized=false
do {
  try {
    const rows=await readActivity()
    const projects=rows.filter(r=>r.kind==='project')
    const users=rows.filter(r=>r.kind==='signup')
    const alerts=[]
    for (const r of rows) {
      const key=r.kind+':'+r.id
      if (initialized && !seen.has(key)) alerts.push(r.kind==='signup'
        ? 'New signup: '+clean(r.username)
        : 'New project: '+clean(r.name)+' by '+clean(r.username??'unknown'))
      seen.add(key)
    }
    const first=!initialized
    initialized=true
    console.log('\nCurve  |  '+new Date().toLocaleString()+'  |  '+users.length+' signups  |  '+projects.length+' projects')
    if (once || alerts.length || first) {
      console.table(projects.map(p=>({Project:clean(p.name),Owner:clean(p.username??'Unknown'),Domain:clean(p.domain),Created:p.created_at.toLocaleDateString()})))
      console.log('Accounts: '+users.map(u=>clean(u.username)).join(', '))
    }
    if (alerts.length) {
      console.log('\x07'+alerts.join('\n'))
      if (process.platform==='win32') execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',toast],
        {windowsHide:true,env:{SystemRoot:process.env.SystemRoot,CURVE_ALERT:alerts.join('\n').slice(0,240)}},
        err=>{if(err)console.warn('Desktop alert unavailable. See updates here.')})
    }
  } catch (err) {
    console.error('Curve activity unavailable.',err.code??'Connection error',once?'':'Retrying in one minute.')
    if(once)process.exitCode=1
  }
  if(!once)await wait(60000)
} while(!once)
