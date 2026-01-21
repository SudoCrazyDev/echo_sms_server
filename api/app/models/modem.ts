import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Modem extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'friendly_name' })
  declare friendlyName: string

  @column({ columnName: 'com_port' })
  declare comPort: string

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
