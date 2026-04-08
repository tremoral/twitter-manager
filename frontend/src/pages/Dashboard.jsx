import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import '../Dashboard.css';

const API_URLS = [
  'http://localhost:3003/api',
  'http://127.0.0.1:3003/api',
  'http://10.255.255.254:3003/api',
  '/api' // Fallback al proxy
];

const SOURCE_ACCOUNTS = ['fosho_nam', 'cuevadeloso_'];

function Dashboard() {
  const [status, setStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [networkState, setNetworkState] = useState(null);
  const [selectedAccount, setSelectedAccount] = useState(SOURCE_ACCOUNTS[0]);
  const [maxFollowing, setMaxFollowing] = useState(100);
  const [tweetsPerUser, setTweetsPerUser] = useState(100);
  const [apiBaseUrl, setApiBaseUrl] = useState(() => localStorage.getItem('apiBaseUrl') || null);
  const pollingRef = useRef(null);

  useEffect(() => {
    loadStatus();
    checkNetworkStatus();
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [apiBaseUrl]);

  // Helper para obtener URL de API (intenta múltiples si no la tiene)
  const getApiUrl = async () => {
    if (apiBaseUrl) {
      return apiBaseUrl;
    }

    for (const url of API_URLS) {
      try {
        await axios.get(`${url}/status`, { timeout: 2000 });
        localStorage.setItem('apiBaseUrl', url);
        setApiBaseUrl(url);
        return url;
      } catch (e) {
        continue;
      }
    }
    throw new Error('No se pudo conectar al API');
  };

  const loadStatus = async () => {
    try {
      const url = await getApiUrl();
      const response = await axios.get(`${url}/status`, { timeout: 5000 });
      setStatus(response.data);
    } catch (error) {
      console.error('Error loading status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const checkNetworkStatus = async () => {
    try {
      const url = apiBaseUrl || '/api';
      const response = await axios.get(`${url}/scrape-network/status`, { timeout: 3000 });
      setNetworkState(response.data);
      if (response.data.running && !pollingRef.current) {
        startPolling();
      }
    } catch (e) {
      // endpoint not ready yet
    }
  };

  const startPolling = () => {
    if (pollingRef.current) return;
    pollingRef.current = setInterval(async () => {
      try {
        const url = apiBaseUrl || '/api';
        const response = await axios.get(`${url}/scrape-network/status`, { timeout: 3000 });
        setNetworkState(response.data);
        if (!response.data.running) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
      } catch (e) { /* ignore */ }
    }, 3000);
  };

  const startNetworkScrape = async () => {
    try {
      const url = await getApiUrl();
      console.log('📡 Iniciando scrape en:', url);
      
      const response = await axios.post(`${url}/scrape-network`, {
        sourceUsername: selectedAccount,
        maxFollowing,
        tweetsPerUser,
      }, { timeout: 5000 });
      
      console.log('✅ Respuesta scrape:', response.data);
      startPolling();
      // Immediate status check
      setTimeout(checkNetworkStatus, 500);
    } catch (error) {
      console.error('❌ Error iniciando scraping de red:', error);
      console.error('Response:', error.response?.data);
      alert('Error al iniciar el scraping: ' + (error.response?.data?.error || error.message));
    }
  };

  const getPhaseLabel = (phase) => {
    const labels = {
      idle: '⏸️ En espera',
      extracting_following: `🔍 Extrayendo following (Batch ${networkState?.batch || '?'})...`,
      scraping_tweets: `📥 Descargando tweets (Batch ${networkState?.batch || '?'})...`,
      done: '✅ Completado',
      error: '❌ Error',
      stopped: '🛑 Detenido',
    };
    return labels[phase] || phase;
  };

  const getProgressPercent = () => {
    if (!networkState || networkState.targetAccounts === 0) return 0;
    if (networkState.phase === 'extracting_following') return Math.max(2, Math.round((networkState.totalScraped / networkState.targetAccounts) * 100));
    if (networkState.phase === 'done') return 100;
    // Global progress based on totalScraped vs target
    const globalProgress = (networkState.totalScraped + (networkState.processed || 0)) / networkState.targetAccounts;
    return Math.min(99, Math.round(globalProgress * 100));
  };

  if (isLoading) {
    return (
      <div className="loading-container">
        <p>⏳ Cargando información...</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <h1>🐦 Twitter Network Manager</h1>
      
      <div className="status-panel">
        <h2>Estado del Sistema</h2>
        <div className="status-cards">
          <div className="card">
            <h3>Scraper</h3>
            <p className="status-active">activo</p>
          </div>
          <div className="card">
            <h3>Cuentas Fuente</h3>
            <p>{SOURCE_ACCOUNTS.join(', ')}</p>
          </div>
          <div className="card">
            <h3>Estado</h3>
            <p>{networkState ? getPhaseLabel(networkState.phase) : 'Listo'}</p>
          </div>
        </div>
      </div>

      <div className="scrape-config">
        <h2>🚀 Scraping de Red</h2>
        <p className="description">
          Selecciona una cuenta fuente. El sistema extraerá las cuentas que sigue
          y descargará los tweets de cada una para analizarlas.
        </p>
        
        <div className="config-form">
          <div className="form-group">
            <label>Cuenta fuente:</label>
            <select value={selectedAccount} onChange={e => setSelectedAccount(e.target.value)} className="select">
              {SOURCE_ACCOUNTS.map(acc => (
                <option key={acc} value={acc}>@{acc}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Máx. cuentas following:</label>
            <input type="number" value={maxFollowing} onChange={e => setMaxFollowing(Number(e.target.value))} min={5} max={500} className="input" />
          </div>
          <div className="form-group">
            <label>Tweets por cuenta:</label>
            <input type="number" value={tweetsPerUser} onChange={e => setTweetsPerUser(Number(e.target.value))} min={5} max={100} className="input" />
          </div>
          <button 
            className="btn btn-primary" 
            onClick={startNetworkScrape} 
            disabled={networkState?.running}
          >
            {networkState?.running ? '⏳ En curso...' : '🚀 Iniciar Scraping de Red'}
          </button>
        </div>
      </div>

      {networkState && networkState.phase !== 'idle' && (
        <div className="progress-section">
          <h2>📊 Progreso</h2>
          <div className="progress-info">
            <p><strong>Cuenta fuente:</strong> @{networkState.sourceAccount}</p>
            <p><strong>Fase:</strong> {getPhaseLabel(networkState.phase)}</p>
            {networkState.targetAccounts > 0 && (
              <p><strong>Global:</strong> {networkState.totalScraped || 0}/{networkState.targetAccounts} cuentas scrapeadas</p>
            )}
            {networkState.batch > 0 && (
              <p><strong>Batch actual:</strong> #{networkState.batch} — {networkState.processed || 0}/{networkState.totalFollowing || 0} en este batch</p>
            )}
            {networkState.totalSkipped > 0 && (
              <p><strong>Saltadas (ya completas):</strong> {networkState.totalSkipped}</p>
            )}
            {networkState.currentUser && networkState.running && (
              <p><strong>Procesando:</strong> @{networkState.currentUser}</p>
            )}
            {networkState.errors.length > 0 && (
              <p><strong>Errores:</strong> {networkState.errors.length}</p>
            )}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${getProgressPercent()}%` }}></div>
          </div>
          <p className="progress-percent">{getProgressPercent()}%</p>

          {networkState.log.length > 0 && (
            <div className="log-container">
              <h3>📝 Log</h3>
              <div className="log-output">
                {networkState.log.slice(-15).map((line, i) => (
                  <div key={i} className="log-line">{line}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="quick-actions">
        <h2>Navegación</h2>
        <div className="action-buttons">
          <button className="btn btn-secondary" onClick={() => window.location.href = '/users'}>
            👥 Ver Usuarios Analizados
          </button>
          <button className="btn btn-secondary" onClick={() => window.location.href = '/analytics'}>
            📈 Ver Análisis
          </button>
          <button className="btn btn-secondary" onClick={() => window.location.href = '/settings'}>
            ⚙️ Configuración
          </button>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
