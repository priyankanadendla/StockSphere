# ABC Inventory Analysis

The ABC inventory analysis endpoint ranks products by the value of their outbound stock movements during a configurable lookback window.

## Endpoint

\`GET /api/reports/abc-analysis\`

The endpoint is protected by the application's existing API authentication middleware.

## Query parameters

| Parameter | Default | Rules |
| --- | ---: | --- |
| \`lookback_days\` | 90 | Whole number from 1 through 730 |
| \`a_threshold\` | 80 | Cumulative percentage greater than 0 and at most 100 |
| \`b_threshold\` | 95 | Greater than \`a_threshold\` and at most 100 |
| \`category\` | — | Exact product category |
| \`supplier_id\` | — | Existing supplier ID |

## Classification

Products are sorted by outbound consumption value, highest first. Consumption value is calculated as outbound units multiplied by the product's current \`unit_price\`.

- **A:** highest-value products through the configured A cumulative contribution threshold.
- **B:** products after A through the configured B cumulative contribution threshold.
- **C:** remaining products with outbound movement history.
- **UNCLASSIFIED:** products without outbound movements in the selected period.

The highest-value product is assigned to A even if its individual contribution exceeds the A threshold. This avoids leaving the leading item outside the highest-priority class.

## Data integrity and interpretation

The analysis reads existing products and negative stock movements; it does not seed or fabricate transactions. The current product price is used as a consistent valuation proxy because outbound movements do not store a historical selling price. A price change can therefore affect the valuation of older movements. Negative movements may also represent damage, disposal, or corrections rather than customer demand. Review movement reasons before using the output for financial reporting.

## Example

\`\`\`http
GET /api/reports/abc-analysis?lookback_days=180&a_threshold=80&b_threshold=95
\`\`\`

The response includes product-level units, consumption value, individual contribution, cumulative contribution, ABC class, and class-level summary totals.
