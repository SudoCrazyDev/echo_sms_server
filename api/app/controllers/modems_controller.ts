import type { HttpContext } from '@adonisjs/core/http'
import { SerialPort, ReadlineParser } from 'serialport'
import Modem from '#models/modem'

const openPort = (port: SerialPort) =>
  new Promise<void>((resolve, reject) => {
    port.open((error) => (error ? reject(error) : resolve()))
  })

const closePort = (port: SerialPort) =>
  new Promise<void>((resolve) => {
    port.close(() => resolve())
  })

const sendCommand = (
  port: SerialPort,
  parser: ReadlineParser,
  command: string,
  timeoutMs = 3000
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

export default class ModemsController {
  async index() {
    return Modem.all()
  }

  async store({ request, response }: HttpContext) {
    const payload = request.only(['comPort', 'friendlyName'])

    if (!payload.comPort || !payload.friendlyName) {
      return response.badRequest({ message: 'comPort and friendlyName are required.' })
    }

    const modem = await Modem.create({
      comPort: payload.comPort,
      friendlyName: payload.friendlyName,
    })

    return response.created(modem)
  }

  async test({ request, response }: HttpContext) {
    const portPath = request.input('port')

    if (!portPath) {
      return response.badRequest({ message: 'Port is required.' })
    }

    const port = new SerialPort({ path: portPath, baudRate: 115200, autoOpen: false })
    const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
    let isOpen = false

    try {
      await openPort(port)
      isOpen = true
      const responseLines = await sendCommand(port, parser, 'AT')
      return response.ok({ ok: true, response: responseLines[0] ?? 'OK' })
    } catch (error) {
      return response.internalServerError({
        message: error instanceof Error ? error.message : 'Modem test failed.',
      })
    } finally {
      if (isOpen) await closePort(port)
    }
  }

  async status({ request, response }: HttpContext) {
    const portPath = request.input('port')

    if (!portPath) {
      return response.badRequest({ message: 'Port is required.' })
    }

    const port = new SerialPort({ path: portPath, baudRate: 115200, autoOpen: false })
    const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
    let isOpen = false

    try {
      await openPort(port)
      isOpen = true

      const csqLines = await sendCommand(port, parser, 'AT+CSQ')
      const cpinLines = await sendCommand(port, parser, 'AT+CPIN?')
      const copsLines = await sendCommand(port, parser, 'AT+COPS?')
      const cregLines = await sendCommand(port, parser, 'AT+CREG?')
      const cnumLines = await sendCommand(port, parser, 'AT+CNUM').catch(() => [])
      const cpbrLines = await sendCommand(port, parser, 'AT+CPBR=1,10').catch(() => [])
      const ciccidLines = await sendCommand(port, parser, 'AT+CICCID').catch(() => [])

      const csqLine = csqLines.find((line) => line.includes('+CSQ:')) ?? ''
      const cpinLine = cpinLines.find((line) => line.includes('+CPIN:')) ?? ''
      const copsLine = copsLines.find((line) => line.includes('+COPS:')) ?? ''
      const cregLine = cregLines.find((line) => line.includes('+CREG:')) ?? ''

      const signalQuality = (() => {
        const match = csqLine.match(/\+CSQ:\s*(\d+),\s*(\d+)/)
        if (!match) return csqLine || 'Unknown'
        const rssi = Number(match[1])
        const ber = Number(match[2])
        const dbm = rssi === 99 ? 'Unknown' : `${-113 + rssi * 2} dBm`
        return `RSSI ${rssi} (${dbm}), BER ${ber}`
      })()

      const simStatus = (() => {
        const match = cpinLine.match(/\+CPIN:\s*([A-Z0-9_]+)/i)
        return match?.[1] ?? (cpinLine || 'Unknown')
      })()

      const networkSupplier = (() => {
        const match = copsLine.match(/\+COPS:\s*\d+,\s*\d+,\s*"([^"]+)"/)
        return match?.[1] ?? (copsLine || 'Unknown')
      })()

      const networkStatus = (() => {
        const match = cregLine.match(/\+CREG:\s*\d+,\s*(\d+)/)
        if (!match) return cregLine || 'Unknown'
        const code = Number(match[1])
        const map: Record<number, string> = {
          0: 'Not registered',
          1: 'Registered, home network',
          2: 'Searching',
          3: 'Registration denied',
          4: 'Unknown',
          5: 'Registered, roaming',
        }
        return map[code] ?? `Unknown (${code})`
      })()

      const simNumber = (() => {
        const cnumMatch = cnumLines.join(' ').match(/\+CNUM:\s*"[^"]*",\s*"([^"]+)"/)
        if (cnumMatch?.[1]) return cnumMatch[1]

        const cpbrMatch = cpbrLines.join(' ').match(/\+CPBR:\s*\d+,\s*"([^"]+)"/)
        if (cpbrMatch?.[1]) return cpbrMatch[1]

        const ciccidMatch = ciccidLines.join(' ').match(/\+CICCID:\s*([0-9]+)/)
        return ciccidMatch?.[1] ?? 'Unavailable'
      })()

      return response.ok({
        signalQuality,
        simStatus,
        simNumber,
        networkSupplier,
        networkStatus,
        raw: {
          csq: csqLines,
          cpin: cpinLines,
          cops: copsLines,
          creg: cregLines,
          cnum: cnumLines,
          cpbr: cpbrLines,
          ciccid: ciccidLines,
        },
      })
    } catch (error) {
      return response.internalServerError({
        message: error instanceof Error ? error.message : 'Unable to read modem status.',
      })
    } finally {
      if (isOpen) await closePort(port)
    }
  }
}
