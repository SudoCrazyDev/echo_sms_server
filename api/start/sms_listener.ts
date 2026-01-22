import app from '@adonisjs/core/services/app'
import SmsListener from '#services/sms_listener'
import SqlConnectorService from '#services/sql_connector_service'

// Wait for the app to be fully booted before starting modem listeners
app.ready(async () => {
  const globalRef = globalThis as typeof globalThis & { smsListenerStarted?: boolean }

  if (globalRef.smsListenerStarted) {
    return
  }

  globalRef.smsListenerStarted = true

  console.log('[STARTUP] Auto-starting saved modem listeners...')

  try {
    await SmsListener.start()
    console.log('[STARTUP] Modem listeners initialization complete')
  } catch (error) {
    console.error('[STARTUP] Failed to start modem listeners:', error)
  }

  // Start SQL connectors after a short delay to ensure modems are ready
  setTimeout(async () => {
    console.log('[STARTUP] Auto-starting SQL connectors...')
    try {
      await SqlConnectorService.start()
      console.log('[STARTUP] SQL connectors initialization complete')
    } catch (error) {
      console.error('[STARTUP] Failed to start SQL connectors:', error)
    }
  }, 2000)
})
