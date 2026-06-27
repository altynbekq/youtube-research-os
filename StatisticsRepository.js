const { SessionEntityRepository } = require('./SessionEntityRepository');
class StatisticsRepository extends SessionEntityRepository {
  constructor(db) { super(db, 'statistics'); }
  findBySession(id) { return this.get('SELECT * FROM statistics WHERE session_id = $id', { id }); }
  create(x) {
    const r = this.run(`INSERT INTO statistics (session_id,avg_views,median_views,avg_duration,upload_frequency,growth_rate)
      VALUES ($session_id,$avg_views,$median_views,$avg_duration,$upload_frequency,$growth_rate)`, { ...x, avg_duration:x.avg_duration??null, upload_frequency:x.upload_frequency??null, growth_rate:x.growth_rate??null });
    return this.findById(Number(r.lastInsertRowid));
  }
}
module.exports = { StatisticsRepository };
