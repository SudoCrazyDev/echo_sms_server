import { Button } from '@/components/ui/button'

export default function Settings() {
  return (
    <div className='space-y-8'>
      <div className='space-y-2'>
        <p className='text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground'>
          Preferences
        </p>
        <h2 className='text-2xl font-semibold'>Settings</h2>
        <p className='text-sm text-muted-foreground'>
          Configure your Echo SMS Server desktop experience.
        </p>
      </div>

      <section className='grid gap-6 lg:grid-cols-2'>
        <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
          <h3 className='text-lg font-semibold'>Server</h3>
          <p className='text-sm text-muted-foreground'>
            Manage the API endpoint and connection health.
          </p>
          <div className='mt-4 space-y-3 text-sm text-muted-foreground'>
            <div className='rounded-lg border border-border bg-muted/40 p-3'>
              <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>API base URL</p>
              <p className='mt-1 font-medium text-foreground'>http://localhost:3333</p>
            </div>
            <div className='rounded-lg border border-border bg-muted/40 p-3'>
              <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Connection mode</p>
              <p className='mt-1 font-medium text-foreground'>Local development</p>
            </div>
          </div>
          <div className='mt-5 flex flex-wrap gap-3'>
            <Button variant='outline'>Change endpoint</Button>
            <Button variant='outline'>Test connection</Button>
          </div>
        </div>

        <div className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
          <h3 className='text-lg font-semibold'>Security</h3>
          <p className='text-sm text-muted-foreground'>
            Keep your operators and credentials safe.
          </p>
          <div className='mt-4 space-y-3 text-sm text-muted-foreground'>
            <div className='flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3'>
              <div>
                <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Auto logout</p>
                <p className='text-sm font-medium text-foreground'>30 minutes</p>
              </div>
              <Button size='sm' variant='outline'>Edit</Button>
            </div>
            <div className='flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3'>
              <div>
                <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Access logs</p>
                <p className='text-sm font-medium text-foreground'>Enabled</p>
              </div>
              <Button size='sm' variant='outline'>Review</Button>
            </div>
          </div>
        </div>
      </section>

      <section className='rounded-2xl border border-border bg-card p-6 shadow-[0_10px_22px_rgba(15,23,42,0.05)]'>
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <div>
            <h3 className='text-lg font-semibold'>Notifications</h3>
            <p className='text-sm text-muted-foreground'>
              Get alerted about delivery failures or downtime.
            </p>
          </div>
          <Button variant='outline'>Manage alerts</Button>
        </div>
        <div className='mt-4 grid gap-4 sm:grid-cols-3'>
          {['Delivery failures', 'Low credit warnings', 'API downtime'].map((item) => (
            <div key={item} className='rounded-lg border border-border bg-muted/40 p-4'>
              <p className='text-sm font-medium text-foreground'>{item}</p>
              <p className='text-xs text-muted-foreground'>Enabled for admins</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
