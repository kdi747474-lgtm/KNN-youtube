/* ── CommentLens Dashboard JS ── */

const $ = id => document.getElementById(id);

// Chart instances (for destroy/recreate)
let sentimentChart = null;
let gaugeChart = null;
let keywordsChart = null;
let themesChart = null;

// ── Format helpers ──
function fmt(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

function sentimentLabel(s) {
  return s === 'positive' ? '긍정' : s === 'negative' ? '부정' : '중립';
}
function sentimentClass(s) {
  return s === 'positive' ? 's-positive' : s === 'negative' ? 's-negative' : 's-neutral';
}
function badgeClass(s) {
  return s === 'positive' ? 'badge-positive' : s === 'negative' ? 'badge-negative' : 'badge-neutral';
}
function priorityLabel(p) {
  return p === 'high' ? '높음' : p === 'medium' ? '중간' : '낮음';
}
function engagementPct(level) {
  return level === 'high' ? 85 : level === 'medium' ? 55 : 25;
}
function engagementLabel(level) {
  return level === 'high' ? '높음 (활발한 반응)' : level === 'medium' ? '중간' : '낮음';
}

// ── Chart.js defaults ──
Chart.defaults.font.family = "'Space Grotesk', sans-serif";
Chart.defaults.color = '#7a90b4';

// ── Sentiment Donut ──
function renderSentimentChart(sentiment, overallScore) {
  const ctx = document.getElementById('sentimentChart').getContext('2d');
  if (sentimentChart) sentimentChart.destroy();

  const total = sentiment.positive + sentiment.negative + sentiment.neutral;
  const pct   = v => total ? Math.round(v / total * 100) : 0;

  sentimentChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['긍정', '부정', '중립'],
      datasets: [{
        data: [sentiment.positive, sentiment.negative, sentiment.neutral],
        backgroundColor: ['#10d9a0', '#ff4d6d', '#818cf8'],
        borderWidth: 0,
        hoverOffset: 6,
      }]
    },
    options: {
      cutout: '72%',
      animation: { animateRotate: true, duration: 1000 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.raw}개 (${pct(ctx.raw)}%)`
          }
        }
      }
    }
  });

  // Score counter animation
  const scoreEl = $('ringScore');
  let current = 0;
  const target = overallScore;
  const step = target / 40;
  const timer = setInterval(() => {
    current = Math.min(current + step, target);
    scoreEl.textContent = Math.round(current);
    if (current >= target) clearInterval(timer);
  }, 25);

  // Legend
  const legend = $('sentimentLegend');
  legend.innerHTML = [
    { label: '긍정', color: '#10d9a0', count: sentiment.positive, pct: pct(sentiment.positive) },
    { label: '부정', color: '#ff4d6d', count: sentiment.negative, pct: pct(sentiment.negative) },
    { label: '중립', color: '#818cf8', count: sentiment.neutral,  pct: pct(sentiment.neutral)  },
  ].map(d => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${d.color}"></span>
      <span>${d.label} <strong style="color:#e2ecf8">${d.pct}%</strong></span>
    </div>
  `).join('');
}

// ── Half-Circle Gauge ──
function renderGaugeChart(score) {
  const ctx = document.getElementById('gaugeChart').getContext('2d');
  if (gaugeChart) gaugeChart.destroy();

  const filled   = score;
  const unfilled = 100 - score;
  const color = score >= 70 ? '#10d9a0' : score >= 40 ? '#f59e0b' : '#ff4d6d';

  gaugeChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [filled, unfilled, 100],
        backgroundColor: [color, '#1a2740', 'transparent'],
        borderWidth: 0,
      }]
    },
    options: {
      rotation: -90,
      circumference: 180,
      cutout: '75%',
      animation: { animateRotate: true, duration: 1000 },
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    }
  });

  // Animate gauge value
  const el = $('gaugeValue');
  let cur = 0;
  const step = score / 40;
  const timer = setInterval(() => {
    cur = Math.min(cur + step, score);
    el.textContent = Math.round(cur);
    if (cur >= score) clearInterval(timer);
  }, 25);
}

// ── Keywords Bar Chart ──
function renderKeywordsChart(keywords) {
  const ctx = document.getElementById('keywordsChart').getContext('2d');
  if (keywordsChart) keywordsChart.destroy();

  const top = keywords.slice(0, 12);
  const colors = top.map(k =>
    k.sentiment === 'positive' ? 'rgba(16,217,160,.75)' :
    k.sentiment === 'negative' ? 'rgba(255,77,109,.75)'  :
                                 'rgba(129,140,248,.75)'
  );

  keywordsChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map(k => k.word),
      datasets: [{
        data: top.map(k => k.count),
        backgroundColor: colors,
        borderRadius: 5,
        borderWidth: 0,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 800 },
      plugins: { legend: { display: false }, tooltip: {
        callbacks: { label: ctx => ` ${ctx.raw}회 언급` }
      }},
      scales: {
        x: { grid: { color: '#1a2740' }, ticks: { font: { size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 12 } } }
      }
    }
  });
}

// ── Content Themes Bar Chart ──
function renderThemesChart(themes) {
  const ctx = document.getElementById('themesChart').getContext('2d');
  if (themesChart) themesChart.destroy();

  const top = themes.slice(0, 7);
  const colors = top.map(t =>
    t.sentiment === 'positive' ? 'rgba(16,217,160,.7)' :
    t.sentiment === 'negative' ? 'rgba(255,77,109,.7)'  :
                                 'rgba(129,140,248,.7)'
  );

  themesChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top.map(t => t.theme),
      datasets: [{
        data: top.map(t => t.count),
        backgroundColor: colors,
        borderRadius: 5,
        borderWidth: 0,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 900 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.raw}개 댓글`,
            afterLabel: ctx => top[ctx.dataIndex].description
          }
        }
      },
      scales: {
        x: { grid: { color: '#1a2740' }, ticks: { font: { size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 12 } } }
      }
    }
  });
}

// ── Metrics ──
function renderMetrics(videoInfo, stats, analysis) {
  const total    = analysis.sentiment.positive + analysis.sentiment.negative + analysis.sentiment.neutral;
  const posPct   = total ? Math.round(analysis.sentiment.positive / total * 100) : 0;

  const items = [
    { icon: '💬', value: fmt(stats.analyzed_count), label: '분석된 댓글', sub: `전체 ${fmt(videoInfo.comment_count)}개 중`, accent: '#3b82f6' },
    { icon: '😊', value: posPct + '%', label: '긍정 비율', sub: `${fmt(analysis.sentiment.positive)}개 긍정 댓글`, accent: '#10d9a0' },
    { icon: '👍', value: fmt(stats.max_comment_likes), label: '댓글 최대 좋아요', sub: `전체 좋아요 합 ${fmt(stats.total_comment_likes)}`, accent: '#f59e0b' },
    { icon: '📝', value: stats.avg_length + '자', label: '평균 댓글 길이', sub: `총 ${fmt(stats.total_replies)}개 답글`, accent: '#818cf8' },
    { icon: '🎯', value: analysis.overall_score, label: '감성 점수 (100점)', sub: '0=부정 / 50=중립 / 100=긍정', accent: analysis.overall_score >= 70 ? '#10d9a0' : analysis.overall_score >= 40 ? '#f59e0b' : '#ff4d6d' },
    { icon: '🔥', value: fmt(videoInfo.view_count), label: '영상 조회수', sub: `좋아요 ${fmt(videoInfo.like_count)}개`, accent: '#ff2d55' },
  ];

  $('metricsGrid').innerHTML = items.map((m, i) => `
    <div class="metric-card fade-in fade-in-${Math.min(i+1, 5)}" style="--accent:${m.accent}">
      <div class="metric-icon">${m.icon}</div>
      <div class="metric-value">${m.value}</div>
      <div class="metric-label">${m.label}</div>
      <div class="metric-sub">${m.sub}</div>
    </div>
  `).join('');
}

// ── Insights ──
function renderInsights(insights) {
  $('insightsGrid').innerHTML = insights.map((text, i) => `
    <div class="insight-card fade-in fade-in-${Math.min(i+1,5)}">
      <span class="insight-num">0${i+1}</span>
      <p class="insight-text">${text}</p>
    </div>
  `).join('');
}

// ── Highlight Comments ──
function renderComments(comments) {
  $('commentsGrid').innerHTML = comments.map(c => `
    <div class="comment-card ${sentimentClass(c.sentiment)}">
      <div class="comment-header">
        <span class="comment-badge ${badgeClass(c.sentiment)}">${sentimentLabel(c.sentiment)}</span>
        <span class="comment-likes">
          <svg viewBox="0 0 20 20" fill="currentColor"><path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v5.43a2 2 0 001.106 1.79l.05.025A4 4 0 008.943 18h5.416a2 2 0 001.962-1.608l1.2-6A2 2 0 0015.56 8H12V4a2 2 0 00-2-2 1 1 0 00-1 1v.667a4 4 0 01-.8 2.4L6.8 7.933a4 4 0 00-.8 2.4z"/></svg>
          ${fmt(c.likes || 0)}
        </span>
      </div>
      <p class="comment-text">${escapeHtml(c.text)}</p>
      <p class="comment-reason">📌 ${c.reason}</p>
    </div>
  `).join('');
}

// ── Advice ──
function renderAdvice(advice) {
  $('adviceList').innerHTML = advice.map(a => `
    <div class="advice-item">
      <span class="priority-dot p-${a.priority}" title="우선순위: ${priorityLabel(a.priority)}"></span>
      <div class="advice-body">
        <div class="advice-title">${a.title} <span style="font-size:.72rem;color:var(--text-3)">(${priorityLabel(a.priority)})</span></div>
        <div class="advice-content">${a.content}</div>
      </div>
    </div>
  `).join('');
}

// ── Requests ──
function renderRequests(requests, improvement) {
  $('requestsList').innerHTML = requests.map(r => `
    <div class="request-item">
      <div class="request-text">▸ ${r.request}</div>
      <div class="request-freq">${r.frequency}</div>
    </div>
  `).join('');

  if (improvement) {
    $('improvementBox').innerHTML = `
      <div class="improvement-box-label">💡 콘텐츠 개선 제안</div>
      <div class="improvement-text">${improvement}</div>
    `;
  }
}

// ── Persona ──
function renderPersona(persona) {
  const pct = engagementPct(persona.engagement_level);
  $('personaCard').innerHTML = `
    <div class="card-label">시청자 페르소나</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px">
      <div>
        <div class="persona-title">📊 시청자 특성</div>
        <p class="persona-desc">${persona.description}</p>
        <div class="persona-tone">💬 댓글 분위기: ${persona.tone}</div>
      </div>
      <div>
        <div class="persona-title">🎯 주요 관심사</div>
        <div class="interest-tags">
          ${(persona.interests || []).map(i => `<span class="interest-tag">${i}</span>`).join('')}
        </div>
        <div class="engagement-bar-wrap" style="margin-top:20px">
          <div class="engagement-label">
            <span>참여도</span>
            <span>${engagementLabel(persona.engagement_level)}</span>
          </div>
          <div class="engagement-bar">
            <div class="engagement-fill" id="engFill" style="width:0%"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  // Animate bar
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const fill = document.getElementById('engFill');
      if (fill) fill.style.width = pct + '%';
    });
  });
}

// ── Escape HTML ──
function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

// ── Loading steps ──
let stepTimer = null;
function startLoadingSteps() {
  const steps = ['step1', 'step2', 'step3'];
  let current = 0;
  steps.forEach(id => {
    const el = $(id);
    el.classList.remove('active', 'done');
  });
  $(steps[0]).classList.add('active');
  current = 0;

  stepTimer = setInterval(() => {
    if (current < steps.length - 1) {
      $(steps[current]).classList.remove('active');
      $(steps[current]).classList.add('done');
      current++;
      $(steps[current]).classList.add('active');
    }
  }, 2500);
}
function stopLoadingSteps() {
  if (stepTimer) clearInterval(stepTimer);
  ['step1','step2','step3'].forEach(id => {
    $(id).classList.remove('active');
    $(id).classList.add('done');
  });
}

// ── Show / Hide sections ──
function showLoading() {
  $('hero').style.minHeight = 'auto';
  $('hero').style.paddingBottom = '40px';
  $('loadingSection').style.display = 'flex';
  $('results').style.display = 'none';
}
function showResults() {
  $('loadingSection').style.display = 'none';
  $('results').style.display = 'block';
  $('results').scrollIntoView({ behavior: 'smooth' });
}
function showHero() {
  $('hero').style.minHeight = '100vh';
  $('hero').style.paddingBottom = '';
  $('loadingSection').style.display = 'none';
  $('results').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Main render ──
function renderDashboard(data) {
  const { video_info: vi, analysis: a, stats: s, video_id } = data;

  // Video info
  $('videoThumb').src    = vi.thumbnail;
  $('videoTitle').textContent  = vi.title;
  $('videoChannel').textContent = vi.channel;
  $('viewCount').textContent   = fmt(vi.view_count) + ' 조회';
  $('likeCount').textContent   = fmt(vi.like_count) + ' 좋아요';
  $('commentCount').textContent = fmt(vi.comment_count) + ' 댓글';
  $('videoLink').href = `https://www.youtube.com/watch?v=${video_id}`;

  // Metrics
  renderMetrics(vi, s, a);

  // Charts
  renderSentimentChart(a.sentiment, a.overall_score);
  renderGaugeChart(a.overall_score);
  renderKeywordsChart(a.keywords || []);
  renderThemesChart(a.content_themes || []);

  // Summary
  $('summaryText').textContent = a.summary || '';

  // Insights
  renderInsights(a.insights || []);

  // Comments
  renderComments(a.highlight_comments || []);

  // Advice
  renderAdvice(a.creator_advice || []);

  // Requests
  renderRequests(a.top_requests || [], a.content_improvement || '');

  // Persona
  if (a.audience_persona) renderPersona(a.audience_persona);
}

// ── Search form ──
const form    = $('searchForm');
const input   = $('urlInput');
const btn     = $('searchBtn');
const errEl   = $('searchError');

function setError(msg) {
  errEl.textContent = msg;
}
function clearError() {
  errEl.textContent = '';
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const url = input.value.trim();
  if (!url) { setError('URL을 입력해주세요.'); return; }
  clearError();

  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = '분석 중...';

  showLoading();
  startLoadingSteps();

  try {
    const res  = await fetch('/api/analyze', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ url }),
    });
    const data = await res.json();

    stopLoadingSteps();

    if (!res.ok || data.error) {
      showHero();
      setError(data.error || '알 수 없는 오류가 발생했습니다.');
    } else {
      renderDashboard(data);
      showResults();
    }
  } catch (err) {
    stopLoadingSteps();
    showHero();
    setError('서버 연결에 실패했습니다. 다시 시도해주세요.');
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = '분석 시작';
  }
});

// ── Re-analyze button ──
$('reanalyzeBtn').addEventListener('click', () => {
  showHero();
  input.value = '';
  input.focus();
});
