const { SessionEntityRepository } = require('./SessionEntityRepository');
class ReportRepository extends SessionEntityRepository {
 constructor(db){super(db,'reports');}
 hydrate(row){return row?{...row,report:this.fromJson(row.json)}:null;}
 findBySession(id){return this.hydrate(this.get('SELECT * FROM reports WHERE session_id=$id',{id}));}
 create(x){const r=this.run('INSERT INTO reports (session_id,json,markdown) VALUES ($session_id,$json,$markdown)',{session_id:x.session_id,json:this.toJson(x.json),markdown:x.markdown??''});return this.hydrate(this.findById(Number(r.lastInsertRowid)));}
}
module.exports={ReportRepository};
