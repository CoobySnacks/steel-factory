import { handle, type Env } from './app'
import { sendCodeMail } from './mail'

interface Secrets extends Env { GMAIL_USER?: string; GMAIL_APP_PASSWORD?: string; DEV_SHOW_CODES?: string }

export default {
  fetch: (req: Request, env: Secrets) => handle(req, env, async (to, code) => {
    // Only on this computer, where there is no mailbox to send from. Never set on the live service.
    if (env.DEV_SHOW_CODES === 'yes') return console.log(`code for ${to}: ${code}`)
    if (!env.GMAIL_USER || !env.GMAIL_APP_PASSWORD) throw new Error('no mailbox is set up')
    await sendCodeMail(env.GMAIL_USER, env.GMAIL_APP_PASSWORD, to, code)
  }),
}
