import type { HttpContext } from '@adonisjs/core/http'
import { SerialPort } from 'serialport'

export default class PortsController {
  async index({ response }: HttpContext) {
    const ports = await SerialPort.list()
    const data = ports.map((port) => ({
      port: port.path,
      name:
        ('friendlyName' in port ? (port as { friendlyName?: string }).friendlyName : undefined) ||
        port.manufacturer ||
        port.pnpId ||
        [port.vendorId, port.productId].filter(Boolean).join(':') ||
        port.path,
    }))

    return response.ok(data)
  }
}
