import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class SentSms extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'modem_id' })
  declare modemId: number

  @column()
  declare to: string

  @column()
  declare message: string

  @column.dateTime({ columnName: 'sent_at' })
  declare sentAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
