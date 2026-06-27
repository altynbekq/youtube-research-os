const { SessionEntityRepository } = require('./SessionEntityRepository');
class OpportunityRepository extends SessionEntityRepository {
 constructor(db){super(db,'opportunities');}
 create(x){const r=this.run('INSERT INTO opportunities (session_id,title,priority,reason,confidence) VALUES ($session_id,$title,$priority,$reason,$confidence)',x);return this.findById(Number(r.lastInsertRowid));}
}
module.exports={OpportunityRepository};
