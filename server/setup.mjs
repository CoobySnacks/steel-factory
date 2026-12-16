// Asks for the private values of the service, checks them, and stores them at Cloudflare.
// Nothing is written to a file or shown on screen. Run it again to change them.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { connect } from 'node:tls'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))

/** Runs wrangler. What it needs to know goes in through its input, never through the command line. */
const wrangler = (args, input) => new Promise((yes, no) => {
  const p = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], { cwd: here, env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', CI: 'true' }, stdio: ['pipe', 'pipe', 'pipe'] })
  let out = '', err = ''
  p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { err += d })
  p.on('error', no)
  p.on('close', code => (code === 0 ? yes(out) : no(new Error((err || out).trim()))))
  p.stdin.end(input ?? '')
})

/** One question. hidden shows a star for each character. */
const ask = (question, hidden = false) => new Promise(done => {
  process.stdout.write(question)
  const { stdin } = process
  let text = ''
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8')
  const onData = chunk => {
    // Some terminals wrap pasted text in these marks.
    for (const c of chunk.replace(/\x1b\[20[01]~/g, '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')) {
      if (c === '\r' || c === '\n') {
        if (!text) continue
        stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); process.stdout.write('\n')
        return done(text.trim())
      }
      if (c === '\u0003') { process.stdout.write('\nStopped. Nothing was saved.\n'); process.exit(1) }
      if (c === '\u007f' || c === '\b') { if (text) { text = text.slice(0, -1); process.stdout.write('\b \b') } }
      else if (c >= ' ') { text += c; process.stdout.write(hidden ? '*' : c) }
    }
  }
  stdin.on('data', onData)
})

const isEmail = s => /^[^\s@<>"(),:;\\[\]]+@[^\s@<>"(),:;\\[\]]+\.[a-z]{2,}$/i.test(s)
async function askEmail(question) {
  for (;;) {
    const v = (await ask(question)).toLowerCase()
    if (v === 'back') return null
    if (isEmail(v)) return v
    console.log('  That does not look like an email address. Try again.')
  }
}

/** Signs in to Gmail and out again. Sends nothing. */
const checkGmail = (user, pass) => new Promise(done => {
  const s = connect({ host: 'smtp.gmail.com', port: 465, servername: 'smtp.gmail.com' })
  const steps = [['220', 'EHLO steel-factory'], ['250', `AUTH PLAIN ${Buffer.from(`\0${user}\0${pass}`).toString('base64')}`], ['235', 'QUIT']]
  let i = 0, buffer = ''
  const end = result => { s.destroy(); done(result) }
  s.setTimeout(20_000, () => end('connection'))
  s.on('error', () => end('connection'))
  s.on('data', d => {
    buffer += d
    const answer = /^(\d{3}) [^\n]*\n/m.exec(buffer)
    if (!answer) return
    buffer = ''
    if (answer[1] !== steps[i][0]) return end(i === 2 ? 'refused' : 'connection')
    s.write(`${steps[i][1]}\r\n`)
    if (++i === steps.length) end('ok')
  })
})

if (!process.stdin.isTTY) { console.log('Run this in a terminal window.'); process.exit(1) }

console.log(`
THE STEEL FACTORY: online saving

Three questions. Type or paste an answer, then press Enter.
Made a mistake? Type the word back and press Enter to start over.
`)
let owner, user, pass
for (;;) {
  owner = await askEmail('\n1 of 3  Your own email, the one YOU will sign in to the app with:\n  > ')
  if (!owner) continue
  user = await askEmail('\n2 of 3  The Gmail address that SENDS the sign-in codes:\n  > ')
  if (!user) continue
  pass = null
  while (!pass) {
    const v = (await ask('\n3 of 3  The 16-letter app password of that Gmail address (shown as stars):\n  > ', true)).replace(/\s/g, '')
    if (v.toLowerCase() === 'back') break
    if (/^[a-z]{16}$/i.test(v)) pass = v
    else console.log('  An app password is exactly 16 letters. It is not your normal Gmail password.\n  Make one at https://myaccount.google.com/apppasswords')
  }
  if (!pass) continue
  console.log('\nChecking it with Gmail. No email is sent.')
  const r = await checkGmail(user, pass)
  if (r !== 'ok') {
    console.log(r === 'refused' ? '  Gmail said no. The address or the app password is wrong, or they belong to different accounts. Starting over.' : '  Could not reach Gmail. Check your internet connection. Starting over.')
    continue
  }
  console.log(`Gmail accepted it.\n\n  You sign in with:  ${owner}\n  Codes come from:   ${user}\n`)
  if (/^y/i.test(await ask('Is this right? Type yes to save it, or no to start over:\n  > '))) break
}
console.log('\nSaving at Cloudflare.')
try {
  const names = await wrangler(['secret', 'list', '--format', 'json']).then(o => JSON.parse(o.slice(o.indexOf('['))).map(x => x.name), e => {
    if (/not found/i.test(e.message)) return [] // the first time there is no service yet
    throw e
  })
  // Made once and never replaced, so codes that are on their way keep working.
  const pepper = names.includes('PEPPER') ? {} : { PEPPER: randomBytes(48).toString('base64url') }
  await wrangler(['secret', 'bulk'], JSON.stringify({ OWNER_EMAIL: owner, GMAIL_USER: user, GMAIL_APP_PASSWORD: pass, ...pepper }))
  console.log('\nALL SAVED. Go back to the chat and say "done".\n')
} catch (e) {
  console.log(`\nCloudflare did not save it. Nothing is lost: tell Claude, and it will read this message.\n${String(e.message).replaceAll(pass, '***').slice(0, 1500)}\n`)
  process.exitCode = 1
}
