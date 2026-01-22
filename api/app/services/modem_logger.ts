import logger from '@adonisjs/core/services/logger'
import ModemLog from '#models/modem_log'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

type LogContext = {
  modemId?: number | null
  modemName?: string | null
  comPort?: string | null
  category: string
  command?: string | null
  response?: string | null
  meta?: Record<string, unknown> | null
}

/**
 * ModemLogger service - logs to both file and database
 * 
 * Categories:
 * - init: Modem initialization events
 * - command: AT command execution
 * - sms_send: SMS sending operations
 * - sms_receive: SMS receiving operations
 * - poll: Polling operations
 * - error: Error events
 * - listener: Listener lifecycle events
 */
export default class ModemLogger {
  private static modemLogger = logger.use('modem')

  /**
   * Log a debug message
   */
  static debug(message: string, context: LogContext) {
    this.log('debug', message, context)
  }

  /**
   * Log an info message
   */
  static info(message: string, context: LogContext) {
    this.log('info', message, context)
  }

  /**
   * Log a warning message
   */
  static warn(message: string, context: LogContext) {
    this.log('warn', message, context)
  }

  /**
   * Log an error message
   */
  static error(message: string, context: LogContext) {
    this.log('error', message, context)
  }

  /**
   * Internal logging method - writes to both file and database
   */
  private static log(level: LogLevel, message: string, context: LogContext) {
    const { modemId, modemName, comPort, category, command, response, meta } = context

    // Format message for file log
    const prefix = modemName ? `[${modemName}]` : comPort ? `[${comPort}]` : '[MODEM]'
    const fullMessage = `${prefix} ${message}`

    // Log to file using AdonisJS logger
    const logData = {
      modemId,
      modemName,
      comPort,
      category,
      command,
      response,
      ...meta,
    }

    switch (level) {
      case 'debug':
        this.modemLogger.debug(logData, fullMessage)
        break
      case 'info':
        this.modemLogger.info(logData, fullMessage)
        break
      case 'warn':
        this.modemLogger.warn(logData, fullMessage)
        break
      case 'error':
        this.modemLogger.error(logData, fullMessage)
        break
    }

    // Also log to console for immediate visibility
    const consoleMethod = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
    consoleMethod(`[${level.toUpperCase()}] ${fullMessage}`, command ? `| CMD: ${command}` : '', response ? `| RSP: ${response}` : '')

    // Save to database (async, don't await to avoid blocking)
    ModemLog.create({
      modemId: modemId ?? null,
      modemName: modemName ?? null,
      comPort: comPort ?? null,
      level,
      category,
      message,
      command: command ?? null,
      response: response ?? null,
      meta: meta ?? null,
    }).catch((err) => {
      console.error('Failed to save modem log to database:', err)
    })
  }

  /**
   * Log an AT command and its response
   */
  static command(
    command: string,
    response: string | null,
    context: Omit<LogContext, 'category' | 'command' | 'response'>
  ) {
    this.debug(`AT command executed`, {
      ...context,
      category: 'command',
      command,
      response,
    })
  }

  /**
   * Log SMS send attempt
   */
  static smsSendStart(to: string, messageLength: number, context: Omit<LogContext, 'category'>) {
    this.info(`Starting SMS send to ${to} (${messageLength} chars)`, {
      ...context,
      category: 'sms_send',
      meta: { ...context.meta, to, messageLength },
    })
  }

  /**
   * Log SMS send success
   */
  static smsSendSuccess(to: string, context: Omit<LogContext, 'category'>) {
    this.info(`SMS sent successfully to ${to}`, {
      ...context,
      category: 'sms_send',
      meta: { ...context.meta, to, success: true },
    })
  }

  /**
   * Log SMS send failure
   */
  static smsSendError(to: string, error: string, context: Omit<LogContext, 'category'>) {
    this.error(`SMS send failed to ${to}: ${error}`, {
      ...context,
      category: 'sms_send',
      meta: { ...context.meta, to, error, success: false },
    })
  }

  /**
   * Log SMS received
   */
  static smsReceived(from: string, context: Omit<LogContext, 'category'>) {
    this.info(`SMS received from ${from}`, {
      ...context,
      category: 'sms_receive',
      meta: { ...context.meta, from },
    })
  }

  /**
   * Log modem initialization
   */
  static initStart(context: Omit<LogContext, 'category'>) {
    this.info(`Modem initialization started`, {
      ...context,
      category: 'init',
    })
  }

  /**
   * Log modem initialization success
   */
  static initSuccess(context: Omit<LogContext, 'category'>) {
    this.info(`Modem initialization completed`, {
      ...context,
      category: 'init',
    })
  }

  /**
   * Log modem initialization failure
   */
  static initError(error: string, context: Omit<LogContext, 'category'>) {
    this.error(`Modem initialization failed: ${error}`, {
      ...context,
      category: 'init',
      meta: { ...context.meta, error },
    })
  }

  /**
   * Log listener started
   */
  static listenerStarted(context: Omit<LogContext, 'category'>) {
    this.info(`Listener started`, {
      ...context,
      category: 'listener',
    })
  }

  /**
   * Log listener stopped
   */
  static listenerStopped(context: Omit<LogContext, 'category'>) {
    this.info(`Listener stopped`, {
      ...context,
      category: 'listener',
    })
  }
}
