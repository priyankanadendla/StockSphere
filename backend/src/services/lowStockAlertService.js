const db = require('../db');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

function normalizeThreshold(value) {
  if (value === undefined || value === null || value === '') return null;
  const threshold = Number(value);
  if (!Number.isSafeInteger(threshold) || threshold < 0) {
    throw new ValidationError('threshold_quantity must be a non-negative whole number or null to use the product reorder level');
  }
  return threshold;
}

function getRuleOrThrow(rawId) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError('Invalid alert rule ID');
  const rule = db.prepare(`
    SELECT r.*, p.sku, p.name AS product_name, p.quantity AS current_quantity,
      p.reorder_level,
      COALESCE(r.threshold_quantity,p.reorder_level) AS effective_threshold
    FROM low_stock_alert_rules r JOIN products p ON p.id=r.product_id WHERE r.id=?
  `).get(id);
  if (!rule) throw new NotFoundError('Low-stock alert rule not found');
  return rule;
}

function evaluateLowStockAlerts() {
  const rules = db.prepare(`
    SELECT r.id,r.product_id,r.enabled,r.below_threshold,r.threshold_quantity,
      p.quantity,COALESCE(r.threshold_quantity,p.reorder_level) AS effective_threshold
    FROM low_stock_alert_rules r JOIN products p ON p.id=r.product_id
  `).all();
  const run = db.transaction(() => {
    let created = 0;
    for (const rule of rules) {
      if (!rule.enabled) {
        if (rule.below_threshold) db.prepare('UPDATE low_stock_alert_rules SET below_threshold=0 WHERE id=?').run(rule.id);
        continue;
      }
      const isLow = rule.quantity <= rule.effective_threshold;
      if (isLow && !rule.below_threshold) {
        db.prepare(`
          INSERT INTO low_stock_alert_events(rule_id,product_id,quantity_at_trigger,threshold_quantity)
          VALUES(?,?,?,?)
        `).run(rule.id,rule.product_id,rule.quantity,rule.effective_threshold);
        db.prepare('UPDATE low_stock_alert_rules SET below_threshold=1,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(rule.id);
        created += 1;
      } else if (!isLow && rule.below_threshold) {
        db.prepare('UPDATE low_stock_alert_rules SET below_threshold=0,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(rule.id);
      }
    }
    return created;
  });
  return { evaluated: rules.length, created: run() };
}

function listAlertData() {
  evaluateLowStockAlerts();
  const rules = db.prepare(`
    SELECT r.*,p.sku,p.name AS product_name,p.quantity AS current_quantity,
      p.reorder_level,COALESCE(r.threshold_quantity,p.reorder_level) AS effective_threshold
    FROM low_stock_alert_rules r JOIN products p ON p.id=r.product_id
    ORDER BY p.name COLLATE NOCASE
  `).all();
  const events = db.prepare(`
    SELECT e.*,p.sku,p.name AS product_name
    FROM low_stock_alert_events e JOIN products p ON p.id=e.product_id
    ORDER BY e.triggered_at DESC,e.id DESC LIMIT 100
  `).all();
  return { rules, events, unreadCount: events.filter(e => e.status === 'UNREAD').length };
}

function createRule(payload = {}) {
  const productId = Number(payload.product_id);
  if (!Number.isSafeInteger(productId) || productId <= 0) throw new ValidationError('A valid product_id is required');
  if (!db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
  const threshold = normalizeThreshold(payload.threshold_quantity);
  const enabled = payload.enabled === undefined ? 1 : (payload.enabled === true || payload.enabled === 1 ? 1 : payload.enabled === false || payload.enabled === 0 ? 0 : null);
  if (enabled === null) throw new ValidationError('enabled must be a boolean');
  try {
    const result = db.prepare('INSERT INTO low_stock_alert_rules(product_id,threshold_quantity,enabled) VALUES(?,?,?)')
      .run(productId,threshold,enabled);
    evaluateLowStockAlerts();
    return getRuleOrThrow(Number(result.lastInsertRowid));
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) throw new ConflictError('An alert rule already exists for this product');
    throw error;
  }
}

function updateRule(rawId, payload = {}) {
  const current = getRuleOrThrow(rawId);
  const threshold = payload.threshold_quantity === undefined ? current.threshold_quantity : normalizeThreshold(payload.threshold_quantity);
  const enabled = payload.enabled === undefined ? current.enabled : (payload.enabled === true || payload.enabled === 1 ? 1 : payload.enabled === false || payload.enabled === 0 ? 0 : null);
  if (enabled === null) throw new ValidationError('enabled must be a boolean');
  db.prepare(`
    UPDATE low_stock_alert_rules SET threshold_quantity=?,enabled=?,below_threshold=0,updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).run(threshold,enabled,current.id);
  evaluateLowStockAlerts();
  return getRuleOrThrow(current.id);
}

function deleteRule(rawId) {
  const current = getRuleOrThrow(rawId);
  db.prepare('DELETE FROM low_stock_alert_rules WHERE id=?').run(current.id);
  return { deleted: true, id: current.id };
}

function acknowledgeEvent(rawId) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError('Invalid alert event ID');
  const event = db.prepare('SELECT id,status FROM low_stock_alert_events WHERE id=?').get(id);
  if (!event) throw new NotFoundError('Low-stock alert event not found');
  if (event.status === 'ACKNOWLEDGED') throw new ConflictError('Alert event has already been acknowledged');
  db.prepare("UPDATE low_stock_alert_events SET status='ACKNOWLEDGED',acknowledged_at=CURRENT_TIMESTAMP WHERE id=?").run(id);
  return db.prepare('SELECT * FROM low_stock_alert_events WHERE id=?').get(id);
}

module.exports = { listAlertData, evaluateLowStockAlerts, createRule, updateRule, deleteRule, acknowledgeEvent };
