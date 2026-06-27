const { SessionEntityRepository } = require('./SessionEntityRepository');
class PatternRepository extends SessionEntityRepository {
  constructor(db) { super(db, 'patterns'); }
  create(x) { const r=this.run('INSERT INTO patterns (session_id,pattern_type,score,details_json) VALUES ($session_id,$pattern_type,$score,$details_json)', {...x,details_json:this.toJson(x.details)}); return this.hydrate(this.findById(Number(r.lastInsertRowid))); }
  hydrate(row){ return row ? {...row,details:this.fromJson(row.details_json)} : null; }
  findBySession(id){ return super.findBySession(id).map(x=>this.hydrate(x)); }
}
module.exports={PatternRepository};
