import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateModemEventsTable extends BaseSchema {
  protected tableName = 'modem_events'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('modem_id').nullable()
      table.string('modem_name').notNullable()
      table.string('com_port').notNullable()
      table.string('type').notNullable()
      table.text('message').notNullable()
      table.json('meta').nullable()
      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
