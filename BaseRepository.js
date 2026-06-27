/**
 * repositories/BaseRepository.js
 *
 * Shared infrastructure for all repositories.
 * Provides:
 *   - Parameterized query execution helpers
 *   - now() timestamp in ISO-8601
 *   - JSON encode/decode utilities
 *   - A small query builder for safe WHERE clauses
 *
 * PostgreSQL migration path:
 *   Replace this.db.prepare(sql).run/get/all(params) with
 *   pool.query(sql, paramsArray). The rest of each repository stays identical.
 */

class BaseRepository {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   * @param {string} tableName
   */
  constructor(db, tableName) {
    this.db = db;
    this.tableName = tableName;
  }

  // ─── Timestamp ────────────────────────────────────────────────────────────

  /** @returns {string} ISO-8601 UTC string */
  now() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  // ─── JSON helpers ─────────────────────────────────────────────────────────

  /** @param {any} value @returns {string} */
  toJson(value) {
    return JSON.stringify(value ?? null);
  }

  /** @param {string|null} text @returns {any} */
  fromJson(text) {
    if (text === null || text === undefined) return null;
    try { return JSON.parse(text); } catch { return null; }
  }

  // ─── Core query executors ─────────────────────────────────────────────────

  /**
   * Run a write statement (INSERT / UPDATE / DELETE).
   * @param {string} sql
   * @param {Object|any[]} params
   * @returns {{ changes: number, lastInsertRowid: number }}
   */
  run(sql, params = {}) {
    const stmt = this.db.prepare(sql);
    return stmt.run(params);
  }

  /**
   * Fetch one row or null.
   * @param {string} sql
   * @param {Object|any[]} params
   * @returns {Object|null}
   */
  get(sql, params = {}) {
    const stmt = this.db.prepare(sql);
    return stmt.get(params) ?? null;
  }

  /**
   * Fetch all matching rows.
   * @param {string} sql
   * @param {Object|any[]} params
   * @returns {Object[]}
   */
  all(sql, params = {}) {
    const stmt = this.db.prepare(sql);
    return stmt.all(params);
  }

  // ─── Generic CRUD helpers ─────────────────────────────────────────────────

  /**
   * Find a single row by primary key.
   * @param {number} id
   * @returns {Object|null}
   */
  findById(id) {
    return this.get(
      `SELECT * FROM ${this.tableName} WHERE id = $id`,
      { id }
    );
  }

  /**
   * Delete a row by primary key.
   * @param {number} id
   * @returns {boolean} true if a row was deleted
   */
  delete(id) {
    const result = this.run(
      `DELETE FROM ${this.tableName} WHERE id = $id`,
      { id }
    );
    return result.changes > 0;
  }

  /**
   * Count all rows in the table.
   * @returns {number}
   */
  count() {
    const row = this.get(`SELECT COUNT(*) AS n FROM ${this.tableName}`, {});
    return row?.n ?? 0;
  }

  // ─── Transaction helper ───────────────────────────────────────────────────

  /**
   * Execute a function inside a SQLite transaction.
   * On error the transaction is rolled back automatically.
   * @param {() => any} fn
   * @returns {any} return value of fn
   */
  transaction(fn) {
    // node:sqlite uses this pattern for transactions
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}

module.exports = { BaseRepository };
