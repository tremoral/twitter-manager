import { Routes, Route, Link } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import Users from './pages/Users.jsx';
import Analytics from './pages/Analytics.jsx';
import Settings from './pages/Settings.jsx';
import ScrapeStatus from './components/ScrapeStatus.jsx';
import './App.css';

function App() {
  return (
    <div className="App">
      <header className="header">
        <nav className="navbar">
          <ul className="nav-links">
            <li className="nav-item">
              <Link to="/dashboard" className="nav-link active">
                <span className="icon">📊</span> Dashboard
              </Link>
            </li>
            <li className="nav-item">
              <Link to="/users" className="nav-link">
                <span className="icon">👥</span> Usuarios
              </Link>
            </li>
            <li className="nav-item">
              <Link to="/analytics" className="nav-link">
                <span className="icon">📈</span> Análisis
              </Link>
            </li>
            <li className="nav-item">
              <Link to="/settings" className="nav-link">
                <span className="icon">⚙️</span> Configuración
              </Link>
            </li>
          </ul>
        </nav>
      </header>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/users" element={<Users />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>

      {/* Scrape Status Notification */}
      <ScrapeStatus />
    </div>
  );
}

export default App;
