# Extraer cookies de X.com desde Edge

## Pasos:

1. Abre Edge y ve a https://x.com (asegúrate de estar logueado)
2. Presiona F12 para abrir DevTools
3. Ve a la pestaña **Console**
4. Pega este código y presiona Enter:

```javascript
(function() {
  const cookies = document.cookie.split(';').map(c => {
    const [name, ...rest] = c.trim().split('=');
    return {
      name: name,
      value: rest.join('='),
      domain: '.x.com',
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'None'
    };
  });
  const json = JSON.stringify(cookies, null, 2);
  copy(json);
  console.log(`✅ ${cookies.length} cookies copiadas al portapapeles. Pégalas en backend/config/cookies.json`);
})();
```

5. Las cookies se copian al portapapeles
6. Crea/pega en: `backend/config/cookies.json`
