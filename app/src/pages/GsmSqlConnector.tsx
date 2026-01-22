import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Database, Play, Square, RefreshCw, Trash2, CheckCircle, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { http } from '@/lib/http'

type SqlConnector = {
  id: number
  modemId: number
  enabled: boolean
  dbType: 'mysql' | 'mariadb' | 'postgresql'
  dbHost: string
  dbPort: number
  dbUser: string
  dbPassword: string
  dbName: string
  tableName: string
  columnPrimaryKey: string
  columnTo: string
  columnText: string
  filterCondition: string | null
  afterAction: 'delete' | 'update'
  updateColumn: string | null
  updateValue: string | null
  pollIntervalSeconds: number
  isRunning: boolean
}

type Modem = {
  id: number
  friendlyName: string
  comPort: string
}

export default function GsmSqlConnector() {
  const { modemId } = useParams<{ modemId: string }>()
  const [modem, setModem] = useState<Modem | null>(null)
  const [connector, setConnector] = useState<SqlConnector | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; columns?: string[] } | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  
  // Validation states
  const [columnValidation, setColumnValidation] = useState<{
    tested: boolean
    valid: boolean
    errors: string[]
  }>({ tested: false, valid: false, errors: [] })

  // Form state
  const [form, setForm] = useState({
    enabled: true,
    dbType: 'mysql' as 'mysql' | 'mariadb' | 'postgresql',
    dbHost: 'localhost',
    dbPort: 3306,
    dbUser: '',
    dbPassword: '',
    dbName: '',
    tableName: '',
    columnPrimaryKey: 'id',
    columnTo: '',
    columnText: '',
    filterCondition: '',
    afterAction: 'update' as 'delete' | 'update',
    updateColumn: '',
    updateValue: '1',
    pollIntervalSeconds: 10,
  })

  const [columns, setColumns] = useState<string[]>([])

  useEffect(() => {
    loadData()
  }, [modemId])

  useEffect(() => {
    if (!toast) return
    const timeout = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timeout)
  }, [toast])

  const loadData = async () => {
    setLoading(true)
    try {
      // Load modem info
      const modemsRes = await http.get<Modem[]>('/modems')
      const foundModem = modemsRes.data.find((m) => m.id === Number(modemId))
      setModem(foundModem || null)

      // Load existing connector
      const connectorRes = await http.get<{ connector: SqlConnector | null }>(`/sql-connectors/${modemId}`)
      if (connectorRes.data.connector) {
        const c = connectorRes.data.connector
        setConnector(c)
        setForm({
          enabled: c.enabled,
          dbType: c.dbType,
          dbHost: c.dbHost,
          dbPort: c.dbPort,
          dbUser: c.dbUser,
          dbPassword: c.dbPassword,
          dbName: c.dbName,
          tableName: c.tableName,
          columnPrimaryKey: c.columnPrimaryKey,
          columnTo: c.columnTo,
          columnText: c.columnText,
          filterCondition: c.filterCondition || '',
          afterAction: c.afterAction,
          updateColumn: c.updateColumn || '',
          updateValue: c.updateValue || '1',
          pollIntervalSeconds: c.pollIntervalSeconds,
        })
        // If connector exists and is running, it was already validated
        if (c.isRunning) {
          setTestResult({ success: true, message: 'Previously validated' })
          setColumnValidation({ tested: true, valid: true, errors: [] })
        }
      }
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    setColumnValidation({ tested: false, valid: false, errors: [] })
    setColumns([])
    try {
      const res = await http.post<{ success: boolean; message: string; columns?: string[] }>('/sql-connectors/test-connection', {
        modemId: Number(modemId),
        dbType: form.dbType,
        dbHost: form.dbHost,
        dbPort: form.dbPort,
        dbUser: form.dbUser,
        dbPassword: form.dbPassword,
        dbName: form.dbName,
        tableName: form.tableName,
      })
      setTestResult(res.data)
      if (res.data.success && res.data.columns) {
        setColumns(res.data.columns)
      }
    } catch (error) {
      setTestResult({ success: false, message: 'Connection test failed' })
    } finally {
      setTesting(false)
    }
  }

  const handleValidateColumns = () => {
    const errors: string[] = []
    
    if (!form.columnPrimaryKey) {
      errors.push('Primary Key column is required')
    } else if (columns.length > 0 && !columns.includes(form.columnPrimaryKey)) {
      errors.push(`Primary Key column "${form.columnPrimaryKey}" not found in table`)
    }
    
    if (!form.columnTo) {
      errors.push('Phone Number (To) column is required')
    } else if (columns.length > 0 && !columns.includes(form.columnTo)) {
      errors.push(`Phone Number column "${form.columnTo}" not found in table`)
    }
    
    if (!form.columnText) {
      errors.push('Message (Text) column is required')
    } else if (columns.length > 0 && !columns.includes(form.columnText)) {
      errors.push(`Message column "${form.columnText}" not found in table`)
    }
    
    // Validate update column if action is update
    if (form.afterAction === 'update') {
      if (!form.updateColumn) {
        errors.push('Update column is required when action is "Update"')
      } else if (columns.length > 0 && !columns.includes(form.updateColumn)) {
        errors.push(`Update column "${form.updateColumn}" not found in table`)
      }
    }
    
    setColumnValidation({
      tested: true,
      valid: errors.length === 0,
      errors,
    })
    
    if (errors.length === 0) {
      setToast({ message: 'All columns validated successfully!', type: 'success' })
    }
  }

  // Check if save should be enabled
  const canSave = testResult?.success === true && columnValidation.tested && columnValidation.valid

  const handleSave = async () => {
    setSaving(true)
    try {
      await http.post('/sql-connectors', {
        modemId: Number(modemId),
        ...form,
        filterCondition: form.filterCondition || null,
        updateColumn: form.afterAction === 'update' ? form.updateColumn : null,
        updateValue: form.afterAction === 'update' ? form.updateValue : null,
      })
      setToast({ message: 'SQL connector saved successfully!', type: 'success' })
      await loadData()
    } catch (error) {
      setToast({ message: 'Failed to save SQL connector', type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this SQL connector?')) return
    try {
      await http.delete(`/sql-connectors/${modemId}`)
      setToast({ message: 'SQL connector deleted', type: 'success' })
      setConnector(null)
      setForm({
        enabled: true,
        dbType: 'mysql',
        dbHost: 'localhost',
        dbPort: 3306,
        dbUser: '',
        dbPassword: '',
        dbName: '',
        tableName: '',
        columnPrimaryKey: 'id',
        columnTo: '',
        columnText: '',
        filterCondition: '',
        afterAction: 'update',
        updateColumn: '',
        updateValue: '1',
        pollIntervalSeconds: 10,
      })
      setColumns([])
    } catch (error) {
      setToast({ message: 'Failed to delete SQL connector', type: 'error' })
    }
  }

  const handleStart = async () => {
    try {
      await http.post(`/sql-connectors/${modemId}/start`)
      setToast({ message: 'SQL connector started', type: 'success' })
      await loadData()
    } catch (error) {
      setToast({ message: 'Failed to start SQL connector', type: 'error' })
    }
  }

  const handleStop = async () => {
    try {
      await http.post(`/sql-connectors/${modemId}/stop`)
      setToast({ message: 'SQL connector stopped', type: 'success' })
      await loadData()
    } catch (error) {
      setToast({ message: 'Failed to stop SQL connector', type: 'error' })
    }
  }

  const updateForm = (field: keyof typeof form, value: string | number | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed right-6 top-6 z-50">
          <div
            className={`rounded-xl border px-4 py-3 text-sm shadow-lg ${
              toast.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {/* Header */}
      <section className="rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" asChild>
            <Link to="/gsm">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              SQL Connector
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-foreground">
              {modem?.friendlyName || 'Unknown Modem'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Configure external database connection for outbound SMS
            </p>
          </div>
          {connector && (
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${
                  connector.isRunning
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                    : 'border-border bg-muted/40 text-muted-foreground'
                }`}
              >
                <div className={`h-2 w-2 rounded-full ${connector.isRunning ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`} />
                {connector.isRunning ? 'Running' : 'Stopped'}
              </div>
              {connector.isRunning ? (
                <Button variant="outline" size="sm" onClick={handleStop}>
                  <Square className="mr-1 h-4 w-4" />
                  Stop
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={handleStart}>
                  <Play className="mr-1 h-4 w-4" />
                  Start
                </Button>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Database Connection */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
          <div className="flex items-center gap-3">
            <Database className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">Database Connection</h2>
          </div>

          <div className="mt-4 grid gap-4">
            <div className="grid gap-2">
              <Label>Database Type</Label>
              <Select value={form.dbType} onChange={(e) => updateForm('dbType', e.target.value)}>
                <option value="mysql">MySQL</option>
                <option value="mariadb">MariaDB</option>
                <option value="postgresql">PostgreSQL</option>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 grid gap-2">
                <Label>Host</Label>
                <Input
                  value={form.dbHost}
                  onChange={(e) => updateForm('dbHost', e.target.value)}
                  placeholder="localhost"
                />
              </div>
              <div className="grid gap-2">
                <Label>Port</Label>
                <Input
                  type="number"
                  value={form.dbPort}
                  onChange={(e) => updateForm('dbPort', Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Username</Label>
                <Input
                  value={form.dbUser}
                  onChange={(e) => updateForm('dbUser', e.target.value)}
                  placeholder="root"
                />
              </div>
              <div className="grid gap-2">
                <Label>Password</Label>
                <Input
                  type="password"
                  value={form.dbPassword}
                  onChange={(e) => updateForm('dbPassword', e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Database Name</Label>
                <Input
                  value={form.dbName}
                  onChange={(e) => updateForm('dbName', e.target.value)}
                  placeholder="my_database"
                />
              </div>
              <div className="grid gap-2">
                <Label>Table Name</Label>
                <Input
                  value={form.tableName}
                  onChange={(e) => updateForm('tableName', e.target.value)}
                  placeholder="sms_queue"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button variant="outline" onClick={handleTestConnection} disabled={testing}>
                {testing ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Database className="mr-2 h-4 w-4" />
                )}
                Test Connection
              </Button>
              {testResult && (
                <div className={`flex items-center gap-2 text-sm ${testResult.success ? 'text-emerald-600' : 'text-destructive'}`}>
                  {testResult.success ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                  {testResult.message}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Column Mapping */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
          <h2 className="text-lg font-semibold">Column Mapping</h2>
          <p className="text-sm text-muted-foreground">Map table columns to SMS fields</p>

          <div className="mt-4 grid gap-4">
            <div className="grid gap-2">
              <Label>Primary Key Column</Label>
              {columns.length > 0 ? (
                <Select value={form.columnPrimaryKey} onChange={(e) => { updateForm('columnPrimaryKey', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}>
                  {columns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={form.columnPrimaryKey}
                  onChange={(e) => { updateForm('columnPrimaryKey', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}
                  placeholder="id"
                />
              )}
            </div>

            <div className="grid gap-2">
              <Label>Phone Number Column (To)</Label>
              {columns.length > 0 ? (
                <Select value={form.columnTo} onChange={(e) => { updateForm('columnTo', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}>
                  <option value="">Select column...</option>
                  {columns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={form.columnTo}
                  onChange={(e) => { updateForm('columnTo', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}
                  placeholder="phone_number"
                />
              )}
            </div>

            <div className="grid gap-2">
              <Label>Message Column (Text)</Label>
              {columns.length > 0 ? (
                <Select value={form.columnText} onChange={(e) => { updateForm('columnText', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}>
                  <option value="">Select column...</option>
                  {columns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={form.columnText}
                  onChange={(e) => { updateForm('columnText', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}
                  placeholder="message"
                />
              )}
            </div>

            <div className="grid gap-2">
              <Label>Filter Condition (WHERE clause)</Label>
              <Input
                value={form.filterCondition}
                onChange={(e) => updateForm('filterCondition', e.target.value)}
                placeholder="is_sent = 0"
              />
              <p className="text-xs text-muted-foreground">
                Only records matching this condition will be processed
              </p>
            </div>
          </div>
        </section>

        {/* After Action */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
          <h2 className="text-lg font-semibold">After Sending</h2>
          <p className="text-sm text-muted-foreground">Action after SMS is sent successfully</p>

          <div className="mt-4 grid gap-4">
            <div className="grid gap-2">
              <Label>Action</Label>
              <Select value={form.afterAction} onChange={(e) => { updateForm('afterAction', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}>
                <option value="delete">Delete the record</option>
                <option value="update">Update a column</option>
              </Select>
            </div>

            {form.afterAction === 'update' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label>Column to Update</Label>
                  {columns.length > 0 ? (
                    <Select value={form.updateColumn} onChange={(e) => { updateForm('updateColumn', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}>
                      <option value="">Select column...</option>
                      {columns.map((col) => (
                        <option key={col} value={col}>{col}</option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      value={form.updateColumn}
                      onChange={(e) => { updateForm('updateColumn', e.target.value); setColumnValidation({ tested: false, valid: false, errors: [] }) }}
                      placeholder="is_sent"
                    />
                  )}
                </div>
                <div className="grid gap-2">
                  <Label>Set Value To</Label>
                  <Input
                    value={form.updateValue}
                    onChange={(e) => updateForm('updateValue', e.target.value)}
                    placeholder="1"
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Polling Settings */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
          <h2 className="text-lg font-semibold">Polling Settings</h2>
          <p className="text-sm text-muted-foreground">How often to check for new messages</p>

          <div className="mt-4 grid gap-4">
            <div className="grid gap-2">
              <Label>Poll Interval (seconds)</Label>
              <Input
                type="number"
                min={5}
                max={300}
                value={form.pollIntervalSeconds}
                onChange={(e) => updateForm('pollIntervalSeconds', Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Recommended: 10 seconds (sends 1 SMS per poll cycle)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="enabled"
                checked={form.enabled}
                onChange={(e) => updateForm('enabled', e.target.checked)}
                className="rounded border-border"
              />
              <Label htmlFor="enabled" className="cursor-pointer">
                Enable this SQL connector
              </Label>
            </div>
          </div>
        </section>
      </div>

      {/* Validation Section */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
        <h2 className="text-lg font-semibold">Validation</h2>
        <p className="text-sm text-muted-foreground">Verify all settings before saving</p>
        
        <div className="mt-4 space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Connection:</span>
              {testResult === null ? (
                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Not tested
                </span>
              ) : testResult.success ? (
                <span className="flex items-center gap-1 text-sm text-emerald-600">
                  <CheckCircle className="h-4 w-4" />
                  Connected
                </span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-destructive">
                  <XCircle className="h-4 w-4" />
                  Failed
                </span>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Columns:</span>
              {!columnValidation.tested ? (
                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                  <XCircle className="h-4 w-4" />
                  Not validated
                </span>
              ) : columnValidation.valid ? (
                <span className="flex items-center gap-1 text-sm text-emerald-600">
                  <CheckCircle className="h-4 w-4" />
                  Valid
                </span>
              ) : (
                <span className="flex items-center gap-1 text-sm text-destructive">
                  <XCircle className="h-4 w-4" />
                  Invalid
                </span>
              )}
            </div>
          </div>
          
          {columnValidation.tested && !columnValidation.valid && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-sm font-medium text-destructive">Validation errors:</p>
              <ul className="mt-1 list-inside list-disc text-sm text-destructive">
                {columnValidation.errors.map((error, idx) => (
                  <li key={idx}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          
          <Button
            variant="outline"
            onClick={handleValidateColumns}
            disabled={!testResult?.success}
          >
            <CheckCircle className="mr-2 h-4 w-4" />
            Validate Columns
          </Button>
          
          {!testResult?.success && (
            <p className="text-xs text-muted-foreground">
              Test the database connection first to validate columns
            </p>
          )}
        </div>
      </section>

      {/* Actions */}
      <div className="flex items-center justify-between">
        <div>
          {connector && (
            <Button variant="outline" onClick={handleDelete} className="text-destructive hover:bg-destructive/10">
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Connector
            </Button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {!canSave && (
            <p className="text-sm text-muted-foreground">
              {!testResult?.success ? 'Test connection first' : !columnValidation.tested ? 'Validate columns first' : 'Fix validation errors'}
            </p>
          )}
          <Button onClick={handleSave} disabled={saving || !canSave}>
            {saving ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Save Configuration
          </Button>
        </div>
      </div>
    </div>
  )
}
