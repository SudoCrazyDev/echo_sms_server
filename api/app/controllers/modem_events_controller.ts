import type { HttpContext } from '@adonisjs/core/http'
import ModemEvent from '#models/modem_event'

export default class ModemEventsController {
  async index({ request }: HttpContext) {
    const limit = Number(request.input('limit', 100))
    return ModemEvent.query().orderBy('created_at', 'desc').limit(Number.isFinite(limit) ? limit : 100)
  }
}
