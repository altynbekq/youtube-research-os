const { SessionEntityRepository } = require('./SessionEntityRepository');
class OutlierRepository extends SessionEntityRepository {
 constructor(db){super(db,'outliers');}
 create(x){const r=this.run('INSERT INTO outliers (session_id,video_id,reason,score) VALUES ($session_id,$video_id,$reason,$score)',{...x,reason:this.toJson(x.reasons??x.reason??[])});return this.hydrate(this.findById(Number(r.lastInsertRowid)));}
 hydrate(row){return row?{...row,reasons:this.fromJson(row.reason)??[]}:null;}
 findBySession(id){return super.findBySession(id).map(x=>this.hydrate(x));}
}
module.exports={OutlierRepository};
