class DiffEngine {
  compare(before, after) {
    const oldVideos=indexVideos(before.videos), newVideos=indexVideos(after.videos);
    const oldPatterns=indexPatterns(before.patterns), newPatterns=indexPatterns(after.patterns);
    return {
      addedVideos: [...newVideos.keys()].filter(k=>!oldVideos.has(k)).map(k=>newVideos.get(k)),
      removedVideos: [...oldVideos.keys()].filter(k=>!newVideos.has(k)).map(k=>oldVideos.get(k)),
      growth: metricDiff(before.statistics, after.statistics),
      newPatterns: [...newPatterns.keys()].filter(k=>!oldPatterns.has(k)).map(k=>newPatterns.get(k)),
      lostPatterns: [...oldPatterns.keys()].filter(k=>!newPatterns.has(k)).map(k=>oldPatterns.get(k)),
      strategyChanges: changedFields(before.strategy, after.strategy),
      genomeChanges: changedFields(before.genome, after.genome),
      recommendations: buildRecommendations(before, after),
    };
  }
}
function videoKey(v){return String(v.youtube_video_id??v.videoId??v.id);}
function indexVideos(xs=[]){return new Map(xs.map(x=>[videoKey(x),x]));}
function patternKey(x){return `${x.pattern_type??x.type}:${JSON.stringify(x.details??x.detail??x.title??'')}`;}
function indexPatterns(xs=[]){return new Map(xs.map(x=>[patternKey(x),x]));}
function metricDiff(a={},b={}){const keys=['avg_views','median_views','avg_duration','upload_frequency','growth_rate'];return Object.fromEntries(keys.map(k=>[k,{before:a?.[k]??null,after:b?.[k]??null,delta:(b?.[k]??0)-(a?.[k]??0)}]));}
function changedFields(a={},b={}){const out={};for(const k of new Set([...Object.keys(a??{}),...Object.keys(b??{})]))if(!['id','session_id'].includes(k)&&JSON.stringify(a?.[k])!==JSON.stringify(b?.[k]))out[k]={before:a?.[k]??null,after:b?.[k]??null};return out;}
function buildRecommendations(a,b){const r=[];if((b.statistics?.avg_views??0)<(a.statistics?.avg_views??0))r.push('Investigate the decline in average views.');if((b.statistics?.upload_frequency??0)>(a.statistics?.upload_frequency??0))r.push('Publishing intervals increased; review cadence consistency.');if(Object.keys(changedFields(a.strategy,b.strategy)).length)r.push('Validate the new strategy against the latest top-performing videos.');return r;}
module.exports={DiffEngine};
