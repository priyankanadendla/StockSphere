const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  asDateOnly,
  parseDateRange,
  parsePositiveInteger,
  buildMovementFilter,
  toCsv
} = require('../src/services/reportService');

test('date parser accepts a real ISO calendar date', () => {
  assert.equal(asDateOnly('2026-12-12', 'from'), '2026-12-12');
});

test('date parser treats missing values as no date filter', () => {
  assert.equal(asDateOnly(undefined, 'from'), null);
  assert.equal(asDateOnly('', 'to'), null);
});

test('date parser rejects non-ISO date formats', () => {
  assert.throws(() => asDateOnly('12/12/2026', 'from'), /YYYY-MM-DD/);
});

test('date parser rejects impossible calendar dates', () => {
  assert.throws(() => asDateOnly('2026-02-30', 'from'), /valid calendar date/);
});

test('date range accepts a single-sided range', () => {
  assert.deepEqual(parseDateRange({ from: '2026-01-01' }), {
    from: '2026-01-01',
    to: null
  });
});

test('date range rejects a start date after its end date', () => {
  assert.throws(
    () => parseDateRange({ from: '2026-12-31', to: '2026-01-01' }),
    /on or before/
  );
});

test('positive integer parser uses a fallback for an absent value', () => {
  assert.equal(parsePositiveInteger(undefined, 25, 200, 'limit'), 25);
});

test('positive integer parser accepts a valid value', () => {
  assert.equal(parsePositiveInteger('75', 25, 200, 'limit'), 75);
});

test('positive integer parser rejects zero, negatives, and fractions', () => {
  for (const value of ['0', '-1', '1.5']) {
    assert.throws(
      () => parsePositiveInteger(value, 25, 200, 'limit'),
      /between 1 and 200/
    );
  }
});

test('movement filter binds dates and product id as parameters', () => {
  const result = buildMovementFilter({
    from: '2026-01-01',
    to: '2026-01-31',
    product_id: '12'
  });
  assert.match(result.where, /date\(sm.created_at\)/);
  assert.match(result.where, /sm.product_id = @productId/);
  assert.deepEqual(result.params, {
    from: '2026-01-01',
    to: '2026-01-31',
    productId: 12
  });
});

test('movement filter rejects an invalid product identifier', () => {
  assert.throws(() => buildMovementFilter({ product_id: 'abc' }), /positive integer/);
});

test('movement filter returns an empty clause when no filters are supplied', () => {
  const result = buildMovementFilter({});
  assert.equal(result.where, '');
  assert.deepEqual(result.params, {});
});

test('CSV output includes a stable header and quoted values', () => {
  const csv = toCsv([{
    sku: 'SKU-1',
    name: 'Blue Widget',
    category: 'Tools',
    quantity: 4,
    reorder_level: 2,
    unit_price: 12.5,
    inventory_value: 50,
    supplier_name: 'Example Supply'
  }]);
  assert.ok(csv.startsWith('"SKU","Product","Category"'));
  assert.ok(csv.includes('"SKU-1","Blue Widget","Tools"'));
  assert.ok(csv.includes('"Example Supply"'));
});

test('CSV output escapes embedded quotes and commas', () => {
  const csv = toCsv([{
    sku: 'SKU,2',
    name: 'Widget "Plus"',
    category: 'Tools, Hardware',
    quantity: 1,
    reorder_level: 1,
    unit_price: 2,
    inventory_value: 2,
    supplier_name: 'Supplier'
  }]);
  assert.ok(csv.includes('"SKU,2"'));
  assert.ok(csv.includes('"Widget ""Plus"""'));
  assert.ok(csv.includes('"Tools, Hardware"'));
});

test('CSV output protects spreadsheet formula-leading text', () => {
  const csv = toCsv([{
    sku: '=HYPERLINK("https://example.com")',
    name: '+SUM(1,1)',
    category: '@unsafe',
    quantity: 0,
    reorder_level: 0,
    unit_price: 0,
    inventory_value: 0,
    supplier_name: '-unsafe'
  }]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("'+SUM"));
  assert.ok(csv.includes("'@unsafe"));
  assert.ok(csv.includes("'-unsafe"));
});

test('CSV output supports an empty result set', () => {
  const csv = toCsv([]);
  assert.equal(csv.split('\r\n').length, 1);
  assert.ok(csv.includes('"SKU"'));
});
