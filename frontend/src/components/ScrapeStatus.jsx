import { useState, useEffect } from 'react';
import '../styles/ScrapeStatus.css';

export default function ScrapeStatus() {
  const [scrapeState, setScrapeState] = useState(null);
  const [isPolling, setIsPolling] = useState(true);
  const [showNotification, setShowNotification] = useState(true);

  useEffect(() => {
    if (!isPolling || !showNotification) return;

    const fetchStatus = async () => {
      try {
        const response = await fetch('http://localhost:3003/api/scrape-network/status');
        const data = await response.json();
        setScrapeState(data);
        
        // Auto-close after 5 seconds when done
        if (data.phase === 'done' && showNotification) {
          setTimeout(() => {
            setShowNotification(false);
          }, 5000);
        }
      } catch (error) {
        console.error('Error fetching scrape status:', error);
      }
    };

    // Fetch immediately
    fetchStatus();

    // Then poll every second
    const interval = setInterval(fetchStatus, 1000);

    return () => clearInterval(interval);
  }, [isPolling, showNotification]);

  const handleStop = async () => {
    if (!scrapeState?.running) return;

    try {
      const response = await fetch('http://localhost:3003/api/scrape-network/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      setScrapeState(data.state);
    } catch (error) {
      console.error('Error stopping scrape:', error);
    }
  };

  if (!scrapeState || scrapeState.phase === 'idle' || !showNotification) {
    return null; // No mostrar nada si no hay scraping o fue cerrado
  }

  const progress = scrapeState.totalFollowing > 0 
    ? Math.round((scrapeState.processed / scrapeState.totalFollowing) * 100)
    : 0;

  const statusColors = {
    'extracting_following': '#3498db',
    'scraping_tweets': '#2ecc71',
    'done': '#27ae60',
    'error': '#e74c3c',
    'stopped': '#f39c12',
    'idle': '#95a5a6'
  };

  const statusLabels = {
    'extracting_following': '🔍 Extrayendo Following',
    'scraping_tweets': '📥 Descargando Tweets',
    'done': '✅ Completado',
    'error': '❌ Error',
    'stopped': '🛑 Detenido',
    'idle': 'Inactivo'
  };

  return (
    <div className="scrape-status-container">
      <div className="scrape-status-card">
        <div className="scrape-header">
          <h3>📊 Estado del Scraping</h3>
          <button 
            className="close-btn"
            onClick={() => setShowNotification(false)}
            title="Cerrar notificación"
          >
            ✕
          </button>
        </div>

        {/* Status Badge */}
        <div className="status-badge" style={{ backgroundColor: statusColors[scrapeState.phase] }}>
          {statusLabels[scrapeState.phase]}
        </div>

        {/* Account Info */}
        <div className="account-info">
          <span className="label">Cuenta:</span>
          <span className="value">@{scrapeState.sourceAccount}</span>
        </div>

        {/* Progress Bar */}
        <div className="progress-container">
          <div className="progress-info">
            <span className="progress-label">Progreso</span>
            <span className="progress-percentage">{progress}%</span>
          </div>
          <div className="progress-bar">
            <div 
              className="progress-fill"
              style={{ 
                width: `${progress}%`,
                backgroundColor: statusColors[scrapeState.phase]
              }}
            />
          </div>
          <div className="progress-text">
            {scrapeState.processed} / {scrapeState.totalFollowing} usuarios
          </div>
        </div>

        {/* Current User */}
        {scrapeState.currentUser && (
          <div className="current-user">
            <span className="label">Procesando:</span>
            <span className="value">@{scrapeState.currentUser}</span>
          </div>
        )}

        {/* Stats */}
        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-label">Completados</span>
            <span className="stat-value">{scrapeState.processed}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Errores</span>
            <span className="stat-value" style={{ color: '#e74c3c' }}>
              {scrapeState.errors.length}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Total</span>
            <span className="stat-value">{scrapeState.totalFollowing}</span>
          </div>
        </div>

        {/* Recent Logs */}
        <div className="logs-container">
          <h4>📋 Logs Recientes</h4>
          <div className="logs-list">
            {scrapeState.log.slice(-5).map((log, idx) => (
              <div key={idx} className="log-entry">
                {log}
              </div>
            ))}
          </div>
        </div>

        {/* Error List */}
        {scrapeState.errors.length > 0 && (
          <div className="errors-container">
            <h4>⚠️ Errores</h4>
            <div className="errors-list">
              {scrapeState.errors.slice(-3).map((err, idx) => (
                <div key={idx} className="error-entry">
                  <span className="error-user">@{err.username}:</span>
                  <span className="error-msg">{err.error}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="actions">
          {scrapeState.running && (
            <button 
              className="btn btn-stop"
              onClick={handleStop}
            >
              🛑 Detener Scraping
            </button>
          )}
          {(scrapeState.phase === 'done' || scrapeState.phase === 'error' || scrapeState.phase === 'stopped') && (
            <button 
              className="btn btn-close"
              onClick={() => setShowNotification(false)}
            >
              Cerrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
