import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Modem from '#models/modem'

export default class ModemSqlConnector extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare modemId: number

  @column()
  declare enabled: boolean

  // Database connection settings
  @column()
  declare dbType: 'mysql' | 'mariadb' | 'postgresql'

  @column()
  declare dbHost: string

  @column()
  declare dbPort: number

  @column()
  declare dbUser: string

  @column({ serializeAs: null }) // Don't expose password in API responses
  declare dbPassword: string

  @column()
  declare dbName: string

  // Table and column mappings
  @column()
  declare tableName: string

  @column()
  declare columnPrimaryKey: string

  @column()
  declare columnTo: string

  @column()
  declare columnText: string

  // Filter condition
  @column()
  declare filterCondition: string | null

  // After sending action
  @column()
  declare afterAction: 'delete' | 'update'

  @column()
  declare updateColumn: string | null

  @column()
  declare updateValue: string | null

  // Polling settings
  @column()
  declare pollIntervalSeconds: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  // Relationships
  @belongsTo(() => Modem)
  declare modem: BelongsTo<typeof Modem>
}
