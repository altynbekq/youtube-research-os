const { SessionEntityRepository } = require('./SessionEntityRepository');
class GenomeRepository extends SessionEntityRepository {
 constructor(db){super(db,'genomes');}
 findBySession(id){return this.get('SELECT * FROM genomes WHERE session_id=$id',{id});}
 create(x){const keys=['session_id','storytelling','education','humor','conflict','information_density','publishing_rhythm','title_style','thumbnail_style','video_pace'];const p=Object.fromEntries(keys.map(k=>[k,x[k]??null]));const r=this.run(`INSERT INTO genomes (${keys.join(',')}) VALUES (${keys.map(k=>'$'+k).join(',')})`,p);return this.findById(Number(r.lastInsertRowid));}
}
module.exports={GenomeRepository};
