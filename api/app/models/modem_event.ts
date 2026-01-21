import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class ModemEvent extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'modem_id' })
  declare modemId: number | null

  @column({ columnName: 'modem_name' })
  declare modemName: string

  @column({ columnName: 'com_port' })
  declare comPort: string

  @column()
  declare type: string

  @column()
  declare message: string

  @column()
  declare meta: Record<string, unknown> | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
