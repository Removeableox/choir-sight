# Practice time & goal streak sync

**You do not need to run new SQL for this feature.**

Practice time, daily goal minutes, and related counters are stored:

1. **Guest:** `localStorage` key `choir-sight-progress-v1` (fields on `PlayerProgress`).
2. **Signed-in:** same fields packed into `progress.mastery.practiceSync` when upserting, and restored on fetch. Streak uses the existing `daily_streak` and `last_daily_date` columns.

RLS policies and `grants.sql` are unchanged. Do not loosen RLS.
