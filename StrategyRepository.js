const { SessionEntityRepository } = require('./SessionEntityRepository');
class StrategyRepository extends SessionEntityRepository {
  constructor(db){super(db,'strategies');}
  findBySession(id){return this.get('SELECT * FROM strategies WHERE session_id=$id',{id});}
  create(x){const r=this.run('INSERT INTO strategies (session_id,primary_strategy,secondary_strategy,confidence) VALUES ($session_id,$primary_strategy,$secondary_strategy,$confidence)',{...x,secondary_strategy:x.secondary_strategy??null});return this.findById(Number(r.lastInsertRowid));}
}
module.exports={StrategyRepository};
