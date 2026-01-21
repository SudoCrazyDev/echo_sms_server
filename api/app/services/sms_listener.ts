import { DateTime } from 'luxon'
import { ReadlineParser, SerialPort } from 'serialport'
import Modem from '#models/modem'
import ModemEvent from '#models/modem_event'
import ReceivedSms from '#models/received_sms'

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

const sendCommand = (
  port: SerialPort,
  parser: ReadlineParser,
  command: string,
  timeoutMs = 5000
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
      lines.push(data)
    }

    parser.on('data', onData)
    port.on('error', onError)

    port.write(`${command}\r`, (error) => {
      if (error) {
        cleanup()
        reject(error)
      }
    })
  })

const parseReceivedAt = (raw?: string) => {
  if (!raw) return DateTime.utc()
  const parsed = DateTime.fromFormat(raw, 'yy/LL/dd,HH:mm:ssZZ')
  return parsed.isValid ? parsed : DateTime.utc()
}

export default class SmsListener {
  private static listeners = new Map<string, ListenerState>()

  static async start() {
    const modems = await Modem.all()
    if (modems.length === 0) return

    for (const modem of modems) {
      if (this.listeners.has(modem.comPort)) continue

      const port = new SerialPort({ path: modem.comPort, baudRate: 115200, autoOpen: false })
      const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
      const state: ListenerState = {
        modemId: modem.id,
        port,
        parser,
        queue: Promise.resolve(),
        modemName: modem.friendlyName || modem.comPort,
      }

      this.listeners.set(modem.comPort, state)

      try {
        await openPort(port)
        await sendCommand(port, parser, 'AT')
        await sendCommand(port, parser, 'AT+CPMS="SM","SM","SM"')
        await sendCommand(port, parser, 'AT+CMGF=1')
        await sendCommand(port, parser, 'AT+CNMI=2,1,0,0,0')
        await this.logEvent(state, 'listener_started', 'Listener connected to modem.')
      } catch (error) {
        await this.logEvent(state, 'listener_error', 'Failed to initialize modem listener.', {
          error: error instanceof Error ? error.message : String(error),
        })
        console.error(`Failed to initialize modem listener for ${modem.comPort}`, error)
        continue
      }

      parser.on('data', (line: string) => {
        if (line.startsWith('+CMT:')) {
          state.queue = state.queue
            .then(() => this.handleDirectIncoming(state, line))
            .catch((error) => {
              this.logEvent(state, 'sms_error', 'Failed to read direct SMS.', {
                error: error instanceof Error ? error.message : String(error),
              }).catch(() => undefined)
              console.error('SMS read error', error)
            })
          return
        }

        if (!line.startsWith('+CMTI:')) return

        const match = line.match(/\+CMTI:\s*"[^"]+",\s*(\d+)/)
        if (!match) return
        const index = Number(match[1])
        if (!Number.isFinite(index)) return

        state.queue = state.queue
          .then(() => this.handleIncoming(state, index))
          .catch((error) => {
            this.logEvent(state, 'sms_error', 'Failed to read stored SMS.', {
              error: error instanceof Error ? error.message : String(error),
            }).catch(() => undefined)
            console.error('SMS read error', error)
          })
      })

      state.pollingTimer = setInterval(() => {
        state.queue = state.queue
          .then(() => this.pollUnread(state))
          .catch((error) => {
            this.logEvent(state, 'sms_poll_error', 'Failed to poll unread SMS.', {
              error: error instanceof Error ? error.message : String(error),
            }).catch(() => undefined)
            console.error('SMS poll error', error)
          })
      }, 10000)
    }
  }

  private static async handleDirectIncoming(state: ListenerState, headerLine: string) {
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

    await ReceivedSms.create({
      from,
      to: state.modemName,
      message: messageLine,
      receivedAt: parseReceivedAt(receivedAtRaw),
    })
    await this.logEvent(state, 'sms_received', 'New SMS received.', { from })
  }

  private static async handleIncoming(state: ListenerState, index: number) {
    const lines = await sendCommand(state.port, state.parser, `AT+CMGR=${index}`)
    const headerIndex = lines.findIndex((line) => line.startsWith('+CMGR:'))
    const headerLine = headerIndex >= 0 ? lines[headerIndex] : ''
    const messageLine = headerIndex >= 0 ? lines[headerIndex + 1] ?? '' : ''

    const headerMatch = headerLine.match(/\+CMGR:\s*"[^"]*","([^"]*)","[^"]*","([^"]*)"/)
    const from = headerMatch?.[1] ?? 'Unknown'
    const receivedAtRaw = headerMatch?.[2]

    if (messageLine) {
      await ReceivedSms.create({
        from,
        to: state.modemName,
        message: messageLine,
        receivedAt: parseReceivedAt(receivedAtRaw),
      })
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
        await ReceivedSms.create({
          from,
          to: state.modemName,
          message: messageLine,
          receivedAt: parseReceivedAt(receivedAtRaw),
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
