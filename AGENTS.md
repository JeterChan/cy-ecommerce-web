# AGENTS.md

## Agent skills

### Issue tracker

GitHub Issues on `JeterChan/cy-ecommerce-web` via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default 5-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/`). See `docs/agents/domain.md`.

### Development workflow

Follow the `/tdd` workflow when implementing features or bug fixes: confirm seams with the user before writing tests, write a failing test before implementation (red → green), and work in one vertical slice at a time.
