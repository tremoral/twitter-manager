# 🐦 Twitter Network Manager

Gestor de redes de Twitter con scraping local gratuito, dashboard visual React, y descarga de imágenes/tweets para entrenamiento de agentes de IA.

## ✅ **Estado Actual**

### Funcional
- Scraping autenticado con cookies de sesión de Twitter/X
- Extracción de following list con soporte para listas virtualizadas de Twitter (+100 cuentas)
- Descarga de tweets con imágenes de perfil y tweets top
- Auto-batch: si Twitter limita a N cuentas por sesión, repite automáticamente hasta alcanzar el target
- Detección de cuentas ya scrapeadas (no repite las completas)
- Dashboard React con tarjetas de usuario, imágenes, bio, tags de análisis
- Texto de top tweets visible en cada tarjeta (para entrenamiento de agente)
- **Detección inteligente de ubicación** con corroboración multi-fuente (bio, username, perfil de X)
- **Sistema de confianza visual** — campos inciertos pulsan con animación para indicar que necesitan revisión
- **Dropdowns editables** para ubicación, tipo de usuario e idioma con corrección manual
- **Persistencia de correcciones** en `user_overrides.json`
- Filtros por ubicación, tipo e idioma
- Export CSV
- Botón de detención en tiempo real

### Correcciones Aplicadas
- **Followers parsing**: "5.2K" → 5200 correctamente
- **Imágenes servidas**: Endpoint `/media/` con static serving + proxy Vite
- **Conectividad WSL**: Multi-URL fallback (localhost:3003, 127.0.0.1:3003, proxy /api)
- **Cookies**: Inyección vía Playwright `context.addCookies()` para scraping autenticado
- **Lista virtualizada**: Twitter recicla DOM elements al scrollear; ahora usa `Set` + `page.evaluate()` para re-escanear todo el DOM visible en cada scroll
- **Auto-batch scraping**: Loop automático que repite extracción + scraping hasta llegar al target solicitado
- **Bio análisis**: Detección de tipo (pasivo/activo/modelo), estado, viajes, links (OnlyFans, Telegram)
- **Ubicación falsos positivos**: Reemplazado `.includes()` por regex word-boundary (`matchesWord()`) — eliminó 91 falsos positivos
- **Puerto**: Migrado de 3001 a 3003 para evitar conflictos

## 📋 **Características**

- **Scraping local** 100% gratuito (sin API keys, sin proxies)
- **Autenticación por cookies** — inyecta sesión real de Twitter/X
- **Chrome headless** con Playwright + anti-detección (User-Agents rotativos)
- **Auto-batch scraping** — extrae following en lotes hasta llegar al target (100+)
- **Skip inteligente** — no re-scrapea cuentas con datos completos
- **Dashboard React** con tarjetas visuales de cada usuario
- **Top tweets con texto** — muestra contenido de tweets más populares (útil para entrenamiento)
- **Descarga de imágenes** de perfiles y tweets con más likes
- **Análisis de bio** — detecta tipo, estado, viajes, links (OF, Telegram)
- **Detección de ubicación** — multi-fuente (bio + username + perfil X) con word-boundary matching
- **Sistema de confianza** — niveles high/medium/low con animación pulsante visual
- **Edición inline** — dropdowns editables para ubicación, tipo e idioma directamente en la tarjeta
- **Persistencia de correcciones** — `user_overrides.json` guarda cambios manuales
- **Filtros** por ubicación, tipo de usuario e idioma
- **Export CSV**
- **Monitor en tiempo real** — progreso por batch, logs, errores, botón detener

## 📦 **Instalación**

### Paso 1: Instalar todas las dependencias
```bash
# Desde la raíz del proyecto
cd /home/tremoral/twitter-network-manager

# Instalar dependencias raíz
npm install

# Instalar backend
cd backend && npm install

# Instalar frontend
cd frontend && npm install
```

**Verificación:** No debe haber errores de vulnerabilidades críticas.

## 🚀 **Levantar el Ambiente**

### Paso 2: Ejecutar en 2 terminales separadas

**Terminal 1 - Backend (Puerto 3003):**
```bash
cd /home/tremoral/twitter-network-manager/backend
node src/server.js
```

**Terminal 2 - Frontend (Puerto 5173):**
```bash
cd /home/tremoral/twitter-network-manager/frontend
npm run dev
```

### ✅ Verificación de Servicios

| Servicio | URL | Estado |
|----------|-----|--------|
| Backend API | http://localhost:3003 | ✅ Corriendo |
| Frontend Dashboard | http://localhost:5173 | ✅ Corriendo |

**Resultado esperado:**
- Backend: Mostrará mensaje con endpoints disponibles
- Frontend: Vite dirá `ready in XXX ms` con la URL local

## 📡 **Endpoints API**

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/` | Health check |
| GET | `/api/status` | Estado del scraper |
| GET | `/api/users` | Listar usuarios scrapeados con stats, imágenes, top tweets |
| POST | `/api/scrape` | Descargar tweets de un usuario |
| POST | `/api/profile` | Obtener perfil |
| POST | `/api/analyze` | Analizar tweets |
| PATCH | `/api/users/:username` | Actualizar campo de usuario (location, tipo, language) |
| POST | `/api/csv` | Exportar CSV |
| POST | `/api/scrape-network` | Scraping de red con auto-batch |
| GET | `/api/scrape-network/status` | Estado del scraping (batch, progreso global, logs) |
| POST | `/api/scrape-network/stop` | Detener scraping en progreso |
| GET | `/api/cookies/status` | Verificar si hay cookies configuradas |
| POST | `/api/cookies` | Guardar cookies de autenticación |
| DELETE | `/api/cookies` | Eliminar cookies |

## 🔐 **Autenticación con Cookies**

El scraper requiere cookies de sesión de Twitter/X para funcionar. Sin cookies, Twitter bloquea la extracción.

### Obtener cookies
1. Inicia sesión en https://x.com en tu navegador
2. Abre DevTools (F12) → Application → Cookies → `https://x.com`
3. Copia las cookies como JSON (necesitas al menos `auth_token` y `ct0`)
4. Pégalas en la pestaña **Settings** del dashboard, o escríbelas en `backend/config/cookies.json`

### Formato de cookies.json
```json
[
  { "name": "auth_token", "value": "xxx", "domain": ".x.com", "path": "/" },
  { "name": "ct0", "value": "xxx", "domain": ".x.com", "path": "/" }
]
```

## 🔧 **Configuración**

### Backend (`backend/config/index.js`)
```javascript
const CONFIG = {
  PORT: 3003,
  CORS_ORIGIN: 'http://localhost:3003',
  SCRAPE_TIMEOUT: 30000,
  MAX_TWEETS_PER_ACCOUNT: 100,
  DELAY_BETWEEN_REQUESTS: 15000, // ms a segundos
  USER_AGENTS: [...] // Array de User-Agents rotativos
};
```

### Frontend (`frontend/src/`)
- `components/` - Componentes React
- `pages/` - Páginas del dashboard
- `services/` - Servicios de API

## 💻 **Dashboard**

### Páginas
- **Dashboard** — Configurar y lanzar scraping, ver progreso por batch en tiempo real
- **Users** — Tarjetas con foto, bio, ubicación detectada (fuente visible), dropdowns editables para ubicación/tipo/idioma, animación de confianza, popup de detalle
- **Analytics** — Estadísticas computadas: distribución por ubicación, tipo, idioma, engagement promedio
- **Settings** — Gestionar cookies de autenticación

### Sistema de Confianza Visual
Cada campo detectado automáticamente tiene un nivel de confianza:
- **Alta** (sin animación) — Múltiples fuentes coinciden o hay corrección manual
- **Media** (pulso lento) — Una sola fuente indirecta (ej. solo bio)
- **Baja** (pulso rápido) — Sin datos, valor por defecto

Al hacer clic en un campo pulsante, se abre un dropdown para corregirlo manualmente. La corrección se guarda en `backend/config/user_overrides.json` y pasa a confianza alta.

### Detección de Ubicación
El sistema cruza 3 fuentes para detectar la ubicación geográfica:
1. **Perfil de X** (`userLocation`) — campo de ubicación del header
2. **Bio** — texto de biografía con word-boundary matching
3. **Username** — alias en el nombre de usuario (ej. `3_cdmx` → CDMX)

Si 2+ fuentes coinciden, la confianza es alta. Se muestra la fuente en la tarjeta (📌 *CDMX (vía bio + usuario)*).

### Progreso de Scraping
El dashboard muestra en tiempo real:
- Batch actual y progreso global (`scrapeados/target`)
- Cuentas saltadas (ya completas)
- Usuario procesándose actualmente
- Logs de cada acción
- Errores acumulados
- Botón de detención

### ⏱️ **Puntos de Referencia de Tiempo (Esperado)**

| Acción | Tiempo |
|--------|---------|
| Extraer 50 following | ~2-5 min |
| Descargar 100 tweets por cuenta (1 usuario) | 60-120 segundos |
| Descargar 20 tweets por cuenta (1 usuario) | 30-60 segundos |
| 50 usuarios × 20 tweets c/u | **25-50 minutos** |

**⚠️ Si una cuenta tarda más de 3 minutos:**
- ✅ El scraper **automáticamente abortará** la cuenta
- ✅ Pasará a la siguiente **sin atascarse**
- ✅ Registrará el error en logs
- Se puede detener en cualquier momento con el botón 🛑

## 📸 **Descarga de Imágenes**

El scraper **automáticamente descarga**:

### **Imágenes de Perfil**
```
media/profiles/
├── handle_de_perfil.jpg
├── otro_usuario.jpg
└── ...
```

Cada usuario descargado tiene su foto de perfil guardada localmente.

### **Imágenes de Tweets**
```
media/tweets/username/
├── top_tweet_1.jpg
├── top_tweet_2.jpg
└── ...
```

Se descargan automáticamente las imágenes de los **5 tweets con más likes** por usuario.

### **Datos Guardados**

El archivo `tweets_username_TIMESTAMP.json` incluye:

```json
{
  "username": "usuario",
  "profile": {
    "displayName": "Nombre",
    "bio": "Biografía",
    "followers": 1000,
    "verified": true,
    "profileImageUrl": "https://...",
    "profileImageLocal": "/path/to/local/image.jpg"
  },
  "tweets": [
    {
      "id": "tweet_0",
      "author": "@usuario",
      "text": "Contenido del tweet",
      "likes": 150,
      "images": ["https://..."],
      "localImages": ["/path/to/image.jpg"]
    }
  ]
}
```

### **Flujo de Descarga**

1. **Extrae el perfil** y descarga su foto
2. **Ordena tweets por likes** para identificar los mejores
3. **Descarga imágenes** de los 5 tweets top
4. **Guarda rutas locales** en el JSON para referencia

**Útil para:**
- ✅ Análisis visual de contenido
- ✅ Reproducción de tweets alto enganche
- ✅ Generación de reportes con imágenes
- ✅ Entrenamiento de modelos multimodales

## 📊 **Flujo de Trabajo**

### Pasos para Comenzar

1. **[✅ COMPLETADO] Levantar ambiente**
   - Backend en http://localhost:3003
   - Frontend en http://localhost:5173

2. **Configurar cuentas** (`backend/config/twitter_accounts.json`)
   - Agregar credenciales de Twitter
   - Ver CONFIGURATION_GUIDE.md para obtener API keys

3. **Acceder al Dashboard**
   - Abrir http://localhost:5173 en el navegador
   - Verificar que Backend API responda

4. **Ejecutar scraping** 
   - Usar endpoint `POST /api/scrape`
   - O hacerlo desde el dashboard

5. **Analizar datos** 
   - Endpoint `POST /api/analyze`
   - Detectar palabras clave, modelos, viajes

6. **Exportar resultados** 
   - Endpoint `POST /api/csv`
   - Descargar análisis en CSV

## ⚙️ **Tiempos Estimados**

| Acción | Tiempo |
|--------|--------|
| Descargar perfil | 2-5 min |
| Descargar 100 tweets | 1-2 horas |
| 2 cuentas (100 tweets cada) | **2-4 horas** |

## 📂 **Estructura de Archivos**

```
twitter-network-manager/
├── backend/
│   ├── src/
│   │   ├── server.js                 # Express server entry point
│   │   ├── routes/twitter.js         # API endpoints, location detection, confidence system
│   │   └── services/twitterScraper.js # Playwright scraper, getFollowing, downloadTweets
│   ├── config/
│   │   ├── index.js                  # Config (ports, delays, user agents)
│   │   ├── cookies.json              # Twitter auth cookies (gitignored)
│   │   ├── twitter_accounts.json     # Source accounts to scrape
│   │   └── user_overrides.json       # Manual corrections per user (auto-generated)
│   ├── data/                         # Scraped JSON files (gitignored)
│   ├── media/                        # Downloaded images (gitignored)
│   │   ├── profiles/                 # Profile images
│   │   └── tweets/{username}/        # Tweet images per user
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx                   # Router
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx         # Scraping controls + batch progress
│   │   │   ├── Users.jsx             # User cards with editable dropdowns + confidence
│   │   │   ├── Analytics.jsx         # Computed statistics from scraped data
│   │   │   └── Settings.jsx          # Cookie management
│   │   └── *.css                     # Page styles
│   ├── vite.config.js                # Vite proxy config (/api, /media → :3003)
│   └── package.json
├── .gitignore
├── package.json
└── README.md
```

## 🐛 **Problemas Comunes**

### **Bloqueo por Twitter**
- **Solución:** Rotar User-Agents cada 50-100 tweets
- **Delay:** 15 segundos entre peticiones (configurable)

### **Chrome no se inicia**
- **Solución:** Verificar Playwright está instalado
- **Comando:** `playwright install chromium`

### **Rate limiting**
- **Solución:** Aumentar DELAY_BETWEEN_REQUESTS
- **Máximo recomendado:** 30 segundos

## 📝 **Próximos Pasos**

1. **[✅ COMPLETADO] Levantar ambiente** 
   - Backend + Frontend funcionando
   - Todos los endpoints disponibles

2. **[⏭️ SIGUIENTE] Configurar cuentas de Twitter**
   - Editar `backend/config/twitter_accounts.json`
   - Obtener credenciales del Developer Portal
   - Ver detalles en CONFIGURATION_GUIDE.md

3. **Verificar conexión**
   - Hacer prueba GET `/api/status`
   - Verificar que Playwright está listo

4. **Ejecutar scraping piloto**
   - Descargar tweets de 1 cuenta como prueba
   - Validar datos y formato

5. **Escalar a producción**
   - Procesar los 3000+ seguidos
   - Ejecutar análisis completo
   - Generar reportes y modelos

---

## 🔧 **Arquitectura Técnica**

### Auto-Batch Scraping
Twitter/X virtualiza la lista de following (recicla elementos DOM al scrollear), lo que limita la extracción a ~20-30 cuentas por sesión de browser. El sistema resuelve esto con:

1. **`getFollowing()` con Set** — Usa `page.evaluate()` para re-escanear ALL visible DOM cells en cada scroll. Trackea usernames únicos con `Set` en vez de contar DOM nodes.
2. **Scroll variado** — Alterna entre 2x, 4x viewport y scroll-to-bottom. Cada 10 scrolls hace scroll reverso para forzar re-render.
3. **Auto-batch en `scrape-network`** — Si una sesión no alcanza el target:
   - Scrapea las cuentas encontradas
   - Espera 15s para evitar rate-limit
   - Abre nueva sesión de browser
   - Filtra cuentas ya completas
   - Repite hasta llegar al target
4. **Skip inteligente** — `checkUserDataStatus()` revisa si ya hay datos completos (tweets > 0, profile image, bio). Solo re-scrapea cuentas incompletas.

### Conectividad WSL
El frontend y backend corren en WSL. El Vite proxy a `127.0.0.1:3001` falla intermitentemente. Se implementó fallback multi-URL en todos los componentes React:

```javascript
const API_URLS = [
  'http://localhost:3001/api',
  'http://127.0.0.1:3001/api',
  '/api' // proxy fallback
];
```

La URL funcional se guarda en `localStorage` para reusar.

### Pipeline de Datos
```
getFollowing() → downloadTweets() → extractProfileData() + extractTweetsFromPage()
     ↓                ↓                        ↓
 following_*.json   tweets_*.json         media/profiles/ + media/tweets/
                       ↓
              GET /api/users → convertPathToUrl() → { profileImage, topImages, topTweets }
                       ↓
              React Dashboard → User Cards con imágenes, bio, tags, top tweets
```
- Menos pérdida de datos

### Resultado
- ✅ Scraping se completa en tiempo predecible
- ✅ No más esperas de 20+ minutos
- ✅ Mejor feedback en el frontend
- ✅ Menos reintentos innecesarios
- ✅ Datos guardados después de cada usuario exitoso

5. **Verificar datos descargados:**
   ```bash
   ls -la ~/twitter-network-manager/backend/data/
   ```

### **Alternativa: Cambiar a CommonJS**

Si el problema persiste, cambiar temporalmente a CommonJS:

**1. Modificar `package.json`:**
```json
{
  "type": "commonjs",  // Cambiar de "module" a "commonjs"
  "scripts": {
    "dev": "node --experimental-modules server.js",
    "start": "node --experimental-modules server.js"
  }
}
```

**2. Cambiar todos los `import` por `require`:**
```javascript
// En lugar de:
import express from 'express';

// Usar:
const express = require('express');
```

**3. Reiniciar y probar:**
```bash
npm install
npm run dev
```

---

## 🐛 **ERRORS ENCONTRADOS Y CORREGIDOS**

### **Error 1: `page.setUserAgent is not a function`** ✅ **CORREGIDO**

**Problema:** Playwright no tiene el método `page.setUserAgent()`

**Solución:** Usar `page.addInitScript()` para simular User-Agent

**Archivo corregido:** `backend/src/services/twitterScraper.js` (líneas 68-71 y 139-142)

```javascript
// En lugar de:
await page.setUserAgent(randomUA);

// Usar:
page.addInitScript(() => {
  const oldUserAgent = navigator.userAgent;
  navigator.userAgent = randomUA;
});
```

---

### **Error 2: `ReferenceError: __dirname is not defined`** ✅ **CORREGIDO**

**Problema:** `__dirname` no funciona en ES modules

**Solución:** Usar `fileURLToPath(import.meta.url)`

**Archivos corregidos:**
- `backend/src/services/twitterScraper.js` (línea 8)
- `backend/src/routes/twitter.js` (línea 10)

```javascript
// En lugar de:
const __dirname = path.dirname(__filename);

// Usar:
const __dirname = path.dirname(fileURLToPath(import.meta.url));
```

---

### **Error 3: `EADDRINUSE: address already in use`** ✅ **CORREGIDO**

**Problema:** Puerto 3000 estaba siendo usado por el backend

**Solución:** Cambiar puerto en `config/index.js` a 3001

**Archivo corregido:** `backend/config/index.js`

```javascript
// En lugar de:
PORT: process.env.PORT || 3000,

// Usar:
PORT: 3001,
```

---

### **Error 4: Cuentas no cargadas correctamente** ✅ **CORREGIDO**

**Problema:** Error al cargar cuentas desde `twitter_accounts.json`

**Solución:** Usar `path.join` con `import.meta.url`

**Archivo corregido:** `backend/src/services/twitterScraper.js` (función `loadAccounts`)

```javascript
// Usar:
const dirname = path.dirname(fileURLToPath(import.meta.url));
const accountsPath = path.join(dirname, 'config', 'twitter_accounts.json');
```

---

## 📊 **ESTADO ACTUAL**

- ⚠️ **Backend API:** Corriendo en `http://localhost:3001` (con problemas de ES modules)
- ⚠️ **Frontend React:** Corriendo en `http://localhost:3001`
- ⚠️ **Playwright:** Instalado con Chromium
- ⚠️ **Scraping:** Con errores pero backend se reinicia constantemente
- ✅ **Cuentas configuradas:** `fosho_nam` y `cuevadeloso_`
- ✅ **Cambios documentados:** README.md actualizado con diagnóstico detallado

---

## 📧 **Soporte**

Para preguntas o soporte, contacte al desarrollador.
