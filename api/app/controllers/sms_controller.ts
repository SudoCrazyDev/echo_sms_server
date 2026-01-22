import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import Modem from '#models/modem'
import ReceivedSms from '#models/received_sms'
import SentSms from '#models/sent_sms'
import SmsListener from '#services/sms_listener'
import transmit from '@adonisjs/transmit/services/main'

export default class SmsController {
  async received({ request }: HttpContext) {
    const { port, modemId } = request.qs()
    const filters = await this.resolveFilters(port, modemId)
    if (filters?.empty) {
      return {
        data: [],
        meta: { total: 0, perPage: 20, lastPage: 1, currentPage: 1 },
      }
    }

    const page = Number(request.input('page', 1))
    const perPage = Number(request.input('perPage', 5))
    const query = ReceivedSms.query().orderBy('received_at', 'desc')
    if (filters?.port || filters?.modemName) {
      query.where((builder) => {
        if (filters.port) builder.orWhere('to', filters.port)
        if (filters.modemName) builder.orWhere('to', filters.modemName)
      })
    }

    return query.paginate(page, perPage)
  }

  async sent({ request }: HttpContext) {
    const modemId = request.input('modemId')
    if (!modemId) {
      return {
        data: [],
        meta: { total: 0, perPage: 5, lastPage: 1, currentPage: 1 },
      }
    }

    const page = Number(request.input('page', 1))
    const perPage = Number(request.input('perPage', 5))

    return SentSms.query()
      .where('modemId', modemId)
      .orderBy('sent_at', 'desc')
      .paginate(page, perPage)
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

    const modem = await Modem.query()
      .where('comPort', sms.to)
      .orWhere('friendlyName', sms.to)
      .first()

    if (modem) {
      transmit.broadcast(`modems/${modem.id}/sms`, {
        id: sms.id,
        from: sms.from,
        to: sms.to,
        message: sms.message,
        receivedAt: sms.receivedAt.toISO() ?? '',
      })
    }

    return response.created(sms)
  }

  async send({ request, response }: HttpContext) {
    const payload = request.only(['modemId', 'to', 'message', 'sentAt'])

    if (!payload.modemId || !payload.to || !payload.message) {
      return response.badRequest({ message: 'modemId, to, and message are required.' })
    }

    const modem = await Modem.find(payload.modemId)
    if (!modem) {
      return response.notFound({ message: 'Modem not found.' })
    }

    console.log('[SMS] Send request received', {
      modemId: modem.id,
      to: payload.to,
      length: payload.message.length,
    })

    const sentAt = payload.sentAt
      ? DateTime.fromISO(payload.sentAt)
      : DateTime.utc()

    try {
      await SmsListener.sendSms(modem.id, payload.to, payload.message)
      const sent = await SentSms.create({
        modemId: modem.id,
        to: payload.to,
        message: payload.message,
        sentAt,
      })

      return response.created(sent)
    } catch (error) {
      console.error('[SMS] Send request failed', {
        modemId: modem.id,
        to: payload.to,
        error: error instanceof Error ? error.message : String(error),
      })
      return response.badRequest({
        message: 'Failed to send SMS.',
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  private async resolveFilters(port?: string, modemId?: string) {
    if (modemId) {
      const modem = await Modem.find(modemId)
      if (!modem) {
        return { empty: true }
      }
      return {
        port: modem.comPort,
        modemName: modem.friendlyName,
      }
    }

    if (port) {
      const modem = await Modem.findBy('comPort', port)
      return {
        port,
        modemName: modem?.friendlyName,
      }
    }

    return null
  }
}
