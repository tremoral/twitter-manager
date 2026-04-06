import { useState, useEffect } from 'react';
import axios from 'axios';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import '../Analytics.css';

const API_BASE_URL = '/api';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function Analytics() {
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [top50, setTop50] = useState([]);

  useEffect(() => {
    loadAnalysis();
  }, []);

  const loadAnalysis = async () => {
    try {
      setLoading(true);
      
      // Simular carga de análisis
      const mockAnalysis = {
        totalUsers: 3000,
        totalTweets: 300000,
        topStates: [
          { estado: 'CDMX', users: 800, tweets: 80000 },
          { estado: 'Jalisco', users: 500, tweets: 50000 },
          { estado: 'Nuevo León', users: 450, tweets: 45000 },
          { estado: 'Querétaro', users: 300, tweets: 30000 },
          { estado: 'Estado de México', users: 250, tweets: 25000 },
        ],
        languageStats: {
          avgPostLength: 125,
          mostUsedHashtags: ['#negocios', '#emprendimiento', '#México', '#ideas'],
          sentiment: { positive: 65, neutral: 25, negative: 10 },
          topCopyPatterns: [
            { pattern: 'Lista de beneficios', count: 150 },
            { pattern: 'Pregunta retórica', count: 120 },
            { pattern: 'Testimonio social', count: 90 },
            { pattern: 'Directo al punto', count: 80 },
            { pattern: 'Cita inspiradora', count: 60 },
          ]
        },
        postingCadence: {
          avgPostsPerDay: 3.5,
          avgPostsPerHour: 0.15,
          peakHours: [10, 11, 12, 13, 14, 15, 16, 17],
          peakDay: 'Jueves',
          consistency: 'Alta'
        }
      };
      
      setAnalysis(mockAnalysis);
      setLoading(false);
    } catch (err) {
      console.error('Error loading analysis:', err);
      setLoading(false);
    }
  };

  const top50Analysis = [
    { username: 'juanperez', followers: 125000, state: 'CDMX', postsPerDay: 4 },
    { username: 'mariagarcia', followers: 89000, state: 'Jalisco', postsPerDay: 3 },
    { username: 'carloslopez', followers: 67000, state: 'Nuevo León', postsPerDay: 2 },
    { username: 'anafernandez', followers: 45000, state: 'Querétaro', postsPerDay: 2 },
    { username: 'luisortega', followers: 38000, state: 'CDMX', postsPerDay: 1 },
  ];

  const chartData = {
    labels: ['Jueves', 'Viernes', 'Sábado', 'Domingo', 'Lunes', 'Martes', 'Miércoles'],
    datasets: [
      {
        label: 'CDMX',
        data: [80, 75, 50, 60, 70, 65, 70],
        backgroundColor: 'rgba(255, 99, 132, 0.5)'
      },
      {
        label: 'Jalisco',
        data: [60, 70, 40, 55, 65, 60, 65],
        backgroundColor: 'rgba(54, 162, 235, 0.5)'
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: { position: 'top' }
    },
    scales: {
      y: { beginAtZero: true }
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <p>⏳ Cargando análisis...</p>
      </div>
    );
  }

  return (
    <div className="analytics-page">
      <h1>📊 Análisis de Redes</h1>
      
      {analysis && (
        <div className="dashboard-grid">
          <div className="stat-card">
            <h3>Total Usuarios</h3>
            <p className="big-number">{analysis.totalUsers}</p>
            <small>3,000 seguidores</small>
          </div>
          
          <div className="stat-card">
            <h3>Total Tweets</h3>
            <p className="big-number">{analysis.totalTweets.toLocaleString()}</p>
            <small>{analysis.languageStats.avgPostLength} caracteres promedio</small>
          </div>
          
          <div className="stat-card">
            <h3>Top 50 por Followers</h3>
            <p className="big-number">{top50.length}</p>
            <small>Usuarios clave identificados</small>
          </div>
        </div>
      )}

      {analysis && (
        <div className="charts-section">
          <h2>Distribución por Estado</h2>
          <div className="chart-container">
            <Bar options={chartOptions} data={chartData} />
          </div>
        </div>
      )}

      {analysis && (
        <div className="cadence-section">
          <h2>Cadencia de Publicación (Top 50)</h2>
          <div className="cadence-info">
            <p><strong>Publicaciones promedio/día:</strong> {analysis.postingCadence.avgPostsPerDay}</p>
            <p><strong>Horas pico:</strong> {analysis.postingCadence.peakHours.join(', ')}</p>
            <p><strong>Día más activo:</strong> {analysis.postingCadence.peakDay}</p>
            <p><strong>Consistencia:</strong> {analysis.postingCadence.consistency}</p>
          </div>
        </div>
      )}

      {analysis && (
        <div className="language-section">
          <h2>Análisis de Lenguaje</h2>
          <div className="language-stats">
            <div className="stat-item">
              <span>Sentimiento positivo:</span>
              <span className="positive">{analysis.languageStats.sentiment.positive}%</span>
            </div>
            <div className="stat-item">
              <span>Sentimiento neutral:</span>
              <span className="neutral">{analysis.languageStats.sentiment.neutral}%</span>
            </div>
            <div className="stat-item">
              <span>Sentimiento negativo:</span>
              <span className="negative">{analysis.languageStats.sentiment.negative}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Analytics;
