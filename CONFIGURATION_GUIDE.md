# 🐦 Twitter Network Manager - Guía de Configuración

## ✅ **Estado Actual**

- ✅ **Backend**: Corriendo en `http://localhost:3001`
- ✅ **Frontend**: Corriendo en `http://localhost:3001`
- ✅ **Playwright**: Instalado con Chromium
- ⚠️ **Cuentas de Twitter**: Pendiente de configuración

---

## 🔧 **PASOS PARA COMENZAR**

### **1. Configurar Cuentas de Twitter**

Edita el archivo: `backend/config/twitter_accounts.json`

```json
{
  "accounts": {
    "account_1": {
      "twitter_username": "TU_USUARIO_1",
      "api_key": "TU_API_KEY_1",
      "api_secret": "TU_API_SECRET_1",
      "bearer_token": "TU_BEARER_TOKEN_1"
    },
    "account_2": {
      "twitter_username": "TU_USUARIO_2",
      "api_key": "TU_API_KEY_2",
      "api_secret": "TU_API_SECRET_2",
      "bearer_token": "TU_BEARER_TOKEN_2"
    }
  }
}
```

**Para obtener las credenciales:**

1. Ve a [Twitter Developer Portal](https://developer.twitter.com/)
2. Crea una aplicación
3. Obtén las credenciales:
   - **API Key**
   - **API Key Secret**
   - **Bearer Token** (para lectura pública)

### **2. Inicializar el Proyecto**

```bash
# Desde la raíz
cd /twitter-network-manager

# Instalar dependencias raíz
npm run install:all
```

### **3. Iniciar Servicios**

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
# O directamente: node src/server.js
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

### **4. Acceder a la Aplicación**

- **Frontend**: http://localhost:3001
- **Backend API**: http://localhost:3001/api

---

## 📊 **CARACTERÍSTICAS DEL SISTEMA**

### **Scraping Local Gratuito**
- ✅ Chrome headless con Playwright
- ✅ User-Agents rotativos (5 UA distintos)
- ✅ Delay de 15 segundos entre peticiones
- ✅ Anti-detección activa

### **Análisis de Datos**
- ✅ Extraer perfil (followers, bio, estado)
- ✅ Detectar palabras clave: activo, pasivo, inter
- ✅ Identificar modelos de negocio
- ✅ Buscar viajes planificados
- ✅ Exportar CSV completo

### **Dashboard**
- ✅ Estado del sistema en tiempo real
- ✅ Filtros por estado de México
- ✅ Gráficos de distribución
- ✅ Análisis de lenguaje
- ✅ Cadencia de publicación

---

## 🚀 **PRÓXIMOS PASOS**

### **Fase 1: Configuración de Cuentas**
1. Obtener credenciales de Twitter Developer
2. Editar `backend/config/twitter_accounts.json`
3. Iniciar scraping con las cuentas

### **Fase 2: Descarga de Tweets**
- Scraping de los seguidos de las 2 cuentas
- ~3000 usuarios a analizar
- Tiempo estimado: 2-4 horas

### **Fase 3: Análisis y Exportación**
- Procesar datos extraídos
- Generar CSV con todos los usuarios
- Entrenar modelo de lenguaje

---

## 📝 **COMANDOS ÚTILES**

### **Ver estado del scraper**
```bash
curl http://localhost:3001/api/status
```

### **Descargar tweets de un usuario**
```bash
curl -X POST http://localhost:3001/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"username": "tu_usuario", "limit": 100}'
```

### **Analizar usuarios**
```bash
curl -X POST http://localhost:3001/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"usernames": ["usuario1", "usuario2"]}'
```

### **Exportar CSV**
```bash
curl -X POST http://localhost:3001/api/csv \
  -H "Content-Type: application/json" \
  -d '{"outputFileName": "todos_los_usuarios.csv"}'
```

---

## 🐛 **PROBLEMAS COMÚNES**

### **Playwright no se inicia**
```bash
cd backend
npx playwright install chromium
```

### **Error de credenciales**
- Verificar que las cuentas existen
- Comprobar API Key y Bearer Token

### **Bloqueo por Twitter**
- El sistema tiene delay de 15 segundos
- User-Agents rotativos activos
- Máximo 100 tweets por cuenta por sesión

---

## 📞 **SUPPORTO**

Si encuentras problemas, revisa:
1. Los logs en `backend/src/server.js`
2. Los logs del scraper en `backend/data/`
3. El frontend console (F12)
