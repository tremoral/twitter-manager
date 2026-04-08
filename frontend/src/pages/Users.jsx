import { useState, useEffect } from 'react';
import axios from 'axios';
import '../Users.css';

// Intentar múltiples URLs de API
const API_URLS = [
  'http://localhost:3003/api',
  'http://127.0.0.1:3003/api',
  'http://10.255.255.254:3003/api',
  '/api' // Fallback al proxy
];

const LOCATION_OPTIONS = [
  'desconocido',
  'CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro', 'Cancún',
  'Mérida', 'Tijuana', 'León', 'Toluca', 'Estado de México',
  'Veracruz', 'Oaxaca', 'Chiapas', 'Aguascalientes', 'San Luis Potosí',
  'Morelia', 'Hermosillo', 'Culiacán', 'Tampico', 'Chihuahua', 'Durango',
  'Acapulco', 'Villahermosa', 'Saltillo', 'Zacatecas', 'Colima',
  'Pachuca', 'Tlaxcala', 'Tepic',
  'Bogotá', 'Lima', 'Buenos Aires', 'Santiago', 'São Paulo',
  'Madrid', 'Barcelona', 'Los Angeles', 'New York', 'Miami', 'Houston',
];

const TIPO_OPTIONS = ['desconocido', 'modelo', 'activo', 'pasivo'];
const LANGUAGE_OPTIONS = ['desconocido', 'español', 'english', 'português'];

function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterLocation, setFilterLocation] = useState('Todos');
  const [filterTipo, setFilterTipo] = useState('Todos');
  const [filterLang, setFilterLang] = useState('Todos');
  const [showExport, setShowExport] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [apiBaseUrl, setApiBaseUrl] = useState(() => localStorage.getItem('apiBaseUrl') || null);
  const [editingField, setEditingField] = useState(null); // { username, field }
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    loadUsers();
  }, [apiBaseUrl]);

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

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const url = await getApiUrl();
      const response = await axios.get(`${url}/users`, { timeout: 10000 });
      setUsers(response.data.users || []);
    } catch (err) {
      console.error('Error:', err);
      setError(err.message);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  const updateUserField = async (username, field, value) => {
    try {
      setSaving(username + field);
      const url = await getApiUrl();
      await axios.patch(`${url}/users/${username}`, { [field]: value });
      // Update local state — set confidence to high since user manually confirmed
      setUsers(prev => prev.map(u =>
        u.username === username ? { ...u, [field]: value, confidence: { ...u.confidence, [field]: 'high' } } : u
      ));
      setEditingField(null);
    } catch (err) {
      console.error('Error updating:', err);
      alert('Error al guardar');
    } finally {
      setSaving(null);
    }
  };

  const exportToCSV = async () => {
    try {
      setShowExport(true);
      const url = await getApiUrl();
      const response = await axios.post(`${url}/csv`, { outputFileName: 'all_users.csv' }, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', 'all_users.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Error al exportar CSV');
    } finally {
      setShowExport(false);
    }
  };

  // Get unique locations and languages from data for filters
  const uniqueLocations = [...new Set(users.map(u => u.location).filter(Boolean))].sort();
  const uniqueLanguages = [...new Set(users.map(u => u.language).filter(Boolean))].sort();

  const filteredUsers = users.filter(user => {
    const locMatch = filterLocation === 'Todos' || user.location === filterLocation;
    const tipoMatch = filterTipo === 'Todos' || user.tipo === filterTipo;
    const langMatch = filterLang === 'Todos' || user.language === filterLang;
    return locMatch && tipoMatch && langMatch;
  });

  const isEditing = (username, field) =>
    editingField?.username === username && editingField?.field === field;

  const EditableDropdown = ({ username, field, value, options, color, confidence }) => {
    if (isEditing(username, field)) {
      return (
        <select
          className="inline-edit-select"
          value={value}
          autoFocus
          onChange={(e) => updateUserField(username, field, e.target.value)}
          onBlur={() => setEditingField(null)}
        >
          {options.map(opt => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      );
    }
    const isSaving = saving === username + field;
    const uncertainClass = confidence !== 'high' ? `uncertain uncertain-${confidence}` : '';
    return (
      <span
        className={`editable-tag ${color || ''} ${uncertainClass}`}
        onClick={(e) => { e.stopPropagation(); setEditingField({ username, field }); }}
        title={confidence !== 'high' ? `Confianza: ${confidence} — clic para corregir` : 'Clic para editar'}
      >
        {isSaving ? '⏳' : value || 'desconocido'}
        <span className="edit-icon">✏️</span>
      </span>
    );
  };

  return (
    <div className="users-page">
      <h1>👥 Usuarios Analizados</h1>
      
      <div className="filter-bar">
        <div className="filter-group">
          <label>📍 Ubicación:</label>
          <select value={filterLocation} onChange={(e) => setFilterLocation(e.target.value)} className="select">
            <option value="Todos">Todos</option>
            {uniqueLocations.map(loc => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>🏷️ Tipo:</label>
          <select value={filterTipo} onChange={(e) => setFilterTipo(e.target.value)} className="select">
            <option value="Todos">Todos</option>
            {TIPO_OPTIONS.map(tipo => (
              <option key={tipo} value={tipo}>{tipo}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>🌐 Idioma:</label>
          <select value={filterLang} onChange={(e) => setFilterLang(e.target.value)} className="select">
            <option value="Todos">Todos</option>
            {uniqueLanguages.map(lang => (
              <option key={lang} value={lang}>{lang}</option>
            ))}
          </select>
        </div>
        
        <button className="btn btn-primary" onClick={exportToCSV} disabled={showExport}>
          {showExport ? '⏳ Exportando...' : '📥 Exportar CSV'}
        </button>

        <span className="user-count">{filteredUsers.length} / {users.length} usuarios</span>
      </div>

      {error && (
        <div className="error-message">
          <p>❌ {error}</p>
          <button className="btn" onClick={loadUsers}>Reintentar</button>
        </div>
      )}

      {loading && <p className="loading-text">Cargando usuarios...</p>}

      <div className="users-grid">
        {filteredUsers.map((user, index) => (
          <div key={index} className="user-card">
            {/* Profile Section — click here opens detail popup */}
            <div className="card-profile-section" onClick={() => setSelectedUser(user)} style={{ cursor: 'pointer' }}>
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

            {/* Location info from X profile / detection */}
            {(user.userLocation || (user.location && user.location !== 'desconocido')) && (
              <div className="profile-location" onClick={() => setSelectedUser(user)} style={{ cursor: 'pointer' }}>
                <span className="profile-location-icon">📌</span>
                {user.userLocation ? (
                  <span className="profile-location-text">{user.userLocation}</span>
                ) : (
                  <span className="profile-location-text profile-location-detected">
                    {user.location}
                    {user.locationSources && user.locationSources.length > 0 && (
                      <span className="profile-location-source">
                        {' '}(vía {user.locationSources.map(s => s === 'bio' ? 'bio' : s === 'username' ? 'usuario' : 'perfil').join(' + ')})
                      </span>
                    )}
                  </span>
                )}
              </div>
            )}

            {/* Bio Section */}
            {user.bio && (
              <div className="bio-section" onClick={() => setSelectedUser(user)} style={{ cursor: 'pointer' }}>
                <p className="bio-text">{user.bio.substring(0, 150)}{user.bio.length > 150 ? '...' : ''}</p>
              </div>
            )}

            {/* Editable Tags Section */}
            <div className="analysis-tags">
              <div className="tag-row" title={user.userLocation ? `Perfil: ${user.userLocation}` : 'Sin ubicación en perfil'}>
                <span className="tag-label">📍</span>
                <EditableDropdown
                  username={user.username}
                  field="location"
                  value={user.location}
                  options={LOCATION_OPTIONS}
                  color="tag-location"
                  confidence={user.confidence?.location}
                />
              </div>
              <div className="tag-row">
                <span className="tag-label">🏷️</span>
                <EditableDropdown
                  username={user.username}
                  field="tipo"
                  value={user.tipo}
                  options={TIPO_OPTIONS}
                  color={`tag-tipo-${user.tipo}`}
                  confidence={user.confidence?.tipo}
                />
              </div>
              <div className="tag-row">
                <span className="tag-label">🌐</span>
                <span className={`tag tag-lang tag-lang-${user.language === 'español' ? 'es' : user.language === 'english' ? 'en' : 'other'}${user.confidence?.language !== 'high' ? ` uncertain uncertain-${user.confidence?.language}` : ''}`}
                  title={user.confidence?.language !== 'high' ? `Confianza: ${user.confidence?.language}` : ''}
                >
                  {user.language || 'desconocido'}
                </span>
              </div>
              {user.estado && user.estado !== 'desconocido' && (
                <span className={`tag tag-estado tag-${user.estado.toLowerCase()}`}>
                  {user.estado}
                </span>
              )}
              {user.modelo && (
                <span className="tag tag-modelo">💃 Modelo</span>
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
                <span className="stat-label">Avg ❤️</span>
                <span className="stat-value">{typeof user.avgLikes === 'string' ? user.avgLikes : (user.avgLikes || 0).toFixed(1)}</span>
              </div>
              <div className="stat-item">
                <span className="stat-label">Avg 🔁</span>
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
                <p><strong>Ubicación perfil:</strong> {selectedUser.userLocation || 'N/A'}</p>
              </div>
              <div className="modal-section">
                <h3>Clasificación</h3>
                <p><strong>📍 Ubicación:</strong> {selectedUser.location}</p>
                <p><strong>🏷️ Tipo:</strong> {selectedUser.tipo}</p>
                <p><strong>🌐 Idioma:</strong> {selectedUser.language}</p>
                <p><strong>Estado:</strong> {selectedUser.estado || 'N/A'}</p>
                <p><strong>Modelo:</strong> {selectedUser.modelo ? 'Sí' : 'No'}</p>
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
