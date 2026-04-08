import { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, ArcElement,
  Title, Tooltip, Legend
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import '../Analytics.css';

const API_URLS = [
  'http://localhost:3003/api',
  'http://127.0.0.1:3003/api',
  'http://10.255.255.254:3003/api',
  '/api'
];

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [apiBaseUrl, setApiBaseUrl] = useState(() => localStorage.getItem('apiBaseUrl') || null);

  useEffect(() => { loadAnalytics(); }, [apiBaseUrl]);

  const getApiUrl = async () => {
    if (apiBaseUrl) {
      try {
        await axios.get(`${apiBaseUrl}/status`, { timeout: 2000 });
        return apiBaseUrl;
      } catch (e) {
        localStorage.removeItem('apiBaseUrl');
        setApiBaseUrl(null);
      }
    }
    for (const url of API_URLS) {
      try {
        await axios.get(`${url}/status`, { timeout: 2000 });
        localStorage.setItem('apiBaseUrl', url);
        setApiBaseUrl(url);
        return url;
      } catch (e) { continue; }
    }
    throw new Error('No se pudo conectar al API');
  };

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      const url = await getApiUrl();
      const res = await axios.get(`${url}/analytics`);
      setData(res.data);
    } catch (err) {
      console.error('Error loading analytics:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading-container"><p>⏳ Cargando análisis...</p></div>;
  if (error) return <div className="loading-container"><p>❌ Error: {error}</p><button onClick={loadAnalytics}>Reintentar</button></div>;
  if (!data) return <div className="loading-container"><p>No hay datos disponibles.</p></div>;

  const hourLabels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
  const hourChartData = {
    labels: hourLabels,
    datasets: [{
      label: 'Tweets por hora',
      data: data.hourDistribution,
      backgroundColor: data.hourDistribution.map((_, i) => {
        const max = Math.max(...data.hourDistribution);
        const ratio = data.hourDistribution[i] / (max || 1);
        return `rgba(88, 166, 255, ${0.3 + ratio * 0.7})`;
      }),
      borderColor: 'rgba(88, 166, 255, 1)',
      borderWidth: 1,
    }]
  };

  const dayChartData = {
    labels: data.dayDistribution.map(d => d.day),
    datasets: [{
      label: 'Tweets por día',
      data: data.dayDistribution.map(d => d.count),
      backgroundColor: [
        'rgba(248, 81, 73, 0.6)', 'rgba(88, 166, 255, 0.6)', 'rgba(63, 185, 80, 0.6)',
        'rgba(210, 153, 34, 0.6)', 'rgba(188, 140, 255, 0.6)', 'rgba(255, 123, 114, 0.6)',
        'rgba(121, 192, 255, 0.6)',
      ],
      borderWidth: 1,
    }]
  };

  const langTotal = (data.languages.es || 0) + (data.languages.en || 0) + (data.languages.pt || 0) + (data.languages.other || 0);
  const langChartData = {
    labels: ['Español', 'English', 'Português', 'Otro'],
    datasets: [{
      data: [data.languages.es, data.languages.en, data.languages.pt, data.languages.other],
      backgroundColor: ['rgba(88, 166, 255, 0.8)', 'rgba(63, 185, 80, 0.8)', 'rgba(210, 153, 34, 0.8)', 'rgba(139, 148, 158, 0.8)'],
      borderColor: '#161b22',
      borderWidth: 2,
    }]
  };

  const imageCompareData = {
    labels: ['Con imagen', 'Sin imagen'],
    datasets: [{
      label: 'Avg Likes',
      data: [data.imageStats.avgLikesWithImage, data.imageStats.avgLikesNoImage],
      backgroundColor: ['rgba(63, 185, 80, 0.7)', 'rgba(139, 148, 158, 0.5)'],
      borderWidth: 1,
    }]
  };

  const chartOpts = {
    responsive: true,
    plugins: { legend: { display: false }, tooltip: { mode: 'index' } },
    scales: { y: { beginAtZero: true, ticks: { color: '#8b949e' } }, x: { ticks: { color: '#8b949e' } } }
  };

  const peakHour = data.hourDistribution.indexOf(Math.max(...data.hourDistribution));
  const peakDay = data.dayDistribution.reduce((a, b) => a.count > b.count ? a : b, { day: '-', count: 0 });

  // Multi-URL image src helper
  const imgSrc = (urlPath) => {
    if (!urlPath) return null;
    if (urlPath.startsWith('http')) return urlPath;
    const base = apiBaseUrl || '';
    return base.replace('/api', '') + urlPath;
  };

  return (
    <div className="analytics-page">
      <h1>📊 Análisis de Red</h1>

      {/* Summary cards */}
      <div className="dashboard-grid">
        <div className="stat-card">
          <h3>Usuarios</h3>
          <p className="big-number">{data.totalUsers}</p>
          <small>{data.usersWithTweets} con tweets</small>
        </div>
        <div className="stat-card">
          <h3>Tweets</h3>
          <p className="big-number">{data.totalTweets.toLocaleString()}</p>
          <small>~{data.avgTweetsPerUser} por usuario</small>
        </div>
        <div className="stat-card">
          <h3>Largo promedio</h3>
          <p className="big-number">{data.avgTweetLength}</p>
          <small>caracteres/tweet</small>
        </div>
        <div className="stat-card">
          <h3>Hora pico</h3>
          <p className="big-number">{peakHour}:00</p>
          <small>{data.hourDistribution[peakHour]} tweets</small>
        </div>
        <div className="stat-card">
          <h3>Día pico</h3>
          <p className="big-number">{peakDay.day}</p>
          <small>{peakDay.count} tweets</small>
        </div>
      </div>

      {/* Posting hours chart */}
      <div className="charts-section">
        <h2>🕐 Distribución por Hora</h2>
        <div className="chart-container">
          <Bar data={hourChartData} options={chartOpts} />
        </div>
      </div>

      {/* Day of week chart */}
      <div className="charts-section">
        <h2>📅 Distribución por Día</h2>
        <div className="chart-container chart-small">
          <Bar data={dayChartData} options={chartOpts} />
        </div>
      </div>

      {/* Two columns: Languages + Image stats */}
      <div className="analytics-two-col">
        <div className="charts-section">
          <h2>🌐 Idiomas Detectados</h2>
          <div className="chart-container chart-doughnut">
            <Doughnut data={langChartData} options={{
              responsive: true,
              plugins: {
                legend: { position: 'bottom', labels: { color: '#c9d1d9' } },
                tooltip: {
                  callbacks: {
                    label: (ctx) => {
                      const pct = langTotal > 0 ? ((ctx.raw / langTotal) * 100).toFixed(1) : 0;
                      return `${ctx.label}: ${ctx.raw} (${pct}%)`;
                    }
                  }
                }
              }
            }} />
          </div>
        </div>
        <div className="charts-section">
          <h2>📸 Impacto de Imágenes</h2>
          <div className="chart-container">
            <Bar data={imageCompareData} options={{
              ...chartOpts,
              plugins: { ...chartOpts.plugins, legend: { display: true, labels: { color: '#c9d1d9' } } }
            }} />
            <div className="image-stats-text">
              <p><strong>{data.imageStats.tweetsWithImages}</strong> tweets con imagen</p>
              <p><strong>{data.imageStats.tweetsNoImages}</strong> tweets sin imagen</p>
            </div>
          </div>
        </div>
      </div>

      {/* Top words */}
      <div className="charts-section">
        <h2>💬 Palabras Más Usadas</h2>
        <div className="word-cloud">
          {data.topWords.map((w, i) => (
            <span key={i} className="word-tag" style={{
              fontSize: `${Math.max(0.8, Math.min(2.2, 0.8 + (w.count / data.topWords[0].count) * 1.4))}rem`,
              opacity: 0.5 + (w.count / data.topWords[0].count) * 0.5,
            }}>
              {w.word} <small>({w.count})</small>
            </span>
          ))}
        </div>
      </div>

      {/* Hashtags */}
      {data.topHashtags.length > 0 && (
        <div className="charts-section">
          <h2># Hashtags Populares</h2>
          <div className="hashtag-list">
            {data.topHashtags.map((h, i) => (
              <span key={i} className="hashtag-tag">{h.tag} <small>({h.count})</small></span>
            ))}
          </div>
        </div>
      )}

      {/* Top tweets by likes */}
      <div className="charts-section">
        <h2>🔥 Tweets con Más Interacción</h2>
        <div className="top-tweets-list">
          {data.topTweetsByLikes.map((t, i) => (
            <div key={i} className="top-tweet-card">
              <div className="top-tweet-header">
                <strong>@{t.username}</strong>
                <span className="tweet-metrics">❤️ {t.likes} • 🔁 {t.retweets}</span>
              </div>
              <p className="tweet-text-preview">{t.text}</p>
              {t.image && (
                <img
                  src={imgSrc(t.image)}
                  alt="tweet"
                  className="top-tweet-img"
                  loading="lazy"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Top users by engagement */}
      <div className="charts-section">
        <h2>👑 Usuarios con Más Engagement</h2>
        <div className="top-users-table">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Usuario</th>
                <th>Followers</th>
                <th>Tweets</th>
                <th>Total ❤️</th>
                <th>Avg ❤️</th>
                <th>Tipo</th>
              </tr>
            </thead>
            <tbody>
              {data.topUsers.map((u, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td className="user-cell">
                    {u.profileImage && (
                      <img
                        src={imgSrc(u.profileImage)}
                        alt=""
                        className="mini-avatar"
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    )}
                    @{u.username}
                  </td>
                  <td>{u.followers.toLocaleString()}</td>
                  <td>{u.tweetCount}</td>
                  <td>{u.totalLikes.toLocaleString()}</td>
                  <td>{u.avgLikes}</td>
                  <td><span className={`tipo-badge tipo-${u.tipo}`}>{u.tipo}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Analytics;
