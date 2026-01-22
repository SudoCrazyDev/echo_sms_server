import { useEffect, useState, useCallback } from 'react'
import { RefreshCw, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { http } from '@/lib/http'

type LogEntry = {
  id: number
  modemId: number | null
  modemName: string | null
  comPort: string | null
  level: 'debug' | 'info' | 'warn' | 'error'
  category: string
  message: string
  command: string | null
  response: string | null
  meta: Record<string, unknown> | null
  createdAt: string
}

type PaginatedResponse = {
  data: LogEntry[]
  meta: {
    total: number
    perPage: number
    currentPage: number
    lastPage: number
  }
}

type LogStats = {
  total: number
  byLevel: Array<{ level: string; count: number }>
  byCategory: Array<{ category: string; count: number }>
}

type SavedModem = {
  id: number
  friendlyName: string
  comPort: string
}

const levelColors: Record<string, string> = {
  debug: 'bg-slate-100 text-slate-600 border-slate-200',
  info: 'bg-blue-50 text-blue-600 border-blue-200',
  warn: 'bg-amber-50 text-amber-600 border-amber-200',
  error: 'bg-red-50 text-red-600 border-red-200',
}

const categoryColors: Record<string, string> = {
  init: 'bg-purple-50 text-purple-600',
  command: 'bg-slate-100 text-slate-600',
  sms_send: 'bg-green-50 text-green-600',
  sms_receive: 'bg-cyan-50 text-cyan-600',
  poll: 'bg-slate-50 text-slate-500',
  error: 'bg-red-50 text-red-600',
  listener: 'bg-indigo-50 text-indigo-600',
}

export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState<LogStats | null>(null)
  const [modems, setModems] = useState<SavedModem[]>([])
  const [categories, setCategories] = useState<string[]>([])

  // Filters
  const [selectedModem, setSelectedModem] = useState<string>('')
  const [selectedLevel, setSelectedLevel] = useState<string>('')
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [searchTerm, setSearchTerm] = useState('')

  // Pagination
  const [page, setPage] = useState(1)
  const [perPage] = useState(50)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  // Auto-refresh
  const [autoRefresh, setAutoRefresh] = useState(false)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params: Record<string, string | number> = { page, perPage }
      if (selectedModem) params.modemId = selectedModem
      if (selectedLevel) params.level = selectedLevel
      if (selectedCategory) params.category = selectedCategory
      if (searchTerm) params.search = searchTerm

      const response = await http.get<PaginatedResponse>('/logs', { params })
      setLogs(response.data.data)
      setTotalPages(response.data.meta.lastPage)
      setTotal(response.data.meta.total)
    } catch (error) {
      console.error('Failed to load logs:', error)
    } finally {
      setLoading(false)
    }
  }, [page, perPage, selectedModem, selectedLevel, selectedCategory, searchTerm])

  const loadStats = useCallback(async () => {
    try {
      const params: Record<string, string> = {}
      if (selectedModem) params.modemId = selectedModem
      const response = await http.get<LogStats>('/logs/stats', { params })
      setStats(response.data)
    } catch (error) {
      console.error('Failed to load stats:', error)
    }
  }, [selectedModem])

  const loadModems = async () => {
    try {
      const response = await http.get<SavedModem[]>('/modems')
      setModems(response.data)
    } catch (error) {
      console.error('Failed to load modems:', error)
    }
  }

  const loadCategories = async () => {
    try {
      const response = await http.get<string[]>('/logs/categories')
      setCategories(response.data)
    } catch (error) {
      console.error('Failed to load categories:', error)
    }
  }

  const clearOldLogs = async () => {
    if (!confirm('Delete logs older than 7 days?')) return
    try {
      await http.delete('/logs/clear', { params: { days: 7 } })
      void loadLogs()
      void loadStats()
    } catch (error) {
      console.error('Failed to clear logs:', error)
    }
  }

  useEffect(() => {
    void loadModems()
    void loadCategories()
  }, [])

  useEffect(() => {
    void loadLogs()
    void loadStats()
  }, [loadLogs, loadStats])

  useEffect(() => {
    if (!autoRefresh) return
    const interval = setInterval(() => {
      void loadLogs()
    }, 5000)
    return () => clearInterval(interval)
  }, [autoRefresh, loadLogs])

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleString()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-3xl border border-border bg-card p-8 shadow-[0_12px_28px_rgba(15,23,42,0.06)]">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          System
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-foreground">Modem Logs</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          View detailed logs of modem communication, SMS operations, and system events.
        </p>
      </section>

      {/* Stats */}
      {stats && (
        <section className="grid gap-4 md:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-[0_3px_0_0_rgba(0,0,0,0.8)]">
            <div className="text-2xl font-bold">{stats.total}</div>
            <div className="text-sm text-muted-foreground">Total Logs</div>
          </div>
          {stats.byLevel.map((item) => (
            <div
              key={item.level}
              className={`rounded-xl border p-4 shadow-[0_3px_0_0_rgba(0,0,0,0.8)] ${levelColors[item.level] || 'bg-card border-border'}`}
            >
              <div className="text-2xl font-bold">{item.count}</div>
              <div className="text-sm capitalize">{item.level}</div>
            </div>
          ))}
        </section>
      )}

      {/* Filters */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-[0_10px_22px_rgba(15,23,42,0.05)]">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={selectedModem}
            onChange={(e) => {
              setSelectedModem(e.target.value)
              setPage(1)
            }}
            className="w-48"
          >
            <option value="">All Modems</option>
            {modems.map((modem) => (
              <option key={modem.id} value={modem.id}>
                {modem.friendlyName}
              </option>
            ))}
          </Select>

          <Select
            value={selectedLevel}
            onChange={(e) => {
              setSelectedLevel(e.target.value)
              setPage(1)
            }}
            className="w-32"
          >
            <option value="">All Levels</option>
            <option value="debug">Debug</option>
            <option value="info">Info</option>
            <option value="warn">Warn</option>
            <option value="error">Error</option>
          </Select>

          <Select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value)
              setPage(1)
            }}
            className="w-40"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <Input
            placeholder="Search logs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1)
                void loadLogs()
              }
            }}
            className="w-48"
          />

          <div className="flex items-center gap-2 ml-auto">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-border"
              />
              Auto-refresh
            </label>

            <Button
              variant="outline"
              size="icon"
              onClick={() => loadLogs()}
              disabled={loading}
              title="Refresh"
            >
              <RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={clearOldLogs}
              title="Clear old logs"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* Logs Table */}
      <section className="rounded-2xl border border-border bg-card shadow-[0_10px_22px_rgba(15,23,42,0.05)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/30">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Time</th>
                <th className="px-4 py-3 text-left font-semibold">Level</th>
                <th className="px-4 py-3 text-left font-semibold">Category</th>
                <th className="px-4 py-3 text-left font-semibold">Modem</th>
                <th className="px-4 py-3 text-left font-semibold">Message</th>
                <th className="px-4 py-3 text-left font-semibold">Command</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    {loading ? 'Loading...' : 'No logs found'}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-border/50 hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(log.createdAt)}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold uppercase ${levelColors[log.level] || ''}`}
                      >
                        {log.level}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${categoryColors[log.category] || 'bg-slate-100 text-slate-600'}`}
                      >
                        {log.category}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {log.modemName || log.comPort || '-'}
                    </td>
                    <td className="px-4 py-2 max-w-md">
                      <div className="truncate" title={log.message}>
                        {log.message}
                      </div>
                      {log.response && (
                        <div className="text-xs text-muted-foreground truncate" title={log.response}>
                          → {log.response}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      {log.command || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <div className="text-sm text-muted-foreground">
            Showing {logs.length} of {total} logs
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || loading}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
