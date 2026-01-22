/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'

const HealthChecksController = () => import('#controllers/health_checks_controller')
const UsersController = () => import('#controllers/users_controller')
const AuthController = () => import('#controllers/auth_controller')
const PortsController = () => import('#controllers/ports_controller')
const ModemsController = () => import('#controllers/modems_controller')
const SmsController = () => import('#controllers/sms_controller')
const ModemEventsController = () => import('#controllers/modem_events_controller')
const ModemLogsController = () => import('#controllers/modem_logs_controller')
const SqlConnectorsController = () => import('#controllers/sql_connectors_controller')

router.get('/', async () => 'It works!')
router.get('/health', [HealthChecksController])
router.post('/auth/login', [AuthController, 'login'])
router.resource('users', UsersController).apiOnly()
router.get('/modems/ports', [PortsController, 'index'])
router.get('/modems', [ModemsController, 'index'])
router.post('/modems', [ModemsController, 'store'])
router.delete('/modems/:id', [ModemsController, 'destroy'])
router.post('/modems/test', [ModemsController, 'test'])
router.post('/modems/test-all', [ModemsController, 'testAll'])
router.post('/modems/status', [ModemsController, 'status'])
router.post('/modems/start-listener', [ModemsController, 'startListener'])
router.get('/modems/listener-status', [ModemsController, 'listenerStatus'])
router.get('/modems/events', [ModemEventsController, 'index'])
router.get('/sms/received', [SmsController, 'received'])
router.get('/sms/sent', [SmsController, 'sent'])
router.post('/sms/received', [SmsController, 'store'])
router.post('/sms/sent', [SmsController, 'send'])

// Modem logs
router.get('/logs', [ModemLogsController, 'index'])
router.get('/logs/stats', [ModemLogsController, 'stats'])
router.get('/logs/categories', [ModemLogsController, 'categories'])
router.get('/logs/modem/:modemId', [ModemLogsController, 'byModem'])
router.delete('/logs/clear', [ModemLogsController, 'clear'])

// SQL Connectors
router.get('/sql-connectors/:modemId', [SqlConnectorsController, 'show'])
router.post('/sql-connectors', [SqlConnectorsController, 'store'])
router.delete('/sql-connectors/:modemId', [SqlConnectorsController, 'destroy'])
router.post('/sql-connectors/test-connection', [SqlConnectorsController, 'testConnection'])
router.post('/sql-connectors/:modemId/start', [SqlConnectorsController, 'start'])
router.post('/sql-connectors/:modemId/stop', [SqlConnectorsController, 'stop'])