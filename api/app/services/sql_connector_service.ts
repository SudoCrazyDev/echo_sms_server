import knex, { Knex } from 'knex'
import ModemSqlConnector from '#models/modem_sql_connector'
import SmsListener from '#services/sms_listener'
import ModemLogger from '#services/modem_logger'

type ConnectorState = {
  connector: ModemSqlConnector
  db: Knex
  pollingTimer?: NodeJS.Timeout
  isPolling: boolean
}

export default class SqlConnectorService {
  private static connectors = new Map<number, ConnectorState>()

  /**
   * Start all enabled SQL connectors
   */
  static async start() {
    const connectors = await ModemSqlConnector.query()
      .where('enabled', true)
      .preload('modem')

    if (connectors.length === 0) {
      console.log('[SQL-CONNECTOR] No enabled SQL connectors found')
      return
    }

    console.log(`[SQL-CONNECTOR] Starting ${connectors.length} SQL connector(s)...`)

    for (const connector of connectors) {
      await this.startConnector(connector)
    }
  }

  /**
   * Start a single SQL connector
   */
  static async startConnector(connector: ModemSqlConnector): Promise<boolean> {
    // Stop existing if running
    await this.stopConnector(connector.id)

    const logContext = {
      modemId: connector.modemId,
      modemName: connector.modem?.friendlyName || `Modem ${connector.modemId}`,
      comPort: connector.modem?.comPort || 'unknown',
    }

    try {
      // Create database connection
      const db = this.createDbConnection(connector)

      // Test the connection
      await db.raw('SELECT 1')
      
      ModemLogger.info(`SQL connector started for ${connector.dbType}://${connector.dbHost}:${connector.dbPort}/${connector.dbName}`, {
        ...logContext,
        category: 'sql_connector',
        meta: { tableName: connector.tableName },
      })

      const state: ConnectorState = {
        connector,
        db,
        isPolling: false,
      }

      // Start polling
      state.pollingTimer = setInterval(() => {
        this.poll(state).catch((error) => {
          ModemLogger.error(`Polling error: ${error instanceof Error ? error.message : String(error)}`, {
            ...logContext,
            category: 'sql_connector',
          })
        })
      }, connector.pollIntervalSeconds * 1000)

      this.connectors.set(connector.id, state)
      console.log(`[SQL-CONNECTOR] Started for modem ${connector.modemId} (polling every ${connector.pollIntervalSeconds}s)`)
      return true
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      ModemLogger.error(`Failed to start SQL connector: ${errorMsg}`, {
        ...logContext,
        category: 'sql_connector',
      })
      console.error(`[SQL-CONNECTOR] Failed to start for modem ${connector.modemId}:`, errorMsg)
      return false
    }
  }

  /**
   * Stop a SQL connector
   */
  static async stopConnector(connectorId: number): Promise<void> {
    const state = this.connectors.get(connectorId)
    if (!state) return

    if (state.pollingTimer) {
      clearInterval(state.pollingTimer)
    }

    try {
      await state.db.destroy()
    } catch {
      // Ignore destroy errors
    }

    this.connectors.delete(connectorId)
    console.log(`[SQL-CONNECTOR] Stopped connector ${connectorId}`)
  }

  /**
   * Stop all SQL connectors
   */
  static async stopAll(): Promise<void> {
    for (const connectorId of this.connectors.keys()) {
      await this.stopConnector(connectorId)
    }
  }

  /**
   * Restart a connector (e.g., after config update)
   */
  static async restartConnector(connectorId: number): Promise<boolean> {
    const connector = await ModemSqlConnector.query()
      .where('id', connectorId)
      .preload('modem')
      .first()

    if (!connector) {
      return false
    }

    if (!connector.enabled) {
      await this.stopConnector(connectorId)
      return true
    }

    return this.startConnector(connector)
  }

  /**
   * Poll the external database for records to send
   */
  private static async poll(state: ConnectorState): Promise<void> {
    // Prevent concurrent polling
    if (state.isPolling) return
    state.isPolling = true

    const { connector, db } = state
    const logContext = {
      modemId: connector.modemId,
      modemName: connector.modem?.friendlyName || `Modem ${connector.modemId}`,
      comPort: connector.modem?.comPort || 'unknown',
    }

    try {
      // Check if modem listener is active
      if (!SmsListener.isActive(connector.modemId)) {
        // Modem not active, skip this poll
        return
      }

      // Build query
      let query = db(connector.tableName)
        .select(connector.columnPrimaryKey, connector.columnTo, connector.columnText)
        .limit(1)

      if (connector.filterCondition) {
        query = query.whereRaw(connector.filterCondition)
      }

      const records = await query

      if (records.length === 0) {
        // No records to send
        return
      }

      const record = records[0]
      const primaryKeyValue = record[connector.columnPrimaryKey]
      const to = String(record[connector.columnTo])
      const text = String(record[connector.columnText])

      ModemLogger.info(`Found record to send: ${to}`, {
        ...logContext,
        category: 'sql_connector',
        meta: { primaryKey: primaryKeyValue, to, textLength: text.length },
      })

      try {
        // Send SMS
        await SmsListener.sendSms(connector.modemId, to, text)

        // SMS sent successfully - perform after action
        if (connector.afterAction === 'delete') {
          await db(connector.tableName)
            .where(connector.columnPrimaryKey, primaryKeyValue)
            .delete()
          
          ModemLogger.info(`Record deleted after successful send`, {
            ...logContext,
            category: 'sql_connector',
            meta: { primaryKey: primaryKeyValue, action: 'delete' },
          })
        } else if (connector.afterAction === 'update' && connector.updateColumn) {
          await db(connector.tableName)
            .where(connector.columnPrimaryKey, primaryKeyValue)
            .update({ [connector.updateColumn]: connector.updateValue })
          
          ModemLogger.info(`Record updated after successful send: ${connector.updateColumn} = ${connector.updateValue}`, {
            ...logContext,
            category: 'sql_connector',
            meta: { primaryKey: primaryKeyValue, action: 'update', column: connector.updateColumn, value: connector.updateValue },
          })
        }
      } catch (sendError) {
        // SMS failed - log and skip
        const errorMsg = sendError instanceof Error ? sendError.message : String(sendError)
        ModemLogger.error(`Failed to send SMS to ${to}: ${errorMsg}`, {
          ...logContext,
          category: 'sql_connector',
          meta: { primaryKey: primaryKeyValue, to, error: errorMsg },
        })
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      ModemLogger.error(`Database query error: ${errorMsg}`, {
        ...logContext,
        category: 'sql_connector',
      })
    } finally {
      state.isPolling = false
    }
  }

  /**
   * Create a knex database connection
   */
  private static createDbConnection(connector: ModemSqlConnector): Knex {
    const client = connector.dbType === 'postgresql' ? 'pg' : 'mysql2'

    return knex({
      client,
      connection: {
        host: connector.dbHost,
        port: connector.dbPort,
        user: connector.dbUser,
        password: connector.dbPassword,
        database: connector.dbName,
      },
      pool: {
        min: 0,
        max: 2,
      },
    })
  }

  /**
   * Test a database connection (used for validation before saving)
   */
  static async testConnection(config: {
    dbType: 'mysql' | 'mariadb' | 'postgresql'
    dbHost: string
    dbPort: number
    dbUser: string
    dbPassword: string
    dbName: string
    tableName: string
  }): Promise<{ success: boolean; error?: string; columns?: string[] }> {
    const client = config.dbType === 'postgresql' ? 'pg' : 'mysql2'

    const db = knex({
      client,
      connection: {
        host: config.dbHost,
        port: config.dbPort,
        user: config.dbUser,
        password: config.dbPassword,
        database: config.dbName,
      },
    })

    try {
      // Test connection
      await db.raw('SELECT 1')

      // Get table columns
      let columns: string[] = []
      if (config.dbType === 'postgresql') {
        const result = await db.raw(`
          SELECT column_name 
          FROM information_schema.columns 
          WHERE table_name = ?
        `, [config.tableName])
        columns = result.rows.map((row: { column_name: string }) => row.column_name)
      } else {
        const result = await db.raw(`SHOW COLUMNS FROM ??`, [config.tableName])
        columns = result[0].map((row: { Field: string }) => row.Field)
      }

      await db.destroy()
      return { success: true, columns }
    } catch (error) {
      try {
        await db.destroy()
      } catch {
        // Ignore
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }

  /**
   * Check if a connector is running
   */
  static isRunning(connectorId: number): boolean {
    return this.connectors.has(connectorId)
  }
}
