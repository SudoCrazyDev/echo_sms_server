import env from '#start/env'
import SmsListener from '#services/sms_listener'

if (env.get('NODE_ENV') !== 'test') {
  const globalRef = globalThis as typeof globalThis & { smsListenerStarted?: boolean }

  if (!globalRef.smsListenerStarted) {
    globalRef.smsListenerStarted = true
    SmsListener.start().catch((error) => {
      console.error('Failed to start SMS listener', error)
    })
  }
}
