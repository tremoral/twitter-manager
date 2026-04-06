import { useState, useEffect } from 'react';
import axios from 'axios';
import '../Settings.css';

const API_URLS = [
  'http://localhost:3001/api',
  'http://127.0.0.1:3001/api',
  'http://10.255.255.254:3001/api',
  '/api'
];

function Settings() {
  const [accounts, setAccounts] = useState([
    { id: 1, account: 'account_1', username: 'fosho_nam', status: 'conectado', config: true },
    { id: 2, account: 'account_2', username: 'cuevadeloso_', status: 'conectado', config: true },
  ]);

  // Cookie state
  const [cookieStatus, setCookieStatus] = useState({ configured: false, count: 0 });
  const [cookieInput, setCookieInput] = useState('');
  const [cookieMsg, setCookieMsg] = useState('');
  const [cookieLoading, setCookieLoading] = useState(false);
  const [inputMode, setInputMode] = useState('header'); // 'header' | 'json'
  const [apiBaseUrl, setApiBaseUrl] = useState(() => localStorage.getItem('apiBaseUrl') || null);

  useEffect(() => {
    checkCookieStatus();
  }, [apiBaseUrl]);

  const getApiUrl = async () => {
    if (apiBaseUrl) {
      return apiBaseUrl;
    }

    for (const url of API_URLS) {
      try {
        await axios.get(`${url}/cookies/status`, { timeout: 2000 });
        localStorage.setItem('apiBaseUrl', url);
        setApiBaseUrl(url);
        return url;
      } catch (e) {
        continue;
      }
    }
    throw new Error('No se pudo conectar al API');
  };

  const checkCookieStatus = async () => {
    try {
      const url = await getApiUrl();
      const res = await axios.get(`${url}/cookies/status`, { timeout: 5000 });
      setCookieStatus(res.data);
    } catch (e) {
      console.error('Error checking cookies:', e);
      setCookieMsg(`❌ Error al conectar: ${e.message}`);
    }
  };

  const saveCookies = async () => {
    setCookieMsg('');
    setCookieLoading(true);
    try {
      const url = await getApiUrl();
      
      let cookies;
      if (inputMode === 'json') {
        cookies = JSON.parse(cookieInput);
        if (!Array.isArray(cookies)) throw new Error('Debe ser un array JSON');
      } else {
        // Parse raw cookie header string: "name1=value1; name2=value2"
        const raw = cookieInput.trim();
        if (!raw) throw new Error('Pega el header de cookies');
        cookies = raw.split('; ').map(pair => {
          const [name, ...rest] = pair.split('=');
          return {
            name: name.trim(),
            value: rest.join('='),
            domain: '.x.com',
            path: '/'
          };
        }).filter(c => c.name && c.value);
        if (cookies.length === 0) throw new Error('No se pudieron parsear cookies del header');
      }

      // Validate critical cookies
      const hasAuth = cookies.some(c => c.name === 'auth_token');
      const hasCt0 = cookies.some(c => c.name === 'ct0');

      console.log('📡 Guardando cookies en:', url);
      console.log('📦 Cookies a guardar:', cookies.length);
      
      const res = await axios.post(`${url}/cookies`, { cookies }, { timeout: 5000 });
      let msg = `✅ ${res.data.message}`;
      if (!hasAuth) msg += '\n⚠️ FALTA auth_token — la cookie más importante. Asegurate de copiar el header completo.';
      if (!hasCt0) msg += '\n⚠️ FALTA ct0 (CSRF token)';
      if (hasAuth && hasCt0) msg += ' (incluye auth_token y ct0 ✓)';
      setCookieMsg(msg);
      setCookieInput('');
      checkCookieStatus();
    } catch (e) {
      const msg = e.response?.data?.error || e.message;
      console.error('Error guardando cookies:', e);
      setCookieMsg(`❌ Error: ${msg}`);
    } finally {
      setCookieLoading(false);
    }
  };

  const deleteCookies = async () => {
    try {
      const url = await getApiUrl();
      await axios.delete(`${url}/cookies`, { timeout: 5000 });
      setCookieMsg('🗑️ Cookies eliminadas');
      checkCookieStatus();
    } catch (e) {
      setCookieMsg(`❌ Error: ${e.message}`);
    }
  };

  return (
    <div className="settings-page">
      <h1>⚙️ Configuración</h1>

      {/* ── Cookie injection section ── */}
      <div className="config-section">
        <h2>🍪 Cookies de Sesión X.com</h2>
        <p className="section-desc">
          Inyecta cookies de tu sesión de X.com para que el scraper pueda acceder a listas de following y tweets completos.
        </p>

        <div className="cookie-status">
          {cookieStatus.configured
            ? <span className="status-active">✅ {cookieStatus.count} cookies configuradas
                {cookieStatus.hasAuth ? ' (auth_token ✓)' : ' ⚠️ falta auth_token'}
              </span>
            : <span className="status-inactive">⚠️ Sin cookies — el scraper funciona sin autenticación (acceso limitado)</span>
          }
        </div>

        <details className="cookie-help" open>
          <summary>📋 Cómo extraer las cookies (método Network tab — incluye HttpOnly)</summary>
          <div className="help-content">
            <p><strong>El método anterior (Console) NO captura <code>auth_token</code></strong> porque es HttpOnly. Usa este método:</p>
            <ol>
              <li>Abre <strong>x.com</strong> en Edge/Chrome e <strong>inicia sesión</strong></li>
              <li>Presiona <strong>F12</strong> → pestaña <strong>Network</strong> (Red)</li>
              <li><strong>Recarga la página</strong> (F5)</li>
              <li>En la lista de peticiones, haz clic en la <strong>primera</strong> (la que dice <code>x.com</code> o el dominio)</li>
              <li>En el panel derecho, busca <strong>Request Headers</strong> → <strong>Cookie:</strong></li>
              <li>Haz <strong>clic derecho en el valor</strong> del header Cookie → <strong>Copy value</strong></li>
              <li>Pega el texto en el campo de abajo</li>
            </ol>
            <p className="help-note">El header se ve algo así: <code>dnt=1; auth_token=abc123...; ct0=xyz789...; twid=u%3D...</code></p>
          </div>
        </details>

        <div className="input-mode-tabs">
          <button 
            className={`tab-btn ${inputMode === 'header' ? 'active' : ''}`}
            onClick={() => setInputMode('header')}
          >
            📋 Cookie Header (recomendado)
          </button>
          <button 
            className={`tab-btn ${inputMode === 'json' ? 'active' : ''}`}
            onClick={() => setInputMode('json')}
          >
            {'{ }'} JSON Array
          </button>
        </div>

        <div className="form-group">
          <label>{inputMode === 'header' ? 'Pegar Cookie header (del Network tab):' : 'Pegar cookies JSON array:'}</label>
          <textarea
            className="cookie-textarea"
            rows={inputMode === 'header' ? 4 : 8}
            placeholder={inputMode === 'header' 
              ? 'dnt=1; auth_token=abc123...; ct0=xyz789...; twid=u%3D848074...; guest_id=v1%3A...'
              : '[{"name":"auth_token","value":"...","domain":".x.com","path":"/"}]'
            }
            value={cookieInput}
            onChange={e => setCookieInput(e.target.value)}
          />
        </div>

        <div className="cookie-actions">
          <button className="btn btn-primary" onClick={saveCookies} disabled={cookieLoading || !cookieInput.trim()}>
            {cookieLoading ? '⏳ Guardando...' : '💾 Guardar Cookies'}
          </button>
          {cookieStatus.configured && (
            <button className="btn btn-danger" onClick={deleteCookies}>
              🗑️ Eliminar Cookies
            </button>
          )}
        </div>
        {cookieMsg && <p className="cookie-msg">{cookieMsg}</p>}
      </div>

      {/* ── Accounts section ── */}
      <div className="config-section">
        <h2>Cuentas de Twitter</h2>
        <div className="accounts-list">
          {accounts.map((account) => (
            <div key={account.id} className="account-item">
              <div className="account-info">
                <h3>
                  {account.status === 'conectado' ? '✅' : '⏳'} @{account.username}
                </h3>
                <p>Estado: <span className={account.status === 'conectado' ? 'status-active' : 'status-inactive'}>
                  {account.status === 'conectado' ? 'Conectado' : 'No conectado'}
                </span></p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Settings;
