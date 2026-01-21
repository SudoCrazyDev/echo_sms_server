import { DiskSpaceCheck, HealthChecks, MemoryHeapCheck, MemoryRSSCheck } from '@adonisjs/core/health'

export const healthChecks = new HealthChecks().register([
  new DiskSpaceCheck().warnWhenExceeds(80).failWhenExceeds(90),
  new MemoryHeapCheck().warnWhenExceeds('250 mb').failWhenExceeds('350 mb'),
  new MemoryRSSCheck().warnWhenExceeds('350 mb').failWhenExceeds('450 mb'),
])
