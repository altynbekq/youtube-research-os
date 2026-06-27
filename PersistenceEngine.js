class PersistenceEngine {
  constructor({ db, channelRepository, videoRepository, sessionRepository, statisticsRepository, patternRepository, strategyRepository, outlierRepository, opportunityRepository, genomeRepository, reportRepository }) {
    Object.assign(this, { db, channelRepository, videoRepository, sessionRepository, statisticsRepository, patternRepository, strategyRepository, outlierRepository, opportunityRepository, genomeRepository, reportRepository });
  }

  persist({ channel, videos = [], statistics = {}, patterns = [], strategy = {}, outliers = [], opportunities = [], genome = {}, report, markdown = '', versions = {} }) {
    const started = Date.now();
    this.db.exec('BEGIN');
    try {
      const savedChannel = this.channelRepository.upsert(channel).channel;
      const videoMap = new Map();
      for (const item of videos) {
        const saved = this.videoRepository.upsert({ ...item, channel_id: savedChannel.id }).video;
        videoMap.set(item.youtube_video_id, saved);
      }
      const session = this.sessionRepository.create({ channel_id: savedChannel.id, engine_version: versions.engine, genome_version: versions.genome, analysis_version: versions.analysis });
      this.statisticsRepository.create({ session_id: session.id, ...statistics });
      for (const p of patterns) this.patternRepository.create({ session_id: session.id, pattern_type: p.pattern_type ?? p.type, score: p.score ?? strengthScore(p.strength), details: p.details ?? p });
      const detected = strategy.detected ?? [];
      this.strategyRepository.create({ session_id: session.id, primary_strategy: strategy.primary_strategy ?? strategy.primary?.[0]?.strategy ?? detected[0]?.strategy ?? 'unknown', secondary_strategy: strategy.secondary_strategy ?? strategy.secondary?.[0]?.strategy ?? detected[1]?.strategy ?? null, confidence: strategy.confidence ?? detected[0]?.pct ?? 0 });
      for (const o of normalizeOutliers(outliers)) {
        const video = videoMap.get(o.youtube_video_id ?? o.videoId ?? o.id);
        if (video) this.outlierRepository.create({ session_id: session.id, video_id: video.id, reasons: o.reasons ?? o.reason ?? [], score: o.score ?? o.multiplier ?? 0 });
      }
      for (const o of opportunities) this.opportunityRepository.create({ session_id: session.id, title: o.title ?? o.idea, priority: o.priority ?? o.potential ?? 'medium', reason: o.reason ?? o.rationale ?? '', confidence: o.confidence ?? 0 });
      this.genomeRepository.create({ session_id: session.id, ...genome });
      this.reportRepository.create({ session_id: session.id, json: report, markdown });
      const done = this.sessionRepository.markDone(session.id, Date.now() - started);
      this.db.exec('COMMIT');
      return done;
    } catch (error) {
      try { this.db.exec('ROLLBACK'); } catch (_) {}
      throw error;
    }
  }
}
function strengthScore(x){ return ({strong:100,moderate:65,weak:35})[x] ?? 0; }
function normalizeOutliers(x){ return Array.isArray(x) ? x : (x.reasoned ?? x.outliers ?? []); }
module.exports={PersistenceEngine};
