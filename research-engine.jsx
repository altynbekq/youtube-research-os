import { useState, useCallback, useMemo } from "react";

// ─── SERVICES ─────────────────────────────────────────────────────────────────

// ChannelCollector — resolves channel URL/handle to channel data
const ChannelCollector = {
  extractIdentifier(input) {
    input = input.trim();
    const patterns = [
      { re: /youtube\.com\/@([^/?&]+)/, type: "handle" },
      { re: /youtube\.com\/c\/([^/?&]+)/, type: "handle" },
      { re: /youtube\.com\/channel\/(UC[^/?&]+)/, type: "id" },
      { re: /youtube\.com\/user\/([^/?&]+)/, type: "user" },
      { re: /^@(.+)$/, type: "handle" },
      { re: /^(UC[A-Za-z0-9_-]{22})$/, type: "id" },
    ];
    for (const { re, type } of patterns) {
      const m = input.match(re);
      if (m) return { value: m[1], type };
    }
    return { value: input.replace(/^@/, ""), type: "handle" };
  },

  async fetch(apiKey, identifier) {
    const { value, type } = identifier;
    let params;
    if (type === "id") {
      params = `id=${value}`;
    } else if (type === "handle") {
      params = `forHandle=@${encodeURIComponent(value.replace(/^@/, ""))}`;
    } else {
      params = `forUsername=${encodeURIComponent(value)}`;
    }
    const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&${params}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Channel API error ${res.status}`);
    const data = await res.json();
    if (!data.items?.length) throw new Error("Channel not found");
    return data.items[0];
  },
};

// VideoCollector — fetches video list + stats from uploads playlist
const VideoCollector = {
  async fetchAll(apiKey, uploadsPlaylistId, maxVideos = 50) {
    const videos = [];
    let pageToken = "";
    while (videos.length < maxVideos) {
      const limit = Math.min(50, maxVideos - videos.length);
      let url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${uploadsPlaylistId}&maxResults=${limit}&key=${apiKey}`;
      if (pageToken) url += `&pageToken=${pageToken}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Playlist API error ${res.status}`);
      const data = await res.json();
      videos.push(...(data.items || []));
      if (!data.nextPageToken || videos.length >= maxVideos) break;
      pageToken = data.nextPageToken;
    }
    return videos;
  },

  async fetchStats(apiKey, videoIds) {
    const chunks = [];
    for (let i = 0; i < videoIds.length; i += 50) {
      chunks.push(videoIds.slice(i, i + 50));
    }
    const results = [];
    for (const chunk of chunks) {
      const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics,contentDetails,snippet&id=${chunk.join(",")}&key=${apiKey}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Video stats API error ${res.status}`);
      const data = await res.json();
      results.push(...(data.items || []));
    }
    return results;
  },
};

// StatisticsAnalyzer — deterministic stats from raw video data
const StatisticsAnalyzer = {
  analyze(videos) {
    if (!videos.length) return null;
    const sorted = [...videos].sort((a, b) => b.viewCount - a.viewCount);
    const views = videos.map((v) => v.viewCount);
    const durations = videos.map((v) => v.durationSeconds).filter(Boolean);
    const total = views.reduce((s, v) => s + v, 0);
    const avg = total / views.length;
    const median = [...views].sort((a, b) => a - b)[Math.floor(views.length / 2)];

    // Upload frequency
    const dates = videos.map((v) => new Date(v.publishedAt)).sort((a, b) => a - b);
    let avgGapDays = null;
    if (dates.length >= 2) {
      const totalMs = dates[dates.length - 1] - dates[0];
      avgGapDays = totalMs / (1000 * 60 * 60 * 24) / (dates.length - 1);
    }

    // Per-year breakdown
    const byYear = {};
    videos.forEach((v) => {
      const y = new Date(v.publishedAt).getFullYear();
      byYear[y] = (byYear[y] || 0) + 1;
    });

    return {
      totalVideos: videos.length,
      totalViews: total,
      avgViews: Math.round(avg),
      medianViews: median,
      maxViews: sorted[0]?.viewCount ?? 0,
      minViews: sorted[sorted.length - 1]?.viewCount ?? 0,
      avgDurationSeconds: durations.length
        ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
        : null,
      uploadFrequencyDays: avgGapDays ? Math.round(avgGapDays * 10) / 10 : null,
      videosByYear: byYear,
      top10: sorted.slice(0, 10),
      bottom5: sorted.slice(-5).reverse(),
    };
  },
};

// TitleAnalyzer — word frequency, patterns, common structures
const TitleAnalyzer = {
  STOP_WORDS: new Set([
    "a","an","the","and","or","but","in","on","at","to","for","of","with",
    "by","from","up","is","are","was","were","be","been","have","has","had",
    "do","does","did","will","would","could","should","may","might","i","you",
    "he","she","it","we","they","my","your","his","her","its","our","their",
    "this","that","these","those","как","что","в","на","с","по","из","за",
    "и","а","но","не","до","при","к","о","об","от","через","для",
  ]),

  analyze(videos) {
    const titles = videos.map((v) => v.title);
    const wordFreq = {};
    const bigramFreq = {};

    titles.forEach((title) => {
      const words = title
        .toLowerCase()
        .replace(/[^\w\sа-яё]/gi, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !this.STOP_WORDS.has(w));

      words.forEach((w) => { wordFreq[w] = (wordFreq[w] || 0) + 1; });
      for (let i = 0; i < words.length - 1; i++) {
        const bg = `${words[i]} ${words[i + 1]}`;
        bigramFreq[bg] = (bigramFreq[bg] || 0) + 1;
      }
    });

    const topWords = Object.entries(wordFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([word, count]) => ({ word, count, pct: Math.round((count / titles.length) * 100) }));

    const topBigrams = Object.entries(bigramFreq)
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([phrase, count]) => ({ phrase, count }));

    // Structural patterns
    const patterns = {
      hasNumber: titles.filter((t) => /\d/.test(t)).length,
      hasQuestion: titles.filter((t) => /\?/.test(t)).length,
      hasParentheses: titles.filter((t) => /\(|\[/.test(t)).length,
      allCaps: titles.filter((t) => t === t.toUpperCase() && t.length > 5).length,
      hasEmoji: titles.filter((t) => /\p{Emoji}/u.test(t)).length,
      avgTitleLength: Math.round(titles.reduce((s, t) => s + t.length, 0) / titles.length),
    };

    return { topWords, topBigrams, patterns };
  },
};

// TopicAnalyzer — keyword cluster-based topic categorization
const TopicAnalyzer = {
  TOPIC_SEEDS: {
    "Tech & Dev": ["code","coding","programming","software","developer","react","python","javascript","html","css","api","app","tech","tutorial","computer","linux","web","frontend","backend","database","machine learning","ai","нейросеть","программирование"],
    "Business & Finance": ["money","business","invest","trading","stock","crypto","bitcoin","finance","income","profit","revenue","startup","entrepreneur","marketing","sales","бизнес","деньги","инвестиции"],
    "Gaming": ["game","gaming","gameplay","playthrough","minecraft","fortnite","roblox","esport","gamer","stream","let's play","игра","игры"],
    "Lifestyle & Vlog": ["vlog","day in","life","morning","routine","travel","trip","travel","vacation","lifestyle","жизнь","влог","путешествие"],
    "Education": ["how to","learn","lesson","course","study","education","explain","science","history","math","physics","biology","обучение","урок","как"],
    "Fitness & Health": ["workout","fitness","gym","exercise","diet","health","muscle","run","yoga","sport","здоровье","тренировка","фитнес"],
    "Food & Cooking": ["recipe","cook","food","kitchen","bake","restaurant","meal","dish","вкусно","рецепт","кухня","готовить"],
    "Entertainment": ["funny","comedy","prank","challenge","reaction","meme","entertainment","развлечение","юмор","приколы"],
    "News & Politics": ["news","politics","election","government","world","current events","новости","политика"],
    "Science & Nature": ["science","experiment","nature","planet","space","animal","biology","chemistry","наука","природа","эксперимент"],
  },

  analyze(videos) {
    const titleText = videos.map((v) => v.title.toLowerCase()).join(" ");
    const scores = {};
    for (const [topic, seeds] of Object.entries(this.TOPIC_SEEDS)) {
      let hits = 0;
      seeds.forEach((seed) => {
        const re = new RegExp(seed, "gi");
        hits += (titleText.match(re) || []).length;
      });
      scores[topic] = hits;
    }
    const total = Object.values(scores).reduce((s, v) => s + v, 0) || 1;
    return Object.entries(scores)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([topic, count]) => ({ topic, count, pct: Math.round((count / total) * 100) }))
      .slice(0, 6);
  },
};

// ReportBuilder — assembles hypotheses from all analyzer outputs
const ReportBuilder = {
  buildHypotheses(stats, titleAnalysis, topics, channel) {
    const h = [];

    if (stats.uploadFrequencyDays) {
      if (stats.uploadFrequencyDays <= 3)
        h.push("Высокая частота публикаций (каждые " + stats.uploadFrequencyDays + " д.) — ставка на алгоритм и постоянное присутствие.");
      else if (stats.uploadFrequencyDays <= 7)
        h.push("Еженедельный ритм публикаций — баланс между регулярностью и качеством.");
      else
        h.push("Низкая частота публикаций (" + stats.uploadFrequencyDays + " д.) — вероятно, ставка на качество и лонгриды.");
    }

    if (stats.avgDurationSeconds) {
      const min = Math.round(stats.avgDurationSeconds / 60);
      if (min < 5) h.push("Короткий формат (ср. " + min + " мин) — Shorts-стратегия или быстрые туториалы.");
      else if (min < 15) h.push("Средний формат (ср. " + min + " мин) — оптимально для YouTube алгоритма.");
      else h.push("Длинный формат (ср. " + min + " мин) — аудитория лояльна, нишевый продукт.");
    }

    const ratio = stats.maxViews / (stats.avgViews || 1);
    if (ratio > 20) h.push("Высокая волатильность просмотров (разброс ×" + Math.round(ratio) + ") — несколько вирусных хитов среди среднего контента.");
    else if (ratio < 3) h.push("Стабильная аудитория — просмотры ровные, нет ярко выраженных хитов.");

    if (titleAnalysis.patterns.hasNumber / titleAnalysis.patterns.avgTitleLength > 0.3)
      h.push("Активное использование цифр в заголовках — сигнал доверия и структурированности.");
    if (titleAnalysis.patterns.hasQuestion > stats.totalVideos * 0.2)
      h.push("Частые вопросы в заголовках — работа с запросным намерением зрителей.");

    if (topics[0]?.pct > 50)
      h.push("Узкая тематическая ниша (" + topics[0].topic + ") — вертикальный канал с четкой аудиторией.");
    else if (topics.length >= 3)
      h.push("Смешанная тематика — диверсификация контента или неопределенное позиционирование.");

    if (h.length === 0) h.push("Недостаточно данных для построения гипотез. Проанализируйте больше видео.");
    return h;
  },
};

// ─── UTILITIES ────────────────────────────────────────────────────────────────

function parseDuration(iso) {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] || 0) * 3600) + (parseInt(m[2] || 0) * 60) + parseInt(m[3] || 0);
}

function fmtDuration(sec) {
  if (!sec) return "—";
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function fmtNum(n) {
  if (n === undefined || n === null) return "—";
  if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}

function fmtFreq(days) {
  if (!days) return "—";
  if (days < 1) return "несколько раз в день";
  if (days < 2) return "ежедневно";
  if (days < 4) return `раз в ${Math.round(days)} дня`;
  if (days < 8) return "раз в неделю";
  if (days < 16) return "раз в 2 недели";
  return `раз в ~${Math.round(days)} дней`;
}

// ─── ANALYSIS ORCHESTRATOR ───────────────────────────────────────────────────

async function runAnalysis(apiKey, channelInput, maxVideos, onProgress) {
  onProgress("Определяем канал…", 5);
  const id = ChannelCollector.extractIdentifier(channelInput);
  const channelRaw = await ChannelCollector.fetch(apiKey, id);

  const uploadsId = channelRaw.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) throw new Error("Не удалось найти плейлист видео канала");

  onProgress("Загружаем список видео…", 20);
  const playlistItems = await VideoCollector.fetchAll(apiKey, uploadsId, maxVideos);
  const videoIds = playlistItems.map((i) => i.contentDetails.videoId);

  onProgress(`Загружаем статистику ${videoIds.length} видео…`, 40);
  const videoDetails = await VideoCollector.fetchStats(apiKey, videoIds);

  onProgress("Анализируем данные…", 75);
  const videos = videoDetails.map((v) => ({
    id: v.id,
    title: v.snippet.title,
    publishedAt: v.snippet.publishedAt,
    viewCount: parseInt(v.statistics.viewCount || 0),
    likeCount: parseInt(v.statistics.likeCount || 0),
    commentCount: parseInt(v.statistics.commentCount || 0),
    durationSeconds: parseDuration(v.contentDetails.duration),
    thumbnail: v.snippet.thumbnails?.medium?.url,
    description: v.snippet.description?.slice(0, 200),
  }));

  const channel = {
    id: channelRaw.id,
    title: channelRaw.snippet.title,
    description: channelRaw.snippet.description,
    thumbnail: channelRaw.snippet.thumbnails?.medium?.url,
    subscriberCount: parseInt(channelRaw.statistics.subscriberCount || 0),
    totalViews: parseInt(channelRaw.statistics.viewCount || 0),
    videoCount: parseInt(channelRaw.statistics.videoCount || 0),
    country: channelRaw.snippet.country,
    publishedAt: channelRaw.snippet.publishedAt,
  };

  onProgress("Строим отчёт…", 90);
  const stats = StatisticsAnalyzer.analyze(videos);
  const titleAnalysis = TitleAnalyzer.analyze(videos);
  const topics = TopicAnalyzer.analyze(videos);
  const hypotheses = ReportBuilder.buildHypotheses(stats, titleAnalysis, topics, channel);

  onProgress("Готово!", 100);
  return { channel, videos, stats, titleAnalysis, topics, hypotheses };
}

// ─── UI COMPONENTS ───────────────────────────────────────────────────────────

function StatCard({ label, value, sub }) {
  return (
    <div style={{ background: "var(--surface-1)", borderRadius: "var(--radius)", padding: "14px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 500, color: "var(--text-primary)", lineHeight: 1.2 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function TopVideoRow({ video, rank }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "0.5px solid var(--border)" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-muted)", minWidth: 20, textAlign: "right" }}>{rank}</span>
      {video.thumbnail && (
        <img src={video.thumbnail} alt="" style={{ width: 80, height: 45, objectFit: "cover", borderRadius: 4, flexShrink: 0 }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          <a href={`https://youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer"
             style={{ color: "var(--text-accent)", textDecoration: "none" }}>{video.title}</a>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
          {new Date(video.publishedAt).toLocaleDateString("ru-RU")} · {fmtDuration(video.durationSeconds)}
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-primary)" }}>{fmtNum(video.viewCount)}</div>
        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>просм.</div>
      </div>
    </div>
  );
}

function WordCloud({ words }) {
  const max = words[0]?.count || 1;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, lineHeight: 1 }}>
      {words.map(({ word, count, pct }) => {
        const size = 11 + Math.round((count / max) * 12);
        const opacity = 0.5 + (count / max) * 0.5;
        return (
          <span key={word} title={`${count} раз (${pct}% видео)`}
            style={{ fontSize: size, fontWeight: count > max * 0.5 ? 500 : 400,
                     color: `color-mix(in srgb, var(--text-accent) ${Math.round(opacity * 100)}%, var(--text-muted))`,
                     cursor: "default", lineHeight: 1.6 }}>
            {word}
          </span>
        );
      })}
    </div>
  );
}

function BarChart({ data, labelKey, valueKey, color = "var(--text-accent)", maxLabel }) {
  const max = Math.max(...data.map((d) => d[valueKey])) || 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {data.map((d) => (
        <div key={d[labelKey]} style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 12, color: "var(--text-secondary)", width: 90, flexShrink: 0, textAlign: "right", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
               title={d[labelKey]}>{d[labelKey]}</div>
          <div style={{ flex: 1, background: "var(--surface-1)", borderRadius: 3, height: 18, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${(d[valueKey] / max) * 100}%`,
                          background: color, borderRadius: 3, opacity: 0.75, transition: "width 0.4s" }} />
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", width: 36, flexShrink: 0 }}>
            {maxLabel ? `${d[valueKey]}%` : d[valueKey]}
          </div>
        </div>
      ))}
    </div>
  );
}

function YearActivity({ byYear }) {
  const years = Object.entries(byYear).sort((a, b) => a[0] - b[0]);
  const max = Math.max(...years.map(([, v]) => v));
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 60 }}>
      {years.map(([year, count]) => (
        <div key={year} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, flex: 1 }}>
          <div style={{ width: "100%", background: "var(--text-accent)", borderRadius: "3px 3px 0 0",
                        height: `${Math.round((count / max) * 44) + 4}px`, opacity: 0.7, minHeight: 4 }} title={`${year}: ${count} видео`} />
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{year}</div>
        </div>
      ))}
    </div>
  );
}

function Section({ title, children, accent }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        {accent && <div style={{ width: 3, height: 18, background: "var(--text-accent)", borderRadius: 2 }} />}
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 500, color: "var(--text-primary)" }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

function ArchDiagram() {
  const services = [
    { id: "cc", label: "Channel\nCollector", color: "#3B8BD4", desc: "Resolve URL → channel ID + metadata" },
    { id: "vc", label: "Video\nCollector", color: "#1D9E75", desc: "Playlist → video IDs + stats" },
    { id: "tc", label: "Transcript\nCollector", color: "#D4537E", desc: "Captions API → text per video" },
    { id: "sa", label: "Statistics\nAnalyzer", color: "#BA7517", desc: "Views, duration, frequency" },
    { id: "ta", label: "Title\nAnalyzer", color: "#7F77DD", desc: "Word freq, bigrams, patterns" },
    { id: "toa", label: "Topic\nAnalyzer", color: "#D85A30", desc: "Keyword clusters → categories" },
    { id: "rb", label: "Report\nBuilder", color: "#639922", desc: "Assembles all outputs → hypotheses" },
  ];
  return (
    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
        {services.slice(0, 3).map((s) => (
          <div key={s.id} style={{ background: "var(--surface-1)", borderRadius: 8, padding: "10px 12px",
                                    borderLeft: `3px solid ${s.color}` }}>
            <div style={{ fontWeight: 500, color: "var(--text-primary)", fontSize: 13, whiteSpace: "pre-line" }}>{s.label}</div>
            <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>{s.desc}</div>
          </div>
        ))}
      </div>
      <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 11, marginBottom: 8 }}>↓ передают структурированные данные ↓</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
        {services.slice(3, 6).map((s) => (
          <div key={s.id} style={{ background: "var(--surface-1)", borderRadius: 8, padding: "10px 12px",
                                    borderLeft: `3px solid ${s.color}` }}>
            <div style={{ fontWeight: 500, color: "var(--text-primary)", fontSize: 13, whiteSpace: "pre-line" }}>{s.label}</div>
            <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>{s.desc}</div>
          </div>
        ))}
      </div>
      <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 11, marginBottom: 8 }}>↓ все в ReportBuilder ↓</div>
      <div style={{ background: "var(--surface-1)", borderRadius: 8, padding: "10px 12px",
                    borderLeft: `3px solid ${services[6].color}`, maxWidth: 300, margin: "0 auto" }}>
        <div style={{ fontWeight: 500, color: "var(--text-primary)", fontSize: 13 }}>{services[6].label}</div>
        <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>{services[6].desc}</div>
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────

export default function ResearchEngine() {
  const [apiKey, setApiKey] = useState("");
  const [channelInput, setChannelInput] = useState("");
  const [maxVideos, setMaxVideos] = useState(50);
  const [state, setState] = useState("idle"); // idle | loading | done | error
  const [progress, setProgress] = useState({ msg: "", pct: 0 });
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [showArch, setShowArch] = useState(false);

  const onProgress = useCallback((msg, pct) => {
    setProgress({ msg, pct });
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!apiKey.trim() || !channelInput.trim()) return;
    setState("loading");
    setError("");
    setReport(null);
    try {
      const result = await runAnalysis(apiKey.trim(), channelInput.trim(), maxVideos, onProgress);
      setReport(result);
      setState("done");
      setActiveTab("overview");
    } catch (e) {
      setError(e.message || "Неизвестная ошибка");
      setState("error");
    }
  }, [apiKey, channelInput, maxVideos, onProgress]);

  const topicColors = ["var(--text-accent)", "#1D9E75", "#D85A30", "#7F77DD", "#BA7517", "#D4537E"];

  return (
    <div style={{ fontFamily: "var(--font-sans)", color: "var(--text-primary)", maxWidth: 780, margin: "0 auto", padding: "0 0 48px" }}>

      {/* Header */}
      <div style={{ padding: "24px 0 20px", borderBottom: "0.5px solid var(--border)", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 500 }}>YouTube Research Engine</h1>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 3 }}>MVP · Детерминированный анализ · v0.1</div>
          </div>
          <button onClick={() => setShowArch((v) => !v)}
            style={{ fontSize: 12, padding: "6px 12px", borderRadius: "var(--radius)", border: "0.5px solid var(--border-strong)",
                     background: "transparent", color: "var(--text-secondary)", cursor: "pointer" }}>
            {showArch ? "Скрыть архитектуру" : "Архитектура сервисов"}
          </button>
        </div>
      </div>

      {/* Architecture */}
      {showArch && (
        <div style={{ background: "var(--surface-1)", borderRadius: 12, padding: 20, marginBottom: 24, border: "0.5px solid var(--border)" }}>
          <h2 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 500 }}>Взаимодействие сервисов</h2>
          <ArchDiagram />
          <div style={{ marginTop: 16, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
            Каждый сервис принимает чётко определённые входные данные и возвращает типизированный результат.
            Сервисы независимы — можно заменить любой, не трогая остальные.
            TranscriptCollector пока не реализован (требует прокси из-за CORS).
          </div>
        </div>
      )}

      {/* Input form */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <div>
          <label style={{ fontSize: 12, color: "var(--text-secondary)", display: "block", marginBottom: 4 }}>YouTube Data API v3 key</label>
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)}
            placeholder="AIza..."
            style={{ width: "100%", boxSizing: "border-box", fontSize: 14, padding: "8px 12px",
                     borderRadius: "var(--radius)", border: "0.5px solid var(--border-strong)",
                     background: "var(--surface-2)", color: "var(--text-primary)" }} />
        </div>
        <div>
          <label style={{ fontSize: 12, color: "var(--text-secondary)", display: "block", marginBottom: 4 }}>URL или @handle канала</label>
          <input type="text" value={channelInput} onChange={(e) => setChannelInput(e.target.value)}
            placeholder="https://youtube.com/@mrwhosetheboss"
            onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
            style={{ width: "100%", boxSizing: "border-box", fontSize: 14, padding: "8px 12px",
                     borderRadius: "var(--radius)", border: "0.5px solid var(--border-strong)",
                     background: "var(--surface-2)", color: "var(--text-primary)" }} />
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ fontSize: 12, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>Видео для анализа:</label>
          {[25, 50, 100, 200].map((n) => (
            <button key={n} onClick={() => setMaxVideos(n)}
              style={{ fontSize: 12, padding: "4px 10px", borderRadius: "var(--radius)",
                       border: `0.5px solid ${maxVideos === n ? "var(--border-accent)" : "var(--border)"}`,
                       background: maxVideos === n ? "var(--bg-accent)" : "transparent",
                       color: maxVideos === n ? "var(--text-accent)" : "var(--text-secondary)", cursor: "pointer" }}>
              {n}
            </button>
          ))}
        </div>
        <button onClick={handleAnalyze} disabled={state === "loading" || !apiKey || !channelInput}
          style={{ marginLeft: "auto", padding: "8px 20px", borderRadius: "var(--radius)",
                   background: state === "loading" ? "var(--surface-1)" : "var(--fill-accent)",
                   color: state === "loading" ? "var(--text-muted)" : "var(--on-accent)",
                   border: "none", fontSize: 14, fontWeight: 500, cursor: state === "loading" ? "default" : "pointer" }}>
          {state === "loading" ? "Анализируем…" : "Analyze →"}
        </button>
      </div>

      <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 20, lineHeight: 1.5 }}>
        API ключ нужен для доступа к YouTube Data API v3. Бесплатная квота: 10,000 units/день.
        Анализ 50 видео ≈ 150 units. Ключ не передаётся никуда — только напрямую в YouTube API.
      </div>

      {/* Progress */}
      {state === "loading" && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
            <span style={{ color: "var(--text-secondary)" }}>{progress.msg}</span>
            <span style={{ color: "var(--text-muted)" }}>{progress.pct}%</span>
          </div>
          <div style={{ height: 4, background: "var(--surface-1)", borderRadius: 2 }}>
            <div style={{ height: "100%", background: "var(--fill-accent)", borderRadius: 2,
                          width: `${progress.pct}%`, transition: "width 0.3s" }} />
          </div>
        </div>
      )}

      {/* Error */}
      {state === "error" && (
        <div style={{ padding: "12px 16px", background: "var(--bg-danger)", borderRadius: "var(--radius)",
                      color: "var(--text-danger)", fontSize: 13, marginBottom: 24 }}>
          <strong>Ошибка:</strong> {error}
        </div>
      )}

      {/* Report */}
      {state === "done" && report && (() => {
        const { channel, videos, stats, titleAnalysis, topics, hypotheses } = report;

        return (
          <div>
            {/* Channel header */}
            <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 24,
                          padding: 20, background: "var(--surface-1)", borderRadius: 12, border: "0.5px solid var(--border)" }}>
              {channel.thumbnail && <img src={channel.thumbnail} alt="" style={{ width: 64, height: 64, borderRadius: "50%", flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 500 }}>
                  <a href={`https://youtube.com/channel/${channel.id}`} target="_blank" rel="noreferrer"
                     style={{ color: "var(--text-primary)", textDecoration: "none" }}>{channel.title}</a>
                </h2>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {fmtNum(channel.subscriberCount)} подписчиков · {fmtNum(channel.videoCount)} видео ·
                  {channel.country ? ` ${channel.country} · ` : " "}
                  с {new Date(channel.publishedAt).getFullYear()}
                </div>
                {channel.description && (
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 6,
                                overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                    {channel.description}
                  </div>
                )}
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>проанализировано</div>
                <div style={{ fontSize: 22, fontWeight: 500 }}>{videos.length}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>видео</div>
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display: "flex", gap: 0, borderBottom: "0.5px solid var(--border)", marginBottom: 24 }}>
              {[["overview","Обзор"],["videos","Топ видео"],["titles","Заголовки"],["topics","Темы"],["hypotheses","Гипотезы"]].map(([key, label]) => (
                <button key={key} onClick={() => setActiveTab(key)}
                  style={{ padding: "8px 16px", border: "none", background: "transparent",
                           fontSize: 13, fontWeight: activeTab === key ? 500 : 400,
                           color: activeTab === key ? "var(--text-primary)" : "var(--text-secondary)",
                           borderBottom: `2px solid ${activeTab === key ? "var(--fill-accent)" : "transparent"}`,
                           cursor: "pointer", transition: "all 0.15s" }}>
                  {label}
                </button>
              ))}
            </div>

            {/* Tab: Overview */}
            {activeTab === "overview" && (
              <div>
                <Section title="Общая статистика" accent>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 20 }}>
                    <StatCard label="Ср. просмотры" value={fmtNum(stats.avgViews)} sub={`медиана: ${fmtNum(stats.medianViews)}`} />
                    <StatCard label="Топ видео" value={fmtNum(stats.maxViews)} sub="просмотров" />
                    <StatCard label="Ср. длина" value={fmtDuration(stats.avgDurationSeconds)} sub="на видео" />
                    <StatCard label="Частота" value={fmtFreq(stats.uploadFrequencyDays)} sub={stats.uploadFrequencyDays ? `ср. ${stats.uploadFrequencyDays}д.` : ""} />
                  </div>
                </Section>

                <Section title="Активность по годам" accent>
                  <YearActivity byYear={stats.videosByYear} />
                </Section>

                <Section title="Топ-5 самых популярных" accent>
                  {stats.top10.slice(0, 5).map((v, i) => <TopVideoRow key={v.id} video={v} rank={i + 1} />)}
                </Section>
              </div>
            )}

            {/* Tab: Top Videos */}
            {activeTab === "videos" && (
              <div>
                <Section title={`Топ-10 видео по просмотрам`} accent>
                  {stats.top10.map((v, i) => <TopVideoRow key={v.id} video={v} rank={i + 1} />)}
                </Section>
              </div>
            )}

            {/* Tab: Titles */}
            {activeTab === "titles" && (
              <div>
                <Section title="Частые слова в заголовках" accent>
                  <WordCloud words={titleAnalysis.topWords} />
                </Section>

                {titleAnalysis.topBigrams.length > 0 && (
                  <Section title="Частые фразы (биграммы)" accent>
                    <BarChart data={titleAnalysis.topBigrams} labelKey="phrase" valueKey="count" />
                  </Section>
                )}

                <Section title="Структурные паттерны заголовков" accent>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                    <StatCard label="Содержат цифры" value={titleAnalysis.patterns.hasNumber}
                              sub={`${Math.round((titleAnalysis.patterns.hasNumber/videos.length)*100)}% видео`} />
                    <StatCard label="Вопросы (?)" value={titleAnalysis.patterns.hasQuestion}
                              sub={`${Math.round((titleAnalysis.patterns.hasQuestion/videos.length)*100)}% видео`} />
                    <StatCard label="Скобки / [теги]" value={titleAnalysis.patterns.hasParentheses}
                              sub={`${Math.round((titleAnalysis.patterns.hasParentheses/videos.length)*100)}% видео`} />
                    <StatCard label="Эмодзи" value={titleAnalysis.patterns.hasEmoji}
                              sub={`${Math.round((titleAnalysis.patterns.hasEmoji/videos.length)*100)}% видео`} />
                    <StatCard label="Ср. длина заголовка" value={titleAnalysis.patterns.avgTitleLength} sub="символов" />
                  </div>
                </Section>
              </div>
            )}

            {/* Tab: Topics */}
            {activeTab === "topics" && (
              <div>
                <Section title="Тематические кластеры" accent>
                  <div style={{ marginBottom: 16 }}>
                    <BarChart
                      data={topics.map((t, i) => ({ ...t, label: t.topic, pct: t.pct, color: topicColors[i] }))}
                      labelKey="topic" valueKey="pct" maxLabel />
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    Классификация основана на совпадении ключевых слов в заголовках с тематическими кластерами.
                    Метод детерминированный — без AI. Точность зависит от объёма данных.
                  </div>
                </Section>
              </div>
            )}

            {/* Tab: Hypotheses */}
            {activeTab === "hypotheses" && (
              <div>
                <Section title="Первичные гипотезы о стратегии" accent>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {hypotheses.map((h, i) => (
                      <div key={i} style={{ display: "flex", gap: 12, padding: "12px 16px",
                                            background: "var(--surface-1)", borderRadius: "var(--radius)",
                                            border: "0.5px solid var(--border)" }}>
                        <span style={{ fontSize: 16, color: "var(--text-accent)", flexShrink: 0, marginTop: 1 }}>→</span>
                        <span style={{ fontSize: 14, lineHeight: 1.6, color: "var(--text-primary)" }}>{h}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 20, padding: "12px 16px", background: "var(--bg-warning)",
                                borderRadius: "var(--radius)", fontSize: 12, color: "var(--text-warning)", lineHeight: 1.6 }}>
                    Это первичные гипотезы на основе публичных данных. Следующий этап — Channel DNA Engine
                    с AI-анализом паттернов, аномалий и структур сценариев.
                  </div>
                </Section>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
