# Backend modules

HTTP requests enter through `app.ts`, the central router and `api/{role}`.
Controllers call services in this directory. Services own business rules and
coordinate repositories; repositories execute SQL through the shared database
connection or the caller's transaction client.

## Layout

Large modules group files by feature rather than by technical layer. Keep a
feature's service, repository, validation, mapper and types together. Small
modules can remain flat. OpenAPI definitions belong in each module's `openapi/`
directory; Swagger discovers those files recursively.

- `academic`: calendar, resources, assessment, grading criteria, grade mapping,
  registration exceptions, combo schedules and OJT course enrollment.
- `academic-reporting`: report calculation/reads, notification batches and
  retake class proposals.
- `students`: profiles, academic progress, course results, imports, CV files,
  applications and registrations.
- `student-portal`: student academic views, planning, risk, advisory runs, CV
  extraction, job matching, internships and task submissions.
- `enterprise`: enterprise profiles, candidates, internships, recruitment,
  acceptance/rejection decisions and evaluations.
- `recruitment`: windows, posts, schedules, position capacity, notifications and
  job extraction.
- `qhdn`: company access, student dossiers, placements and reports.
- `curriculum`: catalog reads/metadata, structure validation and imports.
- `eligibility`: checks, batch runs, scheduled assessments, official results
  and recruitment roster projections.
- `accounts`: accounts, account email requests and notifications.
- `imports`: import requests, account provisioning and email delivery.
- `ojt-registration`: registration windows and student registrations.
- `ojt-results`: results/exports, publication, certificates and scoring.

## Boundaries

- Generic input validation and the authenticated actor type live in
  `src/shared/validation` and `src/shared/actor.types.ts`.
- Domain-specific validation stays with its feature. Preserve each API's error
  codes, messages, accepted fields and pagination behavior when reusing helpers.
- Transaction ownership stays in `src/database`. The academic transaction
  service additionally owns the academic calendar lock and academic error
  mapping; moving a file does not change that locking behavior.
- A repository must reuse a supplied transaction client. Keep SQL out of
  controllers, request middleware and business services.
- Worker entry points stay in `src/jobs`; provider adapters stay with the
  feature that consumes them and use a `.provider.ts` suffix.
- Import concrete modules directly; avoid compatibility re-exports and broad
  barrel files that hide dependencies.
- Keep task assignment (`internship-tasks`) separate from student task
  submission (`student-portal/tasks`), and shared OJT coordination separate
  from role-specific portal views.
