class ResearchHistoryService {
  constructor({ channelRepository, sessionRepository, statisticsRepository, patternRepository, strategyRepository, genomeRepository, reportRepository, diffEngine }) { Object.assign(this, arguments[0]); }
  getHistory(channelIdentity) {
    const channel=typeof channelIdentity==='number'?this.channelRepository.findById(channelIdentity):this.channelRepository.findByYoutubeId(channelIdentity);
    if(!channel)return [];
    return this.sessionRepository.findByChannel(channel.id).map(s=>({...s,statistics:this.statisticsRepository.findBySession(s.id)}));
  }
  compareSessions(fromSessionId,toSessionId){return this.diffEngine.compare(this.getSnapshot(fromSessionId),this.getSnapshot(toSessionId));}
  compareLatest(channelIdentity){const xs=this.getHistory(channelIdentity).filter(x=>x.status==='done');if(xs.length<2)return null;return this.compareSessions(xs[1].id,xs[0].id);}
  getSnapshot(id){const report=this.reportRepository.findBySession(id)?.report??{};return {videos:report.videos??report.data?.videos??[],statistics:this.statisticsRepository.findBySession(id)??report.statistics??{},patterns:this.patternRepository.findBySession(id),strategy:this.strategyRepository.findBySession(id)??{},genome:this.genomeRepository.findBySession(id)??{}};}
}
module.exports={ResearchHistoryService};
