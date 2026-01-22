import type { HttpContext } from '@adonisjs/core/http'
import ModemLog from '#models/modem_log'

export default class ModemLogsController {
  /**
   * Get all logs with pagination and filtering
   */
  async index({ request, response }: HttpContext) {
    const page = Number(request.input('page', 1))
    const perPage = Number(request.input('perPage', 50))
    const modemId = request.input('modemId')
    const level = request.input('level')
    const category = request.input('category')
    const search = request.input('search')

    let query = ModemLog.query().orderBy('created_at', 'desc')

    if (modemId) {
      query = query.where('modem_id', modemId)
    }

    if (level) {
      query = query.where('level', level)
    }

    if (category) {
      query = query.where('category', category)
    }

    if (search) {
      query = query.where((builder) => {
        builder
          .whereILike('message', `%${search}%`)
          .orWhereILike('command', `%${search}%`)
          .orWhereILike('response', `%${search}%`)
      })
    }

    const logs = await query.paginate(page, perPage)

    return response.ok(logs)
  }

  /**
   * Get logs for a specific modem
   */
  async byModem({ request, response }: HttpContext) {
    const modemId = request.param('modemId')
    const page = Number(request.input('page', 1))
    const perPage = Number(request.input('perPage', 50))
    const level = request.input('level')
    const category = request.input('category')

    let query = ModemLog.query()
      .where('modem_id', modemId)
      .orderBy('created_at', 'desc')

    if (level) {
      query = query.where('level', level)
    }

    if (category) {
      query = query.where('category', category)
    }

    const logs = await query.paginate(page, perPage)

    return response.ok(logs)
  }

  /**
   * Get available categories
   */
  async categories({ response }: HttpContext) {
    const categories = await ModemLog.query()
      .distinct('category')
      .orderBy('category', 'asc')

    return response.ok(categories.map((log) => log.category))
  }

  /**
   * Get log statistics
   */
  async stats({ request, response }: HttpContext) {
    const modemId = request.input('modemId')

    let baseQuery = ModemLog.query()
    if (modemId) {
      baseQuery = baseQuery.where('modem_id', modemId)
    }

    const total = await baseQuery.clone().count('* as count').first()
    const byLevel = await baseQuery.clone()
      .select('level')
      .count('* as count')
      .groupBy('level')

    const byCategory = await baseQuery.clone()
      .select('category')
      .count('* as count')
      .groupBy('category')

    return response.ok({
      total: Number(total?.$extras.count ?? 0),
      byLevel: byLevel.map((row) => ({
        level: row.level,
        count: Number(row.$extras.count),
      })),
      byCategory: byCategory.map((row) => ({
        category: row.category,
        count: Number(row.$extras.count),
      })),
    })
  }

  /**
   * Clear old logs (older than specified days)
   */
  async clear({ request, response }: HttpContext) {
    const days = Number(request.input('days', 7))
    const modemId = request.input('modemId')

    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)

    let query = ModemLog.query().where('created_at', '<', cutoff)

    if (modemId) {
      query = query.where('modem_id', modemId)
    }

    const deleted = await query.delete()

    return response.ok({
      message: `Deleted ${deleted[0]} logs older than ${days} days`,
      deleted: deleted[0],
    })
  }
}
