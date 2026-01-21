import type { HttpContext } from '@adonisjs/core/http'
import { healthChecks } from '#start/health'

export default class HealthChecksController {
  async handle({ response }: HttpContext) {
    const report = await healthChecks.run()
    return response.status(report.isHealthy ? 200 : 503).send(report)
  }
}
