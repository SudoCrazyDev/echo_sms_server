import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateSentSmsTable extends BaseSchema {
  protected tableName = 'sent_sms'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('modem_id').notNullable()
      table.string('to').notNullable()
      table.text('message').notNullable()
      table.timestamp('sent_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
