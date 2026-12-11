/**
 * Shared writer for sales logs, used by the single-call form (POST /api/sales-logs)
 * and by Recap My Day (POST /api/recaps/:id/save). Call inside a db.transaction.
 */
function insertSalesLog(db, log) {
  const {
    user_id, type, stage, outcome,
    operator_name, distributor_id, distributor_name,
    manufacturer_id, presented_to, activity_date, notes,
    clients = [],
  } = log;

  const logId = db.prepare(`
    INSERT INTO sales_logs
      (user_id, type, stage, outcome, operator_name, distributor_id, distributor_name,
       manufacturer_id, presented_to, activity_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    user_id || null, type, stage || 'planning', outcome || null,
    operator_name || null, distributor_id || null, distributor_name || null,
    manufacturer_id || null, presented_to || null,
    activity_date || new Date().toISOString().slice(0, 10),
    notes || null,
  ).lastInsertRowid;

  clients.forEach((client, idx) => {
    if (!client.client_name?.trim()) return;
    const clientId = db.prepare(`
      INSERT INTO sales_log_clients (sales_log_id, client_number, client_name)
      VALUES (?, ?, ?)
    `).run(logId, client.client_number || idx + 1, client.client_name.trim()).lastInsertRowid;

    for (const p of (client.products || [])) {
      if (!p.product_name?.trim()) continue;
      db.prepare(`
        INSERT INTO sales_log_products (client_id, product_id, product_name, result, weekly_volume, loss_reason)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        clientId,
        p.product_id || null,
        p.product_name.trim(),
        p.result || 'pending',
        p.weekly_volume !== '' && p.weekly_volume != null ? Number(p.weekly_volume) : null,
        p.result === 'no_sale' && p.loss_reason ? p.loss_reason : null,
      );
    }
  });

  return logId;
}

module.exports = { insertSalesLog };
