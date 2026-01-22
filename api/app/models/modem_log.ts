import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class ModemLog extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare modemId: number | null

  @column()
  declare modemName: string | null

  @column()
  declare comPort: string | null

  @column()
  declare level: 'debug' | 'info' | 'warn' | 'error'

  @column()
  declare category: string

  @column()
  declare message: string

  @column()
  declare command: string | null

  @column()
  declare response: string | null

  @column()
  declare meta: Record<string, unknown> | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
