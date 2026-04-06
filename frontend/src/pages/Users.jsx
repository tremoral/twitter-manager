import { useState, useEffect } from 'react';
import axios from 'axios';
import '../Users.css';

// Intentar múltiples URLs de API
const API_URLS = [
  'http://localhost:3001/api',
  'http://127.0.0.1:3001/api',
  'http://10.255.255.254:3001/api',
  '/api' // Fallback al proxy
];

function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterState, setFilterState] = useState('Todos');
  const [filterTipo, setFilterTipo] = useState('Todos');
  const [showExport, setShowExport] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [apiBaseUrl, setApiBaseUrl] = useState(null);


  const states = [
    'CDMX', 'Jalisco', 'Nuevo León', 'Estado de México', 'Querétaro',
    'Puebla', 'Yucatán', 'Veracruz', 'QROO', 'Otra', 'No especificada'
  ];

  const tiposFilter = ['Todos', 'activo', 'pasivo', 'modelo'];

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Si ya tenemos una URL que funciona, usarla
      if (apiBaseUrl) {
        console.log('✅ Usando API URL conocida:', apiBaseUrl);
        const response = await axios.get(`${apiBaseUrl}/users`, {
          headers: {'Content-Type': 'application/json'},
          timeout: 5000
        });
        console.log('✅ Respuesta API:', response.data);
        setUsers(response.data.users || []);
        setLoading(false);
        return;
      }

      // Intentar múltiples URLs hasta encontrar una que funcione
      let success = false;
      let lastError = null;

      for (const url of API_URLS) {
        try {
          console.log(`📡 Intentando: ${url}/users`);
          const response = await axios.get(`${url}/users`, {
            headers: {'Content-Type': 'application/json'},
            timeout: 3000
          });
          
          console.log(`✅ Conexión exitosa a ${url}`);
          console.log('📊 Usuarios recibidos:', response.data.users?.length || 0);
          
          setApiBaseUrl(url);
          setUsers(response.data.users || []);
          success = true;
          setLoading(false);
          break;
        } catch (err) {
          lastError = err;
          console.log(`❌ Falló ${url}:`, err.message);
          continue;
        }
      }

      if (!success) {
        throw new Error(`No se pudo conectar al API desde ninguna URL. Último error: ${lastError?.message}`);
      }
    } catch (err) {
      console.error('❌ Error completo:', err);
      setError(`Error: ${err.message}`);
      setUsers([]);
      setLoading(false);
    }
  };

  const exportToCSV = async () => {
    if (!apiBaseUrl) {
      alert('Primero conecta al API cargando usuarios');
      return;
    }
    
    try {
      setShowExport(true);
      const response = await axios.post(`${apiBaseUrl}/csv`, { outputFileName: 'all_users.csv' }, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'all_users.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      setShowExport(false);
    } catch (err) {
      alert('Error al exportar CSV');
      setShowExport(false);
    }
  };

  const filteredUsers = users.filter(user => {
    const stateMatch = filterState === 'Todos' || user.estado === filterState;
    const tipoMatch = filterTipo === 'Todos' || user.tipo === filterTipo;
    return stateMatch && tipoMatch;
  });

  return (
    <div className="users-page">
      <h1>👥 Usuarios Analizados</h1>
      
      <div className="filter-bar">
        <div className="filter-group">
          <label>Filtrar por Estado:</label>
          <select 
            value={filterState} 
            onChange={(e) => setFilterState(e.target.value)}
            className="select"
          >
            <option value="Todos">Todos</option>
            {states.map(state => (
              <option key={state} value={state}>{state}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>Filtrar por Tipo:</label>
          <select 
            value={filterTipo} 
            onChange={(e) => setFilterTipo(e.target.value)}
            className="select"
          >
            {tiposFilter.map(tipo => (
              <option key={tipo} value={tipo}>{tipo}</option>
            ))}
          </select>
        </div>
        
        <button className="btn btn-primary" onClick={exportToCSV} disabled={showExport}>
          {showExport ? '⏳ Exportando...' : '📥 Exportar CSV'}
        </button>
      </div>

      {error && (
        <div className="error-message">
          <p>❌ {error}</p>
        </div>
      )}

      {loading && <p className="loading-text">Cargando usuarios...</p>}

      <div className="users-grid">
        {filteredUsers.map((user, index) => (
          <div key={index} className="user-card">
            {/* Profile Section */}
            <div className="card-profile-section">
              <div className="profile-image-container">
                {user.profileImage ? (
                  <img 
                    src={user.profileImage} 
                    alt={user.username}
                    className="profile-image"
                    onError={(e) => {
                      e.target.style.display = 'none';
                      e.target.nextSibling.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div className="profile-placeholder" style={{ display: user.profileImage ? 'none' : 'flex' }}>
                  <span>No Image</span>
                </div>
              </div>
              
              <div className="profile-info">
                <h3>@{user.username}</h3>
                <p className="display-name">{user.displayName}</p>
                <div className="followers-badge">
                  👥 {(user.followers || 0).toLocaleString()} followers
                </div>
              </div>
            </div>

            {/* Bio Section */}
            {user.bio && (
              <div className="bio-section">
                <p className="bio-text">{user.bio.substring(0, 150)}{user.bio.length > 150 ? '...' : ''}</p>
              </div>
            )}

            {/* Analysis Tags */}
            <div className="analysis-tags">
              {user.estado && (
                <span className={`tag tag-estado tag-${user.estado.toLowerCase()}`}>
                  {user.estado}
                </span>
              )}
              {user.tipo && (
                <span className={`tag tag-tipo tag-${user.tipo.toLowerCase()}`}>
                  {user.tipo}
                </span>
              )}
              {user.modelo && (
                <span className="tag tag-modelo">💃 Modelo</span>
              )}
              {user.viaje && user.viaje.planeado && (
                <span className="tag tag-viaje">
                  ✈️ {user.viaje.destino || 'Viajando'}
                </span>
              )}
            </div>

            {/* Links Section */}
            {user.links && (Object.values(user.links).some(v => v)) && (
              <div className="links-section">
                {user.links.onlyfans && <span className="link-badge">🔗 OnlyFans</span>}
                {user.links.justforfans && <span className="link-badge">🔗 JustForFans</span>}
                {user.links.telegram && <span className="link-badge">✈️ Telegram</span>}
              </div>
            )}

            {/* Tweet Images Gallery */}
            {user.topImages && user.topImages.length > 0 && (
              <div className="images-gallery">
                <p className="gallery-title">📸 Tweets Destacados</p>
                <div className="images-container">
                  {user.topImages.slice(0, 3).map((img, idx) => (
                    <div key={idx} className="image-thumbnail">
                      <img 
                        src={img} 
                        alt={`Tweet ${idx + 1}`}
                        onError={(e) => {
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                      <div className="image-error" style={{ display: 'none' }}>
                        <span>Error</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top Tweets Text Section */}
            {user.topTweets && user.topTweets.length > 0 && (
              <div className="top-tweets-section">
                <p className="gallery-title">🔥 Top Tweets</p>
                {user.topTweets.slice(0, 3).map((tweet, idx) => (
                  <div key={idx} className="top-tweet-item">
                    <p className="top-tweet-text">{tweet.text}</p>
                    <div className="top-tweet-stats">
                      <span>❤️ {tweet.likes}</span>
                      <span>🔁 {tweet.retweets}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Stats Section */}
            <div className="stats-section">
              <div className="stat-item">
                <span className="stat-label">Tweets</span>
                <span className="stat-value">{user.tweetCount || 0}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Avg Likes</span>
                <span className="stat-value">{typeof user.avgLikes === 'string' ? user.avgLikes : (user.avgLikes || 0).toFixed(1)}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Avg RTs</span>
                <span className="stat-value">{typeof user.avgRetweets === 'string' ? user.avgRetweets : (user.avgRetweets || 0).toFixed(1)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredUsers.length === 0 && !loading && (
        <p className="no-results">No hay usuarios para mostrar. Ejecuta el scraping primero desde el Dashboard.</p>
      )}

      {selectedUser && (
        <div className="user-detail-modal" onClick={() => setSelectedUser(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="close-button" onClick={() => setSelectedUser(null)}>✕</button>
            <h2>@{selectedUser.username}</h2>
            <div className="modal-grid">
              <div className="modal-section">
                <h3>Información</h3>
                <p><strong>Nombre:</strong> {selectedUser.displayName}</p>
                <p><strong>Followers:</strong> {(selectedUser.followers || 0).toLocaleString()}</p>
                <p><strong>Bio:</strong> {selectedUser.bio || 'N/A'}</p>
              </div>
              <div className="modal-section">
                <h3>Análisis</h3>
                <p><strong>Estado:</strong> {selectedUser.estado || 'N/A'}</p>
                <p><strong>Tipo:</strong> {selectedUser.tipo || 'N/A'}</p>
                <p><strong>Modelo:</strong> {selectedUser.modelo ? 'Sí' : 'No'}</p>
                {selectedUser.viaje && <p><strong>Viaje:</strong> {selectedUser.viaje.destino || 'Sí'}</p>}
              </div>
              <div className="modal-section">
                <h3>Estadísticas</h3>
                <p><strong>Tweets:</strong> {selectedUser.tweetCount || 0}</p>
                <p><strong>Prom Likes:</strong> {typeof selectedUser.avgLikes === 'string' ? selectedUser.avgLikes : (selectedUser.avgLikes || 0).toFixed(1)}</p>
                <p><strong>Prom RTs:</strong> {typeof selectedUser.avgRetweets === 'string' ? selectedUser.avgRetweets : (selectedUser.avgRetweets || 0).toFixed(1)}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Users;
