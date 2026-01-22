import { BaseSchema } from '@adonisjs/lucid/schema'

export default class CreateModemSqlConnectorsTable extends BaseSchema {
  protected tableName = 'modem_sql_connectors'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.integer('modem_id').unsigned().notNullable().unique().references('id').inTable('modems').onDelete('CASCADE')
      table.boolean('enabled').defaultTo(true)
      
      // Database connection settings
      table.enum('db_type', ['mysql', 'mariadb', 'postgresql']).notNullable()
      table.string('db_host').notNullable()
      table.integer('db_port').notNullable()
      table.string('db_user').notNullable()
      table.string('db_password').notNullable()
      table.string('db_name').notNullable()
      
      // Table and column mappings
      table.string('table_name').notNullable()
      table.string('column_primary_key').notNullable()
      table.string('column_to').notNullable() // Phone number column
      table.string('column_text').notNullable() // Message text column
      
      // Filter condition (WHERE clause without "WHERE")
      table.string('filter_condition').nullable() // e.g., "is_sent = 0"
      
      // After sending action
      table.enum('after_action', ['delete', 'update']).notNullable().defaultTo('delete')
      table.string('update_column').nullable() // Column to update (if action is update)
      table.string('update_value').nullable() // Value to set (if action is update)
      
      // Polling settings
      table.integer('poll_interval_seconds').notNullable().defaultTo(10)
      
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
