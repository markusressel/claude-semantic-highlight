---
id: h6-meeting
scheme: summary
kind: notes
expects: [answer]
long: true
---

Summarize these meeting notes into what was decided, who does what, and what is still open.

Weekly infra sync, Nov 20. Present: Dana, Felix, Jun, Sara.
- Backups: Felix tested restore of the orders DB from last Sunday's snapshot. Took 3h40m, target is 2h. Felix thinks parallel restore could get it to ~1h30, will try next week.
- Monitoring: Jun wants to replace the old Nagios checks with Prometheus alerts. Dana agrees, but only after the on-call handbook is updated. Sara asked who updates the handbook. Nobody volunteered yet.
- Costs: cloud bill up 18% in October. Sara found 9 unattached disks (~$400/month). Agreed: Sara deletes them on Friday after posting the list in #infra for objections.
- Certificates: two internal certs expire Dec 3. Jun renews them this week.
- Felix asked whether we keep the Friday deploy freeze. Discussion, no decision; Dana will ask the product leads.
