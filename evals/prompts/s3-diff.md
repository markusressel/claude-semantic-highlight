---
id: s3-diff
scheme: summary
kind: diff
expects: [answer]
long: true
---

Summarize what this diff changes, for the changelog and for reviewers.

```diff
--- a/src/auth/session.ts
+++ b/src/auth/session.ts
@@ -12,18 +12,27 @@ export interface Session {
   userId: string
   createdAt: number
+  lastSeenAt: number
+  deviceLabel?: string
 }
-const SESSION_TTL_MS = 30 * 24 * 3600 * 1000
+const ABSOLUTE_TTL_MS = 30 * 24 * 3600 * 1000
+const IDLE_TTL_MS = 7 * 24 * 3600 * 1000
 
 export function isValid(s: Session, now = Date.now()): boolean {
-  return now - s.createdAt < SESSION_TTL_MS
+  if (now - s.createdAt >= ABSOLUTE_TTL_MS) return false
+  return now - s.lastSeenAt < IDLE_TTL_MS
 }
+
+export function touch(s: Session, now = Date.now()): Session {
+  // only write when it changed by more than a minute, to spare the DB
+  return now - s.lastSeenAt > 60_000 ? { ...s, lastSeenAt: now } : s
+}
--- a/src/auth/store.ts
+++ b/src/auth/store.ts
@@ -40,6 +40,10 @@ export async function load(id: string) {
   const row = await db.one('SELECT * FROM sessions WHERE id = $1', [id])
-  return { userId: row.user_id, createdAt: row.created_at }
+  return {
+    userId: row.user_id,
+    createdAt: row.created_at,
+    lastSeenAt: row.last_seen_at ?? row.created_at,
+    deviceLabel: row.device_label ?? undefined,
+  }
 }
--- a/migrations/0042_session_last_seen.sql
+++ b/migrations/0042_session_last_seen.sql
@@ -0,0 +1,2 @@
+ALTER TABLE sessions ADD COLUMN last_seen_at bigint;
+ALTER TABLE sessions ADD COLUMN device_label text;
```
