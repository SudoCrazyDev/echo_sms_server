import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateModemLogsTable extends BaseSchema {
  protected tableName = 'modem_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('modem_id').nullable().index()
      table.string('modem_name').nullable()
      table.string('com_port').nullable()
      table.enum('level', ['debug', 'info', 'warn', 'error']).notNullable().defaultTo('info')
      table.string('category').notNullable().index() // 'init', 'sms_send', 'sms_receive', 'command', 'error'
      table.text('message').notNullable()
      table.string('command').nullable() // AT command if applicable
      table.text('response').nullable() // Modem response if applicable
      table.json('meta').nullable() // Additional metadata
      table.timestamp('created_at').notNullable().index()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
