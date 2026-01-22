import type { HttpContext } from '@adonisjs/core/http'
import ModemSqlConnector from '#models/modem_sql_connector'
import SqlConnectorService from '#services/sql_connector_service'

export default class SqlConnectorsController {
  /**
   * Get SQL connector for a specific modem
   */
  async show({ request, response }: HttpContext) {
    const modemId = Number(request.param('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const connector = await ModemSqlConnector.query()
      .where('modem_id', modemId)
      .first()

    if (!connector) {
      return response.ok({ connector: null })
    }

    return response.ok({
      connector: {
        ...connector.toJSON(),
        dbPassword: '********', // Mask password
        isRunning: SqlConnectorService.isRunning(connector.id),
      },
    })
  }

  /**
   * Create or update SQL connector for a modem
   */
  async store({ request, response }: HttpContext) {
    const modemId = Number(request.input('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const payload = request.only([
      'enabled',
      'dbType',
      'dbHost',
      'dbPort',
      'dbUser',
      'dbPassword',
      'dbName',
      'tableName',
      'columnPrimaryKey',
      'columnTo',
      'columnText',
      'filterCondition',
      'afterAction',
      'updateColumn',
      'updateValue',
      'pollIntervalSeconds',
    ])

    // Validate required fields
    const requiredFields = ['dbType', 'dbHost', 'dbPort', 'dbUser', 'dbName', 'tableName', 'columnPrimaryKey', 'columnTo', 'columnText']
    for (const field of requiredFields) {
      if (!payload[field]) {
        return response.badRequest({ message: `${field} is required.` })
      }
    }

    // Check if connector already exists for this modem
    let connector = await ModemSqlConnector.query()
      .where('modem_id', modemId)
      .first()

    if (connector) {
      // Update existing - only update password if provided
      const updateData = { ...payload }
      if (!updateData.dbPassword || updateData.dbPassword === '********') {
        delete updateData.dbPassword
      }
      connector.merge(updateData)
      await connector.save()
    } else {
      // Create new
      if (!payload.dbPassword) {
        return response.badRequest({ message: 'dbPassword is required for new connector.' })
      }
      connector = await ModemSqlConnector.create({
        modemId,
        ...payload,
      })
    }

    // Restart connector if enabled
    if (connector.enabled) {
      await connector.load('modem')
      await SqlConnectorService.restartConnector(connector.id)
    } else {
      await SqlConnectorService.stopConnector(connector.id)
    }

    return response.ok({
      message: 'SQL connector saved successfully.',
      connector: {
        ...connector.toJSON(),
        dbPassword: '********',
        isRunning: SqlConnectorService.isRunning(connector.id),
      },
    })
  }

  /**
   * Delete SQL connector for a modem
   */
  async destroy({ request, response }: HttpContext) {
    const modemId = Number(request.param('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const connector = await ModemSqlConnector.query()
      .where('modem_id', modemId)
      .first()

    if (!connector) {
      return response.notFound({ message: 'SQL connector not found.' })
    }

    // Stop the connector
    await SqlConnectorService.stopConnector(connector.id)

    // Delete from database
    await connector.delete()

    return response.ok({ message: 'SQL connector deleted successfully.' })
  }

  /**
   * Test database connection
   */
  async testConnection({ request, response }: HttpContext) {
    const payload = request.only([
      'dbType',
      'dbHost',
      'dbPort',
      'dbUser',
      'dbPassword',
      'dbName',
      'tableName',
    ])

    // If password is masked, try to get it from existing connector
    if (payload.dbPassword === '********') {
      const modemId = Number(request.input('modemId'))
      if (modemId) {
        const existing = await ModemSqlConnector.query()
          .where('modem_id', modemId)
          .first()
        if (existing) {
          payload.dbPassword = existing.dbPassword
        }
      }
    }

    const result = await SqlConnectorService.testConnection(payload)

    if (result.success) {
      return response.ok({
        success: true,
        message: 'Connection successful!',
        columns: result.columns,
      })
    } else {
      return response.ok({
        success: false,
        message: result.error,
      })
    }
  }

  /**
   * Start/restart a SQL connector
   */
  async start({ request, response }: HttpContext) {
    const modemId = Number(request.param('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const connector = await ModemSqlConnector.query()
      .where('modem_id', modemId)
      .preload('modem')
      .first()

    if (!connector) {
      return response.notFound({ message: 'SQL connector not found.' })
    }

    const success = await SqlConnectorService.startConnector(connector)

    if (success) {
      return response.ok({ message: 'SQL connector started.', isRunning: true })
    } else {
      return response.internalServerError({ message: 'Failed to start SQL connector.', isRunning: false })
    }
  }

  /**
   * Stop a SQL connector
   */
  async stop({ request, response }: HttpContext) {
    const modemId = Number(request.param('modemId'))

    if (!modemId) {
      return response.badRequest({ message: 'Modem ID is required.' })
    }

    const connector = await ModemSqlConnector.query()
      .where('modem_id', modemId)
      .first()

    if (!connector) {
      return response.notFound({ message: 'SQL connector not found.' })
    }

    await SqlConnectorService.stopConnector(connector.id)

    return response.ok({ message: 'SQL connector stopped.', isRunning: false })
  }
}
