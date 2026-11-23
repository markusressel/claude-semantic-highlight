---
id: c3-migration
scheme: coding
kind: migration
expects: [answer,risk]
long: true
---

We want to rename the column `users.fullname` to `display_name` in Postgres 16 (the table has 40 million rows, the app runs 24/7 on 6 instances). A colleague wrote this migration:

```sql
ALTER TABLE users ADD COLUMN display_name text;
ALTER TABLE users DROP COLUMN fullname;
UPDATE users SET display_name = '';
```

Can you write a safe migration plan, step by step, including the app changes?
