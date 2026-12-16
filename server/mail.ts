import { connect } from 'cloudflare:sockets'

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

/** Sends a sign-in code through a Gmail account, with an app password made for this only. */
export async function sendCodeMail(user: string, pass: string, to: string, code: string) {
  const socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on', allowHalfOpen: false })
  const writer = socket.writable.getWriter(), reader = socket.readable.getReader()
  const enc = new TextEncoder(), dec = new TextDecoder()
  let buffer = ''
  /** Reads one full answer: lines like "250-…" go on, "250 …" ends it. */
  const expect = async (want: string, step: string) => {
    for (;;) {
      const end = /^(\d{3}) [^\n]*\n/m.exec(buffer)
      if (end) {
        buffer = ''
        if (end[1] !== want) throw new Error(`${step} answered ${end[1]}`)
        return
      }
      const { value, done } = await reader.read()
      if (done) throw new Error(`${step} closed`)
      buffer += dec.decode(value, { stream: true })
    }
  }
  const say = async (line: string, want: string, step: string) => { await writer.write(enc.encode(`${line}\r\n`)); await expect(want, step) }
  const talk = async () => {
    await expect('220', 'connect')
    await say('EHLO steel-factory', '250', 'hello')
    await say(`AUTH PLAIN ${b64(`\0${user}\0${pass.replace(/\s/g, '')}`)}`, '235', 'sign-in')
    await say(`MAIL FROM:<${user}>`, '250', 'from')
    await say(`RCPT TO:<${to}>`, '250', 'to')
    await say('DATA', '354', 'data')
    await say([
      `From: The Steel Factory <${user}>`, `To: <${to}>`, `Subject: ${code} is your Steel Factory code`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomUUID()}@steel-factory>`,
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 7bit', 'Auto-Submitted: auto-generated', '',
      `Your sign-in code is ${code}`, '', 'It works once and runs out in 15 minutes.', "If you did not ask for it, you can ignore this email. Nobody can sign in without the code.", '.',
    ].join('\r\n'), '250', 'send')
    await writer.write(enc.encode('QUIT\r\n')).catch(() => {})
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([talk(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('mail took too long')), 15_000) })])
  } finally {
    clearTimeout(timer)
    void socket.close().catch(() => {}) // not awaited: it hangs while a connection is still opening
  }
}
