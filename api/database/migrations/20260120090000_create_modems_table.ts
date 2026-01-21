import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateModemsTable extends BaseSchema {
  protected tableName = 'modems'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('friendly_name').notNullable()
      table.string('com_port').notNullable().unique()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
