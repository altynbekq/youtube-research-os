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

// ─── RESEARCH INTELLIGENCE ENGINE ────────────────────────────────────────────
// Layer 2: builds conclusions from Layer 1 analyzer outputs.
// All deterministic — no AI, no LLM. Pure rules + algorithms.

// PatternAnalyzer — recurring structures across titles, topics, timing, duration
const PatternAnalyzer = {
  analyze(videos, stats, titleAnalysis, topics) {
    const patterns = [];

    // ── Title structure patterns ──
    const total = videos.length;
    const numPct = Math.round((titleAnalysis.patterns.hasNumber / total) * 100);
    const qPct = Math.round((titleAnalysis.patterns.hasQuestion / total) * 100);
    const parPct = Math.round((titleAnalysis.patterns.hasParentheses / total) * 100);
    const emojiPct = Math.round((titleAnalysis.patterns.hasEmoji / total) * 100);

    if (numPct >= 30) patterns.push({ type: "title", strength: numPct >= 60 ? "strong" : "moderate",
      label: "Цифры в заголовках",
      detail: `${numPct}% видео используют цифры — приём для повышения кликабельности и структурированности.` });
    if (qPct >= 20) patterns.push({ type: "title", strength: qPct >= 40 ? "strong" : "moderate",
      label: "Вопросительные заголовки",
      detail: `${qPct}% заголовков — вопросы. Работа с поисковым намерением аудитории.` });
    if (parPct >= 25) patterns.push({ type: "title", strength: "moderate",
      label: "Скобки и теги [...]",
      detail: `${parPct}% видео используют скобки — указание на тип контента или уточнение темы.` });
    if (emojiPct >= 20) patterns.push({ type: "title", strength: "moderate",
      label: "Эмодзи в заголовках",
      detail: `${emojiPct}% видео — эмодзи. Визуальный выделитель в ленте рекомендаций.` });

    // ── Recurring bigrams / phrases ──
    if (titleAnalysis.topBigrams.length > 0) {
      const strongBigrams = titleAnalysis.topBigrams.filter(b => b.count >= 3);
      if (strongBigrams.length > 0)
        patterns.push({ type: "title", strength: "strong",
          label: "Устойчивые фразы",
          detail: `Повторяющиеся формулировки: «${strongBigrams.slice(0,3).map(b=>b.phrase).join("», «")}». Признак шаблонного подхода к заголовкам.` });
    }

    // ── Duration pattern ──
    if (stats.avgDurationSeconds) {
      const avg = stats.avgDurationSeconds;
      // Group videos into short/medium/long buckets
      const shorts = videos.filter(v => v.durationSeconds < 180).length;
      const mids   = videos.filter(v => v.durationSeconds >= 180 && v.durationSeconds < 900).length;
      const longs  = videos.filter(v => v.durationSeconds >= 900).length;
      const dominant = [
        { label: "Короткие (<3 мин)", n: shorts },
        { label: "Средние (3–15 мин)", n: mids },
        { label: "Длинные (>15 мин)", n: longs },
      ].sort((a,b) => b.n - a.n)[0];
      if (dominant.n / total > 0.5)
        patterns.push({ type: "format", strength: "strong",
          label: `Преобладающий формат: ${dominant.label}`,
          detail: `${Math.round((dominant.n/total)*100)}% видео — ${dominant.label.toLowerCase()}. Чёткая форматная стратегия.` });
    }

    // ── Upload frequency pattern ──
    if (stats.uploadFrequencyDays) {
      const d = stats.uploadFrequencyDays;
      // Detect consistency: compare std dev of gaps
      const dates = [...videos].map(v => new Date(v.publishedAt).getTime()).sort((a,b)=>a-b);
      const gaps = dates.slice(1).map((t,i) => (t - dates[i]) / 86400000);
      const meanGap = gaps.reduce((s,g)=>s+g,0)/gaps.length;
      const variance = gaps.reduce((s,g)=>s+(g-meanGap)**2,0)/gaps.length;
      const cv = Math.sqrt(variance) / (meanGap||1); // coefficient of variation
      if (cv < 0.5)
        patterns.push({ type: "cadence", strength: "strong",
          label: "Стабильный ритм публикаций",
          detail: `Автор публикует с высокой регулярностью (ср. каждые ${d} дн., вариация ${Math.round(cv*100)}%). Системный подход.` });
      else if (cv > 1.2)
        patterns.push({ type: "cadence", strength: "weak",
          label: "Нерегулярные публикации",
          detail: `Высокая вариативность интервалов (CV=${Math.round(cv*100)}%) — контент выходит волнами, без фиксированного расписания.` });
    }

    // ── View–duration correlation ──
    const withDuration = videos.filter(v => v.durationSeconds > 0);
    if (withDuration.length >= 10) {
      // Split into tertiles by duration
      const sorted = [...withDuration].sort((a,b)=>a.durationSeconds-b.durationSeconds);
      const t = Math.floor(sorted.length/3);
      const avgShort = sorted.slice(0,t).reduce((s,v)=>s+v.viewCount,0)/t;
      const avgLong  = sorted.slice(2*t).reduce((s,v)=>s+v.viewCount,0)/t;
      const ratio = avgLong / (avgShort||1);
      if (ratio > 1.5)
        patterns.push({ type: "correlation", strength: "moderate",
          label: "Длинные видео набирают больше просмотров",
          detail: `У длинных видео в среднем в ${ratio.toFixed(1)}× больше просмотров чем у коротких — аудитория ценит глубину.` });
      else if (ratio < 0.7)
        patterns.push({ type: "correlation", strength: "moderate",
          label: "Короткие видео эффективнее",
          detail: `Короткие видео в среднем в ${(1/ratio).toFixed(1)}× популярнее длинных — аудитория предпочитает краткость.` });
    }

    // ── Topic concentration ──
    if (topics[0]?.pct >= 50)
      patterns.push({ type: "topic", strength: "strong",
        label: `Узкая ниша: ${topics[0].topic}`,
        detail: `${topics[0].pct}% контента сосредоточено в одной теме — чёткое вертикальное позиционирование.` });
    else if (topics.length >= 4 && topics[0]?.pct < 35)
      patterns.push({ type: "topic", strength: "moderate",
        label: "Широкая тематика",
        detail: `Контент распределён по ${topics.length} темам без доминирующей — диверсификация или неопределённое позиционирование.` });

    return patterns;
  },
};

// GrowthAnalyzer — trend detection across time periods
const GrowthAnalyzer = {
  analyze(videos) {
    if (videos.length < 6) return { trend: "insufficient_data", phases: [], summary: "Недостаточно видео для анализа динамики." };

    // Sort by date ascending
    const sorted = [...videos].sort((a,b)=> new Date(a.publishedAt)-new Date(b.publishedAt));

    // Split into quarters for trend analysis
    const q = Math.floor(sorted.length / 4);
    const quarters = [sorted.slice(0,q), sorted.slice(q,2*q), sorted.slice(2*q,3*q), sorted.slice(3*q)];
    const qAvg = quarters.map(gr => gr.length ? gr.reduce((s,v)=>s+v.viewCount,0)/gr.length : 0);

    // Detect overall trend
    const first = qAvg[0], last = qAvg[3];
    const overallChange = last / (first || 1);
    let trend;
    if (overallChange > 2) trend = "rapid_growth";
    else if (overallChange > 1.2) trend = "stable_growth";
    else if (overallChange >= 0.8) trend = "stable";
    else if (overallChange >= 0.5) trend = "declining";
    else trend = "sharp_decline";

    // Detect viral spikes: videos > 5× channel median in their window
    const medianViews = sorted.map(v=>v.viewCount).sort((a,b)=>a-b)[Math.floor(sorted.length/2)];
    const spikes = sorted.filter(v => v.viewCount > medianViews * 5)
      .map(v => ({ id: v.id, title: v.title, views: v.viewCount, multiplier: Math.round(v.viewCount/medianViews), date: v.publishedAt }));

    // Phase analysis — look for inflection points
    const phases = [];
    const halfLen = Math.floor(sorted.length/2);
    const firstHalf  = sorted.slice(0, halfLen);
    const secondHalf = sorted.slice(halfLen);
    const fhAvg = firstHalf.reduce((s,v)=>s+v.viewCount,0)/firstHalf.length;
    const shAvg = secondHalf.reduce((s,v)=>s+v.viewCount,0)/secondHalf.length;
    const halfRatio = shAvg / (fhAvg||1);

    if (halfRatio > 1.5) phases.push({ label: "Рост аудитории", detail: "Вторая половина видео набирает значительно больше просмотров — канал растёт." });
    else if (halfRatio < 0.6) phases.push({ label: "Снижение охвата", detail: "Более новый контент набирает меньше просмотров — возможна потеря аудитории или алгоритмические изменения." });

    // Check for cadence changes
    const dates = sorted.map(v=>new Date(v.publishedAt).getTime());
    const gaps = dates.slice(1).map((t,i)=>(t-dates[i])/86400000);
    const fhGaps = gaps.slice(0, Math.floor(gaps.length/2));
    const shGaps = gaps.slice(Math.floor(gaps.length/2));
    const fhGapAvg = fhGaps.reduce((s,g)=>s+g,0)/(fhGaps.length||1);
    const shGapAvg = shGaps.reduce((s,g)=>s+g,0)/(shGaps.length||1);
    if (shGapAvg / (fhGapAvg||1) > 2)
      phases.push({ label: "Замедление темпа", detail: `Частота публикаций снизилась — ранее раз в ${Math.round(fhGapAvg)} дн., сейчас раз в ${Math.round(shGapAvg)} дн.` });
    else if (fhGapAvg / (shGapAvg||1) > 2)
      phases.push({ label: "Ускорение темпа", detail: `Частота публикаций выросла — ранее раз в ${Math.round(fhGapAvg)} дн., сейчас раз в ${Math.round(shGapAvg)} дн.` });

    const trendLabel = { rapid_growth:"Быстрый рост", stable_growth:"Устойчивый рост", stable:"Стабильность", declining:"Снижение", sharp_decline:"Резкое падение", insufficient_data:"Нет данных" };
    const summary = `${trendLabel[trend]}. ${phases.map(p=>p.label).join(". ")}${spikes.length ? `. Выявлено ${spikes.length} вирусных всплесков.` : ""}`;

    return { trend, trendLabel: trendLabel[trend], phases, spikes, qAvg, summary, medianViews };
  },
};

// StrategyAnalyzer — content strategy fingerprint
const StrategyAnalyzer = {
  STRATEGY_SIGNALS: {
    Tutorial:      { keywords: ["how to","tutorial","guide","learn","step","beginner","урок","как","обучение","гайд"], minPct: 15 },
    Educational:   { keywords: ["explain","why","what is","history","science","theory","facts","знаете ли","почему","что такое","наука"], minPct: 12 },
    Storytelling:  { keywords: ["story","my","i was","happened","experience","journey","история","мой","как я","что произошло"], minPct: 12 },
    News:          { keywords: ["news","breaking","update","2024","2025","2026","announced","новость","обновление","вышел"], minPct: 10 },
    Reaction:      { keywords: ["react","reaction","responding","watched","vs","реакция","смотрю","отвечаю"], minPct: 10 },
    Interview:     { keywords: ["interview","with","ft.","feat","talk","conversation","интервью","поговорили","беседа"], minPct: 10 },
    Podcast:       { keywords: ["podcast","episode","ep.","#","выпуск","подкаст","эпизод"], minPct: 10 },
    Entertainment: { keywords: ["funny","prank","challenge","fun","lol","comedy","приколы","юмор","смешно","вызов"], minPct: 10 },
    "Case Study":  { keywords: ["case study","analysis","breakdown","разбор","кейс","анализ канала","разбираю"], minPct: 8 },
    "Long-form Essay": { keywords: ["deep dive","essay","manifesto","лонгрид","глубокое","манифест"], minPct: 6 },
  },

  analyze(videos) {
    const titleText = videos.map(v => v.title.toLowerCase()).join(" ");
    const total = videos.length;
    const detected = [];

    for (const [name, cfg] of Object.entries(this.STRATEGY_SIGNALS)) {
      let hits = 0;
      cfg.keywords.forEach(kw => {
        const re = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), "gi");
        hits += (titleText.match(re)||[]).length;
      });
      const pct = Math.round((hits / total) * 100);
      if (pct >= cfg.minPct) detected.push({ strategy: name, pct, strength: pct >= cfg.minPct*2 ? "primary" : "secondary" });
    }

    detected.sort((a,b)=>b.pct-a.pct);

    const primary = detected.filter(d=>d.strength==="primary").slice(0,2);
    const secondary = detected.filter(d=>d.strength==="secondary").slice(0,3);

    const summary = detected.length === 0
      ? "Стратегия не определена по заголовкам. Возможно, нишевый контент с уникальным словарём."
      : `Основная стратегия: ${primary.map(d=>d.strategy).join(", ") || secondary[0]?.strategy || detected[0].strategy}.${secondary.length ? ` Также присутствует: ${secondary.map(d=>d.strategy).join(", ")}.` : ""}`;

    return { detected, primary, secondary, summary };
  },
};

// OutlierAnalyzer — videos that significantly over- or under-perform
const OutlierAnalyzer = {
  analyze(videos, stats) {
    if (videos.length < 5) return { outliers: [], summary: "Недостаточно данных." };

    const median = stats.medianViews;
    const avg    = stats.avgViews;
    const threshold = Math.max(avg * 3, median * 5);
    const lowThreshold = Math.min(median * 0.2, avg * 0.15);

    const outliers = videos
      .map(v => {
        const multiplier = v.viewCount / (avg||1);
        const type = v.viewCount >= threshold ? "overperformer" : v.viewCount <= lowThreshold ? "underperformer" : null;
        return type ? { ...v, multiplier: +multiplier.toFixed(1), type } : null;
      })
      .filter(Boolean)
      .sort((a,b) => b.viewCount - a.viewCount);

    // For each overperformer, guess possible reasons
    const reasoned = outliers.filter(v=>v.type==="overperformer").map(v => {
      const reasons = [];
      if (/\d/.test(v.title)) reasons.push("Цифра в заголовке");
      if (/\?/.test(v.title)) reasons.push("Вопрос в заголовке");
      if (/how to|tutorial|как/i.test(v.title)) reasons.push("Туториал / практический формат");
      if (v.durationSeconds > 1200) reasons.push("Длинное видео (>20 мин) — глубокое погружение");
      if (v.durationSeconds < 300) reasons.push("Короткое видео (<5 мин) — быстрое потребление");
      if (/\p{Emoji}/u.test(v.title)) reasons.push("Эмодзи привлекает внимание");
      if (reasons.length === 0) reasons.push("Возможно, точное попадание в тренд или рекомендательный алгоритм");
      return { ...v, reasons };
    });

    const over  = outliers.filter(v=>v.type==="overperformer").length;
    const under = outliers.filter(v=>v.type==="underperformer").length;
    const summary = over + under === 0
      ? "Выбросов не обнаружено — просмотры распределены равномерно."
      : `Найдено ${over} видео-хитов (>${Math.round(threshold/1000)}K просм.) и ${under} слабых видео.`;

    return { outliers, reasoned, summary };
  },
};

// ContentGapAnalyzer — topics adjacent to channel's niche but rarely covered
const ContentGapAnalyzer = {
  TOPIC_ADJACENCY: {
    "Tech & Dev":         ["Career & Jobs","Open Source","AI Tools","Productivity","Side Projects","DevOps","Security"],
    "Business & Finance": ["Personal Finance","Tax & Legal","Case Study","Remote Work","SaaS","Leadership","Investing Basics"],
    "Gaming":             ["Game Dev","Esports","Hardware Reviews","Game History","Speedrunning","Streaming Tips","Indie Games"],
    "Lifestyle & Vlog":   ["Mental Health","Minimalism","Finance","Productivity","Book Reviews","Solo Travel","Fitness"],
    "Education":          ["Study Tips","Career Advice","Exams","Online Learning","Memory Techniques","Critical Thinking","Science News"],
    "Fitness & Health":   ["Nutrition","Recovery","Sleep","Mental Health","Supplements","Sport Psychology","Injury Prevention"],
    "Food & Cooking":     ["Budget Meals","Meal Prep","World Cuisine","Kitchen Gear","Food Science","Vegan/Vegetarian","Restaurant Reviews"],
    "Entertainment":      ["Behind the Scenes","Industry Analysis","Fan Theory","Podcast","Storytelling","Comedy Writing","Collaboration"],
    "News & Politics":    ["History Context","Economics","International","Opinion","Media Literacy","Policy Analysis","Local News"],
    "Science & Nature":   ["Space Exploration","Climate","Tech Ethics","DIY Science","Wildlife","Math","Philosophy of Science"],
  },

  analyze(videos, topics) {
    if (!topics.length) return { gaps: [], summary: "Тематика не определена." };

    const topTopic = topics[0]?.topic;
    const adjacent = this.TOPIC_ADJACENCY[topTopic] || [];
    if (!adjacent.length) return { gaps: [], summary: `Смежные темы для «${topTopic}» не определены.` };

    // Which adjacent topics appear rarely in the channel's titles?
    const titleText = videos.map(v=>v.title.toLowerCase()).join(" ");
    const gaps = adjacent.map(adj => {
      const words = adj.toLowerCase().split(/\s+/);
      const hits = words.reduce((s,w) => s + (titleText.match(new RegExp(w,"gi"))||[]).length, 0);
      return { topic: adj, hits, covered: hits > 0 };
    }).filter(g => !g.covered || g.hits < 2)
      .sort((a,b) => a.hits - b.hits)
      .slice(0, 6);

    const summary = gaps.length
      ? `${gaps.length} неосвоенных смежных тем в нише «${topTopic}»: ${gaps.slice(0,3).map(g=>g.topic).join(", ")} и другие.`
      : `Канал хорошо покрывает смежные темы для ниши «${topTopic}».`;

    return { gaps, primaryTopic: topTopic, summary };
  },
};

// OpportunityAnalyzer — scores and ranks content opportunities
const OpportunityAnalyzer = {
  analyze(videos, stats, patterns, gaps, outliers, strategy) {
    const opportunities = [];

    // ── From patterns ──
    patterns.forEach(p => {
      if (p.type === "correlation" && p.label.includes("длинные")) {
        opportunities.push({ potential: "high", category: "Формат", idea: "Создать серию длинных deep-dive видео по топ-темам канала", rationale: "Исторически длинные видео канала показывают лучшие результаты." });
      }
      if (p.type === "correlation" && p.label.includes("короткие")) {
        opportunities.push({ potential: "high", category: "Формат", idea: "Запустить серию коротких (5–10 мин) концентрированных видео", rationale: "Короткий формат исторически эффективнее на этом канале." });
      }
      if (p.type === "title" && p.label.includes("Цифры") && p.strength === "strong") {
        opportunities.push({ potential: "medium", category: "Заголовки", idea: "Расширить формат «топ N» и числовые списки", rationale: `Цифры в заголовках используются в ${p.detail.split("%")[0]}% видео — аудитория к ним привыкла.` });
      }
      if (p.type === "cadence" && p.label.includes("Нерегулярные")) {
        opportunities.push({ potential: "medium", category: "Стратегия", idea: "Внедрить фиксированный еженедельный план публикаций", rationale: "Нерегулярные публикации снижают алгоритмическое продвижение." });
      }
    });

    // ── From content gaps ──
    gaps.slice(0, 3).forEach(g => {
      opportunities.push({ potential: "medium", category: "Контент", idea: `Серия видео по теме «${g.topic}»`, rationale: `Смежная ниша, которую канал почти не закрывает. Потенциал привлечь новую аудиторию.` });
    });

    // ── From outliers ──
    if (outliers.reasoned?.length) {
      const topHit = outliers.reasoned[0];
      opportunities.push({ potential: "high", category: "Контент", idea: `Создать больше видео в формате «${topHit.title.slice(0,40)}…»`, rationale: `Это видео набрало в ${topHit.multiplier}× больше среднего. Потенциал повтора успеха.` });
    }

    // ── From strategy ──
    if (strategy.detected.length && !strategy.detected.some(d=>d.strategy==="Tutorial")) {
      opportunities.push({ potential: "medium", category: "Стратегия", idea: "Добавить туториалы и инструкции в контент-микс", rationale: "Формат Tutorial — один из самых просматриваемых на YouTube, канал его не использует." });
    }
    if (!strategy.detected.some(d=>d.strategy==="Case Study")) {
      opportunities.push({ potential: "low", category: "Стратегия", idea: "Попробовать формат разбора/кейса", rationale: "Аналитические разборы привлекают думающую аудиторию и хорошо индексируются." });
    }

    // Sort: high → medium → low
    const order = { high:0, medium:1, low:2 };
    opportunities.sort((a,b) => order[a.potential] - order[b.potential]);
    return opportunities.slice(0, 8);
  },
};

// ResearchIntelligenceEngine — orchestrates all intelligence services into V2 report
const ResearchIntelligenceEngine = {
  analyze(videos, stats, titleAnalysis, topics, channel) {
    const patterns    = PatternAnalyzer.analyze(videos, stats, titleAnalysis, topics);
    const growth      = GrowthAnalyzer.analyze(videos);
    const strategy    = StrategyAnalyzer.analyze(videos);
    const outlierData = OutlierAnalyzer.analyze(videos, stats);
    const gaps        = ContentGapAnalyzer.analyze(videos, topics);
    const opportunities = OpportunityAnalyzer.analyze(videos, stats, patterns, gaps.gaps, outlierData, strategy);

    // Risks
    const risks = [];
    if (growth.trend === "declining" || growth.trend === "sharp_decline")
      risks.push({ severity: "high", label: "Падение просмотров", detail: "Наблюдается снижение охвата в более свежем контенте." });
    if (stats.uploadFrequencyDays > 21)
      risks.push({ severity: "medium", label: "Редкие публикации", detail: `Интервал ${stats.uploadFrequencyDays} дн. — алгоритм предпочитает регулярность.` });
    if (topics.length >= 4 && topics[0]?.pct < 30)
      risks.push({ severity: "medium", label: "Размытое позиционирование", detail: "Канал не имеет чёткой ниши — сложно набрать лояльную аудиторию." });
    if (stats.maxViews / (stats.avgViews||1) > 30)
      risks.push({ severity: "low", label: "Зависимость от хитов", detail: "Основные просмотры приходят от небольшого числа вирусных видео. Непредсказуемый рост." });

    // Recommendations
    const recs = [];
    opportunities.slice(0,3).forEach(o => recs.push(`[${o.category}] ${o.idea}`));
    if (risks.some(r=>r.severity==="high")) recs.push(`[Приоритет] Разобраться с причиной падения просмотров — сравнить контент 2023 vs 2025.`);
    if (gaps.gaps.length) recs.push(`[Расширение] Освоить темы: ${gaps.gaps.slice(0,2).map(g=>g.topic).join(", ")}.`);

    // Summary
    const dominantStrategy = strategy.primary[0]?.strategy || strategy.detected[0]?.strategy || "Не определена";
    const summary = `${channel.title} — ${dominantStrategy}-канал с ${stats.totalVideos} видео. ${growth.summary} ${strategy.summary} Выявлено ${patterns.length} паттернов, ${opportunities.length} возможностей роста.`;

    return {
      summary,
      statistics: stats,
      patterns,
      growth,
      strategy,
      outliers: outlierData,
      gaps,
      opportunities,
      risks,
      recommendations: recs,
    };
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

  onProgress("Строим отчёт v1…", 82);
  const stats = StatisticsAnalyzer.analyze(videos);
  const titleAnalysis = TitleAnalyzer.analyze(videos);
  const topics = TopicAnalyzer.analyze(videos);
  const hypotheses = ReportBuilder.buildHypotheses(stats, titleAnalysis, topics, channel);

  onProgress("Research Intelligence Engine…", 93);
  const intelligence = ResearchIntelligenceEngine.analyze(videos, stats, titleAnalysis, topics, channel);

  onProgress("Готово!", 100);
  return { channel, videos, stats, titleAnalysis, topics, hypotheses, intelligence };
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
  const layer1 = [
    { id: "cc", label: "Channel\nCollector", color: "#3B8BD4", desc: "Resolve URL → channel ID + metadata" },
    { id: "vc", label: "Video\nCollector", color: "#1D9E75", desc: "Playlist → video IDs + stats" },
    { id: "tc", label: "Transcript\nCollector", color: "#D4537E", desc: "Captions API → text per video [planned]" },
    { id: "sa", label: "Statistics\nAnalyzer", color: "#BA7517", desc: "Views, duration, frequency" },
    { id: "ta", label: "Title\nAnalyzer", color: "#7F77DD", desc: "Word freq, bigrams, patterns" },
    { id: "toa", label: "Topic\nAnalyzer", color: "#D85A30", desc: "Keyword clusters → categories" },
    { id: "rb", label: "Report\nBuilder v1", color: "#639922", desc: "Assembles all outputs → hypotheses" },
  ];
  const layer2 = [
    { id: "pa",  label: "Pattern\nAnalyzer",   color: "#7F77DD", desc: "Title structures, cadence, duration–views correlation" },
    { id: "ga",  label: "Growth\nAnalyzer",    color: "#1D9E75", desc: "Trend detection, viral spikes, phase shifts" },
    { id: "sta", label: "Strategy\nAnalyzer",  color: "#3B8BD4", desc: "Content strategy fingerprint (10 archetypes)" },
    { id: "oa",  label: "Outlier\nAnalyzer",   color: "#D85A30", desc: "Over/under-performers + reason inference" },
    { id: "cga", label: "ContentGap\nAnalyzer",color: "#D4537E", desc: "Adjacent topics not yet covered" },
    { id: "opp", label: "Opportunity\nAnalyzer",color: "#BA7517", desc: "Ranked growth ideas: High / Medium / Low" },
  ];
  const box = (s) => (
    <div key={s.id} style={{ background: "var(--surface-1)", borderRadius: 8, padding: "10px 12px", borderLeft: `3px solid ${s.color}` }}>
      <div style={{ fontWeight: 500, color: "var(--text-primary)", fontSize: 12, whiteSpace: "pre-line" }}>{s.label}</div>
      <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>{s.desc}</div>
    </div>
  );
  return (
    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
      <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", marginBottom: 8 }}>Layer 1 — Data Collection &amp; Base Analysis</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 8 }}>
        {layer1.slice(0,3).map(box)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 8 }}>
        {layer1.slice(3,6).map(box)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8, marginBottom: 16 }}>
        {layer1.slice(6).map(box)}
      </div>

      <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 11, marginBottom: 10 }}>
        ↓ stats · titleAnalysis · topics → передаются в Layer 2 ↓
      </div>

      <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-accent)", marginBottom: 8 }}>Layer 2 — Research Intelligence Engine (new)</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 8 }}>
        {layer2.slice(0,3).map(box)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 12 }}>
        {layer2.slice(3).map(box)}
      </div>

      <div style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 11, marginBottom: 8 }}>↓ все 6 сервисов → ↓</div>
      <div style={{ background: "var(--surface-1)", borderRadius: 8, padding: "10px 12px",
                    borderLeft: "3px solid var(--text-accent)", maxWidth: 340, margin: "0 auto" }}>
        <div style={{ fontWeight: 500, color: "var(--text-primary)", fontSize: 13 }}>ResearchReport V2</div>
        <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>Summary · Statistics · Patterns · Strategy · Growth · Outliers · Gaps · Opportunities · Risks · Recommendations</div>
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
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 3 }}>Research Intelligence Engine · Детерминированный анализ · v0.2</div>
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
        const { channel, videos, stats, titleAnalysis, topics, hypotheses, intelligence } = report;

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
              {[["overview","Обзор"],["videos","Топ видео"],["titles","Заголовки"],["topics","Темы"],["intelligence","Intelligence ✦"],["opportunities","Возможности"],["hypotheses","Гипотезы v1"]].map(([key, label]) => (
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

            {/* Tab: Intelligence ✦ — ResearchReport V2 */}
            {activeTab === "intelligence" && intelligence && (
              <div>
                {/* Summary */}
                <Section title="Резюме исследования" accent>
                  <div style={{ fontSize: 14, lineHeight: 1.8, color: "var(--text-primary)",
                                padding: "14px 18px", background: "var(--surface-1)",
                                borderRadius: "var(--radius)", border: "0.5px solid var(--border)" }}>
                    {intelligence.summary}
                  </div>
                </Section>

                {/* Strategy */}
                <Section title="Стратегия контента" accent>
                  <div style={{ marginBottom: 12, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                    {intelligence.strategy.summary}
                  </div>
                  {intelligence.strategy.detected.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {intelligence.strategy.detected.map((d, i) => (
                        <span key={i} style={{
                          padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: d.strength === "primary" ? 500 : 400,
                          background: d.strength === "primary" ? "var(--bg-accent)" : "var(--surface-1)",
                          color: d.strength === "primary" ? "var(--text-accent)" : "var(--text-secondary)",
                          border: `0.5px solid ${d.strength === "primary" ? "var(--border-accent)" : "var(--border)"}`,
                        }}>{d.strategy} {d.strength === "primary" ? "●" : "○"} {d.pct}%</span>
                      ))}
                    </div>
                  )}
                  {intelligence.strategy.detected.length === 0 && (
                    <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Стратегия не распознана по заголовкам.</div>
                  )}
                </Section>

                {/* Growth */}
                <Section title="Динамика роста" accent>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                    <span style={{
                      padding: "4px 14px", borderRadius: 20, fontSize: 12, fontWeight: 500,
                      background: intelligence.growth.trend === "rapid_growth" || intelligence.growth.trend === "stable_growth" ? "var(--bg-accent)"
                               : intelligence.growth.trend === "declining" || intelligence.growth.trend === "sharp_decline" ? "var(--bg-danger)"
                               : "var(--surface-1)",
                      color: intelligence.growth.trend === "rapid_growth" || intelligence.growth.trend === "stable_growth" ? "var(--text-accent)"
                           : intelligence.growth.trend === "declining" || intelligence.growth.trend === "sharp_decline" ? "var(--text-danger)"
                           : "var(--text-secondary)",
                      border: "0.5px solid var(--border)",
                    }}>{intelligence.growth.trendLabel}</span>
                    <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{intelligence.growth.summary}</span>
                  </div>
                  {intelligence.growth.phases.map((p, i) => (
                    <div key={i} style={{ fontSize: 13, padding: "10px 14px", background: "var(--surface-1)",
                                          borderRadius: "var(--radius)", marginBottom: 8, borderLeft: "3px solid var(--text-accent)" }}>
                      <strong>{p.label}</strong> — {p.detail}
                    </div>
                  ))}
                  {intelligence.growth.spikes?.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>Вирусные всплески:</div>
                      {intelligence.growth.spikes.map((s, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 13,
                                              padding: "8px 12px", background: "var(--surface-1)", borderRadius: "var(--radius)", marginBottom: 6 }}>
                          <a href={`https://youtube.com/watch?v=${s.id}`} target="_blank" rel="noreferrer"
                             style={{ color: "var(--text-accent)", textDecoration: "none", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {s.title}
                          </a>
                          <span style={{ color: "var(--text-muted)", flexShrink: 0, marginLeft: 12 }}>×{s.multiplier} от медианы</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                {/* Patterns */}
                <Section title="Паттерны" accent>
                  {intelligence.patterns.length === 0
                    ? <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Выраженных паттернов не обнаружено.</div>
                    : intelligence.patterns.map((p, i) => (
                      <div key={i} style={{ display: "flex", gap: 12, padding: "11px 14px", marginBottom: 8,
                                            background: "var(--surface-1)", borderRadius: "var(--radius)", border: "0.5px solid var(--border)" }}>
                        <span style={{ fontSize: 10, fontWeight: 500, padding: "2px 8px", borderRadius: 10, flexShrink: 0, alignSelf: "flex-start", marginTop: 1,
                                       background: p.strength === "strong" ? "var(--bg-accent)" : "var(--surface-2)",
                                       color: p.strength === "strong" ? "var(--text-accent)" : "var(--text-muted)",
                                       border: "0.5px solid var(--border)" }}>
                          {p.strength === "strong" ? "★ Сильный" : p.strength === "moderate" ? "◑ Средний" : "○ Слабый"}
                        </span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-primary)", marginBottom: 2 }}>{p.label}</div>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{p.detail}</div>
                        </div>
                      </div>
                    ))}
                </Section>

                {/* Outliers */}
                <Section title="Аномальные видео" accent>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>{intelligence.outliers.summary}</div>
                  {intelligence.outliers.reasoned?.map((v, i) => (
                    <div key={i} style={{ padding: "12px 14px", background: "var(--surface-1)",
                                          borderRadius: "var(--radius)", marginBottom: 10, border: "0.5px solid var(--border)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <a href={`https://youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer"
                           style={{ fontSize: 13, fontWeight: 500, color: "var(--text-accent)", textDecoration: "none",
                                    flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {v.title}
                        </a>
                        <span style={{ fontSize: 12, color: "var(--text-muted)", flexShrink: 0, marginLeft: 12 }}>×{v.multiplier} от среднего</span>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {v.reasons.map((r, j) => (
                          <span key={j} style={{ fontSize: 11, padding: "2px 10px", borderRadius: 10,
                                                  background: "var(--bg-accent)", color: "var(--text-accent)",
                                                  border: "0.5px solid var(--border-accent)" }}>→ {r}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                  {intelligence.outliers.outliers.filter(v=>v.type==="underperformer").length > 0 && (
                    <div style={{ marginTop: 10, fontSize: 12, color: "var(--text-muted)" }}>
                      Слабые видео ({intelligence.outliers.outliers.filter(v=>v.type==="underperformer").length} шт.) не отображаются — они могут быть плановым экспериментом или случайными промахами.
                    </div>
                  )}
                </Section>

                {/* Content Gaps */}
                <Section title="Пробелы в контенте" accent>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>{intelligence.gaps.summary}</div>
                  {intelligence.gaps.gaps.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {intelligence.gaps.gaps.map((g, i) => (
                        <span key={i} style={{ padding: "5px 14px", borderRadius: 20, fontSize: 12,
                                               background: "var(--surface-1)", color: "var(--text-secondary)",
                                               border: "0.5px solid var(--border)" }}>
                          + {g.topic}
                        </span>
                      ))}
                    </div>
                  )}
                </Section>

                {/* Risks */}
                <Section title="Риски" accent>
                  {intelligence.risks.length === 0
                    ? <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>Критических рисков не обнаружено.</div>
                    : intelligence.risks.map((r, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, padding: "10px 14px", marginBottom: 8,
                                            background: "var(--surface-1)", borderRadius: "var(--radius)",
                                            borderLeft: `3px solid ${r.severity==="high"?"var(--text-danger)":r.severity==="medium"?"#BA7517":"var(--border)"}` }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{r.label}</div>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>{r.detail}</div>
                        </div>
                      </div>
                    ))}
                </Section>

                {/* Recommendations */}
                <Section title="Рекомендации" accent>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {intelligence.recommendations.map((rec, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, padding: "10px 14px",
                                            background: "var(--surface-1)", borderRadius: "var(--radius)",
                                            border: "0.5px solid var(--border)" }}>
                        <span style={{ color: "var(--text-accent)", fontWeight: 500, flexShrink: 0 }}>{i+1}.</span>
                        <span style={{ fontSize: 13, lineHeight: 1.6 }}>{rec}</span>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            )}

            {/* Tab: Opportunities */}
            {activeTab === "opportunities" && intelligence && (
              <div>
                <Section title="Рейтинг возможностей роста" accent>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 16 }}>
                    Детерминированный анализ. Без AI — на основе паттернов, аномалий и пробелов в контенте.
                  </div>
                  {intelligence.opportunities.map((o, i) => (
                    <div key={i} style={{ display: "flex", gap: 14, padding: "14px 16px", marginBottom: 10,
                                          background: "var(--surface-1)", borderRadius: "var(--radius)",
                                          border: `0.5px solid ${o.potential==="high"?"var(--border-accent)":"var(--border)"}` }}>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 12, flexShrink: 0,
                                     alignSelf: "flex-start", marginTop: 1,
                                     background: o.potential==="high"?"var(--bg-accent)":o.potential==="medium"?"var(--surface-2)":"var(--surface-1)",
                                     color: o.potential==="high"?"var(--text-accent)":o.potential==="medium"?"var(--text-secondary)":"var(--text-muted)",
                                     border: `0.5px solid ${o.potential==="high"?"var(--border-accent)":"var(--border)"}`,
                                     textTransform: "uppercase", letterSpacing: "0.04em" }}>
                        {o.potential === "high" ? "▲ Высокий" : o.potential === "medium" ? "◆ Средний" : "▽ Низкий"}
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>{o.category}</div>
                        <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-primary)", marginBottom: 4 }}>{o.idea}</div>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>{o.rationale}</div>
                      </div>
                    </div>
                  ))}
                  {intelligence.opportunities.length === 0 && (
                    <div style={{ fontSize: 13, color: "var(--text-muted)", fontStyle: "italic" }}>
                      Возможности не определены. Попробуйте проанализировать больше видео.
                    </div>
                  )}
                </Section>
              </div>
            )}

            {/* Tab: Hypotheses v1 (legacy) */}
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
