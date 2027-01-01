export async function generateBusinessId(entityType, conn) {
  if (!['TKT', 'INC', 'AST', 'HND'].includes(entityType)) {
    throw new Error(`Unsupported sequence entity type: ${entityType}`);
  }

  const year = new Date().getUTCFullYear();

  await conn.execute(
    'INSERT IGNORE INTO id_sequences (entity_type, year_num, current_value) VALUES (?, ?, 0)',
    [entityType, year]
  );

  const [rows] = await conn.execute(
    'SELECT current_value FROM id_sequences WHERE entity_type = ? AND year_num = ? FOR UPDATE',
    [entityType, year]
  );

  const nextVal = Number(rows[0]?.current_value || 0) + 1;

  await conn.execute(
    'UPDATE id_sequences SET current_value = ? WHERE entity_type = ? AND year_num = ?',
    [nextVal, entityType, year]
  );

  return `${entityType}-${year}-${String(nextVal).padStart(4, '0')}`;
}
