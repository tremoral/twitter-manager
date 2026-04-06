#!/bin/bash

echo "🚀 Configurando Frontend..."

# Verificar si npm está instalado
if ! command -v npm &> /dev/null; then
    echo "❌ npm no está instalado"
    echo "Instálalo con: curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E apt-get install -y && sudo apt-get install -y nodejs"
    exit 1
fi

# Instalar dependencias
echo "Instalando dependencias del frontend..."
npm install

echo ""
echo "✅ Frontend configurado"
echo ""
echo "Para iniciar el frontend:"
echo "  cd /home/tremoral/twitter-network-manager/frontend"
echo "  npm run dev"
echo ""
echo "Accederá en: http://localhost:3001"
