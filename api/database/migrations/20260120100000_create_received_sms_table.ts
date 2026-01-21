import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateReceivedSmsTable extends BaseSchema {
  protected tableName = 'received_sms'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('from').notNullable()
      table.string('to').notNullable()
      table.text('message').notNullable()
      table.timestamp('received_at').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
