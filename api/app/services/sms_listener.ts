import { DateTime } from 'luxon'
import { ReadlineParser, SerialPort } from 'serialport'
import Modem from '#models/modem'
import ModemEvent from '#models/modem_event'
import ReceivedSms from '#models/received_sms'
import transmit from '@adonisjs/transmit/services/main'
import env from '#start/env'
import ModemLogger from '#services/modem_logger'

type ListenerState = {
  modemId: number
  port: SerialPort
  parser: ReadlineParser
  queue: Promise<void>
  modemName: string
  pollingTimer?: NodeJS.Timeout
}

const openPort = (port: SerialPort) =>
  new Promise<void>((resolve, reject) => {
    port.open((error) => (error ? reject(error) : resolve()))
  })

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Simple command sender that just writes and waits (like the working test code).
 * Does not wait for specific responses.
 */
const sendCommandSimple = (
  port: SerialPort,
  command: string,
  delayMs = 1000,
  logContext?: { modemId?: number; modemName?: string; comPort?: string }
) =>
  new Promise<void>((resolve, reject) => {
    if (logContext) {
      ModemLogger.command(command, null, logContext)
    }
    port.write(`${command}\r\n`, (error) => {
      if (error) {
        reject(error)
        return
      }
      setTimeout(resolve, delayMs)
    })
  })

/**
 * Command sender that waits for OK/ERROR response.
 * Used for commands where we need to confirm success.
 */
const sendCommand = (
  port: SerialPort,
  parser: ReadlineParser,
  command: string,
  timeoutMs = 5000,
  onLine?: (line: string) => void
) =>
  new Promise<string[]>((resolve, reject) => {
    const lines: string[] = []
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error('Timeout waiting for modem response.'))
    }, timeoutMs)

    const cleanup = () => {
      clearTimeout(timeout)
      parser.off('data', onData)
      port.off('error', onError)
    }

    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }

    const onData = (data: string) => {
      if (!data) return
      if (data === 'OK') {
        cleanup()
        resolve(lines)
        return
      }
      if (data === 'ERROR') {
        cleanup()
        reject(new Error('Modem responded with ERROR.'))
        return
      }
      onLine?.(data)
      lines.push(data)
    }

    parser.on('data', onData)
    port.on('error', onError)

    port.write(`${command}\r\n`, (error) => {
      if (error) {
        cleanup()
        reject(error)
      }
    })
  })

const waitForSmsConfirmation = (
  port: SerialPort,
  parser: ReadlineParser,
  timeoutMs = 30000,
  onLine?: (line: string) => void
) =>
  new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error('Timeout waiting for SMS confirmation.'))
    }, timeoutMs)

    const cleanup = () => {
      clearTimeout(timeout)
      parser.off('data', onData)
      port.off('error', onError)
    }

    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }

    const onData = (data: string) => {
      if (!data) return
      onLine?.(data)
      // +CMGS: <mr> means message was sent successfully
      if (data.startsWith('+CMGS:')) {
        cleanup()
        resolve()
        return
      }
      if (data === 'OK') {
        cleanup()
        resolve()
        return
      }
      if (data === 'ERROR' || data.startsWith('+CMS ERROR')) {
        cleanup()
        reject(new Error(data))
      }
    }

    parser.on('data', onData)
    port.on('error', onError)
  })

const parseReceivedAt = (raw?: string) => {
  if (!raw) return DateTime.utc()
  const parsed = DateTime.fromFormat(raw, 'yy/LL/dd,HH:mm:ssZZ')
  return parsed.isValid ? parsed : DateTime.utc()
}

export default class SmsListener {
  private static listeners = new Map<string, ListenerState>()

  /**
   * Simple init that just sends commands with delays (like the working test code).
   */
  private static async initModemSimple(state: ListenerState) {
    const logContext = {
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
    }

    ModemLogger.initStart(logContext)

    // Just send commands with delays, don't wait for specific responses
    await sendCommandSimple(state.port, 'AT', 1000, logContext)

    // Disable echo mode to prevent command echoes from interfering
    await sendCommandSimple(state.port, 'ATE0', 1000, logContext)

    await sendCommandSimple(state.port, 'AT+CPMS="SM","SM","SM"', 1000, logContext)

    await sendCommandSimple(state.port, 'AT+CMGF=1', 1000, logContext)

    await sendCommandSimple(state.port, 'AT+CNMI=2,1,0,0,0', 1000, logContext)

    ModemLogger.initSuccess(logContext)
  }

  private static setupListeners(state: ListenerState) {
    const logContext = {
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
    }

    state.parser.on('data', (line: string) => {
      if (line.startsWith('+CMT:')) {
        ModemLogger.debug(`Direct SMS indication: ${line}`, { ...logContext, category: 'sms_receive' })
        state.queue = state.queue
          .then(() => this.handleDirectIncoming(state, line))
          .catch((error) => {
            const errorMsg = error instanceof Error ? error.message : String(error)
            ModemLogger.error(`Failed to read direct SMS: ${errorMsg}`, { ...logContext, category: 'sms_receive' })
            this.logEvent(state, 'sms_error', 'Failed to read direct SMS.', { error: errorMsg }).catch(() => undefined)
          })
        return
      }

      if (!line.startsWith('+CMTI:')) return

      const match = line.match(/\+CMTI:\s*"[^"]+",\s*(\d+)/)
      if (!match) return
      const index = Number(match[1])
      if (!Number.isFinite(index)) return

      ModemLogger.debug(`Stored SMS indication at index ${index}`, { ...logContext, category: 'sms_receive' })
      state.queue = state.queue
        .then(() => this.handleIncoming(state, index))
        .catch((error) => {
          const errorMsg = error instanceof Error ? error.message : String(error)
          ModemLogger.error(`Failed to read stored SMS: ${errorMsg}`, { ...logContext, category: 'sms_receive' })
          this.logEvent(state, 'sms_error', 'Failed to read stored SMS.', { error: errorMsg }).catch(() => undefined)
        })
    })

    state.pollingTimer = setInterval(() => {
      state.queue = state.queue
        .then(() => this.pollUnread(state))
        .catch((error) => {
          const errorMsg = error instanceof Error ? error.message : String(error)
          ModemLogger.error(`Poll error: ${errorMsg}`, { ...logContext, category: 'poll' })
          this.logEvent(state, 'sms_poll_error', 'Failed to poll unread SMS.', { error: errorMsg }).catch(() => undefined)
        })
    }, 10000)
  }

  /**
   * Start a listener for a single modem by its database ID.
   * Returns true if the listener was started successfully, false otherwise.
   */
  static async startModem(modemId: number): Promise<boolean> {
    const modem = await Modem.find(modemId)
    if (!modem) {
      ModemLogger.error(`Modem with ID ${modemId} not found in database`, {
        category: 'listener',
        meta: { modemId },
      })
      return false
    }

    // Stop existing listener if any
    await this.stopModem(modem.comPort)

    const baudRate = env.get('MODEM_BAUD_RATE') ?? 115200
    const logContext = {
      modemId: modem.id,
      modemName: modem.friendlyName || modem.comPort,
      comPort: modem.comPort,
    }

    ModemLogger.info(`Opening port at ${baudRate} baud`, { ...logContext, category: 'listener' })

    const port = new SerialPort({ path: modem.comPort, baudRate, autoOpen: false })
    const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
    const state: ListenerState = {
      modemId: modem.id,
      port,
      parser,
      queue: Promise.resolve(),
      modemName: modem.friendlyName || modem.comPort,
    }

    try {
      await openPort(port)
      // Use simple init approach (like the working test code)
      await this.initModemSimple(state)
      await this.logEvent(state, 'listener_started', 'Listener connected to modem.')
      this.listeners.set(modem.comPort, state)
      this.setupListeners(state)
      ModemLogger.listenerStarted(logContext)
      return true
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      ModemLogger.initError(errorMsg, logContext)
      if (port.isOpen) {
        port.close(() => undefined)
      }
      return false
    }
  }

  /**
   * Stop a listener for a specific COM port.
   */
  static async stopModem(comPort: string): Promise<void> {
    const state = this.listeners.get(comPort)
    if (!state) return

    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
    }

    if (state.port.isOpen) {
      await new Promise<void>((resolve) => {
        state.port.close(() => resolve())
      })
    }

    this.listeners.delete(comPort)
    ModemLogger.listenerStopped({
      modemId: state.modemId,
      modemName: state.modemName,
      comPort,
    })
  }

  /**
   * Check if a modem listener is active.
   */
  static isActive(modemId: number): boolean {
    return Array.from(this.listeners.values()).some(
      (entry) => entry.modemId === modemId && entry.port.isOpen
    )
  }

  static async start() {
    const modems = await Modem.all()
    if (modems.length === 0) {
      console.log('[MODEM] No saved modems found to auto-start')
      return
    }

    console.log(`[MODEM] Auto-starting ${modems.length} saved modem(s)...`)

    for (const modem of modems) {
      if (this.listeners.has(modem.comPort)) continue

      const baudRate = env.get('MODEM_BAUD_RATE') ?? 115200
      const logContext = {
        modemId: modem.id,
        modemName: modem.friendlyName || modem.comPort,
        comPort: modem.comPort,
      }

      ModemLogger.info(`Opening port at ${baudRate} baud`, { ...logContext, category: 'listener' })

      const port = new SerialPort({ path: modem.comPort, baudRate, autoOpen: false })
      const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
      const state: ListenerState = {
        modemId: modem.id,
        port,
        parser,
        queue: Promise.resolve(),
        modemName: modem.friendlyName || modem.comPort,
      }

      try {
        await openPort(port)
        // Use simple init approach (like the working test code)
        await this.initModemSimple(state)
        await this.logEvent(state, 'listener_started', 'Listener connected to modem.')
        this.listeners.set(modem.comPort, state)
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error)
        ModemLogger.initError(errorMsg, logContext)
        if (port.isOpen) {
          port.close(() => undefined)
        }
        continue
      }

      this.setupListeners(state)
      ModemLogger.listenerStarted(logContext)
    }
  }

  static async sendSms(modemId: number, to: string, message: string) {
    const state = Array.from(this.listeners.values()).find((entry) => entry.modemId === modemId)
    if (!state || !state.port.isOpen) {
      throw new Error('Modem listener is not active. Verify the COM port and baud rate.')
    }

    const logContext = {
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
    }

    const task = state.queue.then(async () => {
      const debug = (line: string) => {
        ModemLogger.debug(`Response: ${line}`, { ...logContext, category: 'sms_send', response: line })
      }

      try {
        ModemLogger.smsSendStart(to, message.length, logContext)

        // Ensure echo is off and text mode is set
        await sendCommandSimple(state.port, 'ATE0', 500, logContext)
        await sendCommandSimple(state.port, 'AT+CMGF=1', 500, logContext)

        // Start listening for confirmation before sending
        const confirmationPromise = waitForSmsConfirmation(state.port, state.parser, 30000, debug)

        // Send AT+CMGS command (like the working code)
        ModemLogger.command(`AT+CMGS="${to}"`, null, logContext)
        state.port.write(`AT+CMGS="${to}"\r\n`)

        // Wait 2000ms for the ">" prompt (a bit longer to be safe)
        await delay(2000)

        // Send message body with Ctrl+Z (matching the working code)
        ModemLogger.debug(`Sending message body: "${message}"`, { ...logContext, category: 'sms_send' })
        state.port.write(`${message}\x1A`)

        // Wait for confirmation (+CMGS: response)
        ModemLogger.debug('Waiting for confirmation...', { ...logContext, category: 'sms_send' })
        await confirmationPromise

        await this.logEvent(state, 'sms_sent', 'SMS sent.', { to })
        ModemLogger.smsSendSuccess(to, logContext)
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error)
        ModemLogger.smsSendError(to, errorMsg, logContext)
        await this.logEvent(state, 'sms_send_error', 'Failed to send SMS.', {
          to,
          error: errorMsg,
        })
        throw error
      }
    })

    state.queue = task.catch(() => undefined)
    return task
  }

  private static async handleDirectIncoming(state: ListenerState, headerLine: string) {
    const logContext = {
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
    }

    const messageLine = await new Promise<string>((resolve) => {
      const timeout = setTimeout(() => resolve(''), 2000)
      const onData = (line: string) => {
        clearTimeout(timeout)
        state.parser.off('data', onData)
        resolve(line)
      }
      state.parser.on('data', onData)
    })

    const headerMatch = headerLine.match(/\+CMT:\s*"([^"]*)","[^"]*","([^"]*)"/)
    const from = headerMatch?.[1] ?? 'Unknown'
    const receivedAtRaw = headerMatch?.[2]

    if (!messageLine) return

    const sms = await ReceivedSms.create({
      from,
      to: state.modemName,
      message: messageLine,
      receivedAt: parseReceivedAt(receivedAtRaw),
    })
    transmit.broadcast(`modems/${state.modemId}/sms`, {
      id: sms.id,
      from: sms.from,
      to: sms.to,
      message: sms.message,
      receivedAt: sms.receivedAt.toISO() ?? '',
    })
    ModemLogger.smsReceived(from, { ...logContext, meta: { messageLength: messageLine.length } })
    await this.logEvent(state, 'sms_received', 'New SMS received.', { from })
  }

  private static async handleIncoming(state: ListenerState, index: number) {
    const logContext = {
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
    }

    const lines = await sendCommand(state.port, state.parser, `AT+CMGR=${index}`)
    const headerIndex = lines.findIndex((line) => line.startsWith('+CMGR:'))
    const headerLine = headerIndex >= 0 ? lines[headerIndex] : ''
    const messageLine = headerIndex >= 0 ? lines[headerIndex + 1] ?? '' : ''

    const headerMatch = headerLine.match(/\+CMGR:\s*"[^"]*","([^"]*)","[^"]*","([^"]*)"/)
    const from = headerMatch?.[1] ?? 'Unknown'
    const receivedAtRaw = headerMatch?.[2]

    if (messageLine) {
      const sms = await ReceivedSms.create({
        from,
        to: state.modemName,
        message: messageLine,
        receivedAt: parseReceivedAt(receivedAtRaw),
      })
      transmit.broadcast(`modems/${state.modemId}/sms`, {
        id: sms.id,
        from: sms.from,
        to: sms.to,
        message: sms.message,
        receivedAt: sms.receivedAt.toISO() ?? '',
      })
      ModemLogger.smsReceived(from, { ...logContext, meta: { messageLength: messageLine.length, index } })
      await this.logEvent(state, 'sms_received', 'New SMS received.', { from })
    }

    await sendCommand(state.port, state.parser, `AT+CMGD=${index}`)
  }

  private static async pollUnread(state: ListenerState) {
    const lines = await sendCommand(state.port, state.parser, 'AT+CMGL="REC UNREAD"').catch(() => [])
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]
      if (!line.startsWith('+CMGL:')) continue
      const headerMatch = line.match(/\+CMGL:\s*(\d+),\s*"[^"]*","([^"]*)","[^"]*","([^"]*)"/)
      const index = headerMatch?.[1] ? Number(headerMatch[1]) : null
      const from = headerMatch?.[2] ?? 'Unknown'
      const receivedAtRaw = headerMatch?.[3]
      const messageLine = lines[i + 1] ?? ''

      if (index !== null && messageLine) {
        const sms = await ReceivedSms.create({
          from,
          to: state.modemName,
          message: messageLine,
          receivedAt: parseReceivedAt(receivedAtRaw),
        })
        transmit.broadcast(`modems/${state.modemId}/sms`, {
          id: sms.id,
          from: sms.from,
          to: sms.to,
          message: sms.message,
          receivedAt: sms.receivedAt.toISO() ?? '',
        })
        await this.logEvent(state, 'sms_received', 'New SMS received.', { from })
        await sendCommand(state.port, state.parser, `AT+CMGD=${index}`)
      }
    }
  }

  private static async logEvent(
    state: ListenerState,
    type: string,
    message: string,
    meta?: Record<string, unknown>
  ) {
    await ModemEvent.create({
      modemId: state.modemId,
      modemName: state.modemName,
      comPort: state.port.path,
      type,
      message,
      meta: meta ?? null,
    })
  }
}
