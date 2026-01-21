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

router.get('/', async () => 'It works!')
router.get('/health', [HealthChecksController])
router.post('/auth/login', [AuthController, 'login'])
router.resource('users', UsersController).apiOnly()
router.get('/modems/ports', [PortsController, 'index'])
router.get('/modems', [ModemsController, 'index'])
router.post('/modems', [ModemsController, 'store'])
router.post('/modems/test', [ModemsController, 'test'])
router.post('/modems/status', [ModemsController, 'status'])
router.get('/modems/events', [ModemEventsController, 'index'])
router.get('/sms/received', [SmsController, 'received'])
router.post('/sms/received', [SmsController, 'store'])