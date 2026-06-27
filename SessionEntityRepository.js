const { BaseRepository } = require('./BaseRepository');

class SessionEntityRepository extends BaseRepository {
  findBySession(sessionId) {
    return this.all(`SELECT * FROM ${this.tableName} WHERE session_id = $session_id ORDER BY id`, { session_id: sessionId });
  }

  deleteBySession(sessionId) {
    return this.run(`DELETE FROM ${this.tableName} WHERE session_id = $session_id`, { session_id: sessionId }).changes;
  }
}

module.exports = { SessionEntityRepository };
