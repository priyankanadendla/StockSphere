# Configurable Low-Stock Alerts

StockSphere supports one low-stock alert rule per product. A rule can use the product's current reorder level or an explicit non-negative quantity threshold, and can be enabled or disabled.

## Evaluation behavior

- The authenticated alert list evaluates enabled rules before returning the latest 100 events.
- An event is created only when stock crosses from above the threshold to at/below it.
- Repeated evaluations while stock remains low do not create duplicate events.
- When stock recovers above the threshold, the rule is re-armed for the next low-stock crossing.
- Events can be acknowledged; deleting a rule removes its associated events.

## API

- `GET /api/low-stock-alerts` — rules, recent events and unread count; performs an evaluation.
- `POST /api/low-stock-alerts/evaluate` — explicitly evaluate all enabled rules.
- `POST /api/low-stock-alerts/rules` — create a rule.
- `PUT /api/low-stock-alerts/rules/:id` — update threshold or enabled state.
- `DELETE /api/low-stock-alerts/rules/:id` — delete a rule and its events.
- `POST /api/low-stock-alerts/events/:id/acknowledge` — acknowledge an unread event.

Set `threshold_quantity` to `null` (or omit it) to follow the product's reorder level. Rule evaluation is idempotent between stock recovery crossings.
