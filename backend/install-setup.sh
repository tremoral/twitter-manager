#!/bin/bash

echo "🚀 Instalando Playwright..."

# Intentar instalar Playwright
echo "Instalando Chromium..."
npx playwright install chromium

# Si falla, intentar con sudo
if [ $? -ne 0 ]; then
    echo "Intentando con sudo..."
    sudo npx playwright install chromium
fi

echo "✅ Playwright instalado"

# Configurar variables de entorno
echo ""
echo "📝 Configurando credenciales..."
cat > twitter_accounts.json << 'EOF'
{
  "accounts": {
    "account_1": {
      "twitter_username": "TU_USUARIO_TWITTER_1",
      "api_key": "TU_API_KEY_1",
      "api_secret": "TU_API_SECRET_1",
      "bearer_token": "TU_BEARER_TOKEN_1"
    },
    "account_2": {
      "twitter_username": "TU_USUARIO_TWITTER_2",
      "api_key": "TU_API_KEY_2",
      "api_secret": "TU_API_SECRET_2",
      "bearer_token": "TU_BEARER_TOKEN_2"
    }
  }
}
EOF

echo ""
echo "📋 Credenciales configuradas en: twitter_accounts.json"
echo "Edita este archivo con tus credenciales reales"

echo ""
echo "✅ Instalación completada"
