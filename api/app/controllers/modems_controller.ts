import type { HttpContext } from '@adonisjs/core/http'
import { SerialPort, ReadlineParser } from 'serialport'
import Modem from '#models/modem'
import SmsListener from '#services/sms_listener'

const openPort = (port: SerialPort) =>
  new Promise<void>((resolve, reject) => {
    port.open((error) => (error ? reject(error) : resolve()))
  })

const closePort = (port: SerialPort) =>
  new Promise<void>((resolve) => {
    if (!port.isOpen) {
      resolve()
      return
    }
    port.close(() => resolve())
  })

const attachErrorGuard = (port: SerialPort) => {
  const noop = () => {}
  port.on('error', noop)
  // Return a function that delays detachment to allow pending error events to be handled
  return () => {
    setImmediate(() => {
      port.off('error', noop)
    })
  }
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

const testPort = async (portPath: string, baudRates: number[]) => {
  for (const baudRate of baudRates) {
    const port = new SerialPort({ path: portPath, baudRate, autoOpen: false })
    const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
    let isOpen = false
    const detachGuard = attachErrorGuard(port)

    try {
      await openPort(port)
      isOpen = true
      await sendCommand(port, parser, 'AT', 8000)
      // Success - close port before returning
      await closePort(port)
      isOpen = false
      await delay(100) // Small delay to let hardware settle
      detachGuard()
      return { ok: true, baudRate }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      try {
        if (isOpen) {
          await closePort(port)
          isOpen = false
        }
      } catch {
        // Ignore close errors
      }
      await delay(100)
      detachGuard()
      if (message.includes('Timeout')) continue
      return { ok: false, baudRate, error: message }
    }
  }

  return { ok: false, baudRate: baudRates[0], error: 'No response' }
}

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

    // Start the listener for the new modem
    const started = await SmsListener.startModem(modem.id)

    return response.created({
      ...modem.toJSON(),
      listenerActive: started,
    })
  }

  async startListener({ request, response }: HttpContext) {
    const modemId = Number(request.input('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'modemId is required.' })
    }

    const started = await SmsListener.startModem(modemId)

    if (started) {
      return response.ok({ message: 'Modem listener started successfully.', active: true })
    } else {
      return response.internalServerError({
        message: 'Failed to start modem listener. Check the console for details.',
        active: false,
      })
    }
  }

  async listenerStatus({ request, response }: HttpContext) {
    const modemId = Number(request.input('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'modemId is required.' })
    }

    const active = SmsListener.isActive(modemId)
    return response.ok({ active })
  }

  async destroy({ request, response }: HttpContext) {
    const modemId = Number(request.param('id'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const modem = await Modem.find(modemId)
    if (!modem) {
      return response.notFound({ message: 'Modem not found.' })
    }

    // Stop the listener if active
    await SmsListener.stopModem(modem.comPort)

    // Delete the modem
    await modem.delete()

    return response.ok({ message: 'Modem deleted successfully.' })
  }

  async test({ request, response }: HttpContext) {
    const portPath = request.input('port')
    const baudRate = Number(request.input('baudRate', 115200))

    if (!portPath) {
      return response.badRequest({ message: 'Port is required.' })
    }

    const port = new SerialPort({ path: portPath, baudRate, autoOpen: false })
    const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }))
    let isOpen = false
    const detachGuard = attachErrorGuard(port)

    try {
      await openPort(port)
      isOpen = true
      const responseLines = await sendCommand(port, parser, 'AT', 8000)
      await closePort(port)
      isOpen = false
      await delay(100)
      detachGuard()
      return response.ok({ ok: true, response: responseLines[0] ?? 'OK', baudRate })
    } catch (error) {
      try {
        if (isOpen) await closePort(port)
      } catch {
        // Ignore close errors
      }
      await delay(100)
      detachGuard()
      return response.internalServerError({
        message: error instanceof Error ? error.message : 'Modem test failed.',
      })
    }
  }

  async testAll({ response }: HttpContext) {
    try {
      const ports = await SerialPort.list()
      const baudRates = [115200, 9600]
      const results: Array<{
        port: string
        name: string
        ok: boolean
        baudRate: number | null
        error: string | null
      }> = []

      // Test ports sequentially to avoid hardware conflicts
      for (const port of ports) {
        const name =
          ('friendlyName' in port ? (port as { friendlyName?: string }).friendlyName : undefined) ||
          port.manufacturer ||
          port.pnpId ||
          [port.vendorId, port.productId].filter(Boolean).join(':') ||
          port.path

        try {
          const result = await testPort(port.path, baudRates)
          results.push({
            port: port.path,
            name,
            ok: result.ok,
            baudRate: result.ok ? result.baudRate : null,
            error: result.ok ? null : result.error,
          })
        } catch (error) {
          results.push({
            port: port.path,
            name,
            ok: false,
            baudRate: null,
            error: error instanceof Error ? error.message : 'Unknown error',
          })
        }

        // Small delay between ports to let hardware settle
        await delay(200)
      }

      return response.ok(results)
    } catch (error) {
      return response.internalServerError({
        message: error instanceof Error ? error.message : 'Unable to test ports.',
      })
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
    const detachGuard = attachErrorGuard(port)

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

      // Close port before responding
      await closePort(port)
      isOpen = false
      await delay(100)
      detachGuard()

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
      try {
        if (isOpen) await closePort(port)
      } catch {
        // Ignore close errors
      }
      await delay(100)
      detachGuard()
      return response.internalServerError({
        message: error instanceof Error ? error.message : 'Unable to read modem status.',
      })
    }
  }
}
