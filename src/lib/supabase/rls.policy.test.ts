import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Without Docker we cannot run live Postgres RLS.
 * Assert the migration SQL declares the required policies so setup.sql stays correct.
 */
describe('RLS policy SQL', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase/setup.sql'), 'utf8')

  it('enables RLS on profiles, progress, attempts', () => {
    expect(sql).toMatch(/alter table public\.profiles enable row level security/i)
    expect(sql).toMatch(/alter table public\.progress enable row level security/i)
    expect(sql).toMatch(/alter table public\.attempts enable row level security/i)
  })

  it('scopes policies to auth.uid()', () => {
    expect(sql).toMatch(/auth\.uid\(\) = id/)
    expect(sql).toMatch(/auth\.uid\(\) = user_id/)
  })

  it('uniques attempts by user_id + client_id for sync dedupe', () => {
    expect(sql).toMatch(/unique \(user_id, client_id\)/)
  })
})
