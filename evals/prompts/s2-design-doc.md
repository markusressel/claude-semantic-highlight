---
id: s2-design-doc
scheme: summary
kind: doc
expects: [answer]
long: true
---

Summarize this design doc in a way I can use to decide whether to approve it.

# Proposal: move image thumbnails to on-demand generation

**Status:** draft. **Author:** Mira.

## Problem
We pre-generate 7 thumbnail sizes for every uploaded image (about 2.1M uploads per month). 60% of the sizes are never requested. Storage for thumbnails is 38 TB and grows 1.6 TB per month; it costs about $870/month.

## Proposal
Generate thumbnails on the first request, through an image service behind the CDN, and cache them at the CDN (TTL 30 days) and in a bucket (no TTL). Remove the pre-generation job.

## Alternatives considered
1. Keep pre-generation, but drop the 3 least-used sizes. Saves about 35% of storage; no latency change.
2. On-demand without the bucket cache, CDN only. Cheapest storage, but a CDN purge regenerates everything.

## Risks
- First-request latency: p95 rises from 40 ms to about 600 ms for uncached sizes.
- A traffic spike on new uploads could overload the image service; we would need autoscaling (not designed yet).
- Old clients request a size we planned to drop (`xl-legacy`); unclear how many.

## Rollout
Shadow mode for 2 weeks (generate on demand, compare with pre-generated), then switch per bucket. Rollback = re-enable the job.

## Open questions
- Who owns the image service on call?
- Do we need to re-generate when the cropping algorithm changes?
