# 🚀 Scraper Automático - Sin API Keys

Este script realiza scraping local 100% gratuito usando Playwright con Chromium.

## 📝 **Cómo Funciona**

1. **Carga cuentas** desde `accounts_to_scrape.json`
2. **Extrae seguidores** de cada cuenta principal
3. **Descarga tweets** (hasta 100 por seguidor)
4. **Guarda datos** en `/data/tweets_*.json`

## 🎯 **Ventajas sobre API Keys**

- ✅ **100% GRATIS** - No necesitas pagar Twitter Blue
- ✅ **Sin limitaciones** - Solo depende de tu paciencia
- ✅ **Más datos** - Puedes descargar tweets infinitos
- ✅ **Local** - Todo se procesa en tu máquina

## 📊 **Tiempos Estimados**

Para **fosho_nam** (aprox. 5000 seguidores):
- Extraer seguidores: **5-10 minutos**
- Descargar tweets de 50 seguidores: **2-4 horas** (con pausas de 5 min)

Para **cuevadeloso_** (aprox. 3000 seguidores):
- Extraer seguidores: **3-7 minutos**
- Descargar tweets de 50 seguidores: **1.5-3 horas** (con pausas de 5 min)

**Total:** 3-6 horas para ambos

## 🚀 **Usos**

### **Opción 1: Scraping Manual (Recomendado)**

Usa la API del backend para probar primero:

```bash
# Descargar tweets de fosho_nam
curl -X POST http://localhost:3001/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"username": "fosho_nam", "limit": 100}'

# Descargar tweets de cuevadeloso_
curl -X POST http://localhost:3001/api/scrape \
  -H "Content-Type: application/json" \
  -d '{"username": "cuevadeloso_", "limit": 100}'
```

### **Opción 2: Scraping Automático Completo**

Ejecuta el script completo:

```bash
cd /home/tremoral/twitter-network-manager/backend/scripts
node automated_scrape.js
```

El script:
- Descarga seguidores de ambas cuentas
- Procesa hasta 50 seguidores por cuenta
- Descarga 100 tweets por cada seguidor
- Guarda todo en formato JSON

## 📂 **Archivos Necesarios**

```
backend/
├── src/
│   ├── services/twitterScraper.js    # Funciones de scraping
│   └── routes/twitter.js              # API endpoints
├── scripts/
│   └── automated_scrape.js           # Script automático
├── config/
│   ├── twitter_accounts.json         # Cuentas configuradas
│   └── accounts_to_scrape.json       # Cuentas para scrapear
└── data/                             # Tweets descargados
    └── tweets_*.json                 # Datos guardados
```

## 🐛 **Problemas Comunes**

### **Twitter bloquea**
- **Solución:** El script tiene User-Agents rotativos y delay de 5 segundos

### **Carga muy lenta**
- **Solución:** Reduce el número de seguidores a procesar
- Ejemplo: Cambiar `50` por `10` en `automated_scrape.js`

### **Playwright no inicia**
```bash
cd /home/tremoral/twitter-network-manager/backend
npx playwright install chromium
```

## 📊 **Formato de Datos Guardados**

```json
{
  "username": "usuario_ejemplo",
  "fetchedAt": "2026-04-01T12:00:00.000Z",
  "tweets": [
    {
      "id": "0",
      "author": "autor",
      "text": "Texto del tweet...",
      "timestamp": "2026-03-30T10:00:00.000Z",
      "likes": 123,
      "retweets": 45,
      "views": 5000
    }
  ]
}
```

## 🎯 **Próximos Pasos**

1. Ejecutar scraping automático
2. Analizar tweets por estado de México
3. Extraer información de modelos
4. Exportar a CSV
5. Entrenar modelo de lenguaje

---

**Listo para comenzar scraping local 100% gratuito!** 🚀
