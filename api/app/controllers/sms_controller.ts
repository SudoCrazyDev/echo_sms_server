import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import ReceivedSms from '#models/received_sms'

export default class SmsController {
  async received() {
    return ReceivedSms.query().orderBy('received_at', 'desc')
  }

  async store({ request, response }: HttpContext) {
    const payload = request.only(['from', 'to', 'message', 'receivedAt'])

    if (!payload.from || !payload.to || !payload.message) {
      return response.badRequest({ message: 'from, to, and message are required.' })
    }

    const receivedAt = payload.receivedAt
      ? DateTime.fromISO(payload.receivedAt)
      : DateTime.utc()

    const sms = await ReceivedSms.create({
      from: payload.from,
      to: payload.to,
      message: payload.message,
      receivedAt,
    })

    return response.created(sms)
  }
}
