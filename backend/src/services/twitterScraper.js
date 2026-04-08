import { chromium } from 'playwright';
import { config } from '../../config/index.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import https from 'https';
import http from 'http';
import { URL } from 'url';

// Obtener path del archivo actual
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuración de scraping anti-block
const SCRAPE_CONFIG = {
  maxTweetsPerAccount: config.MAX_TWEETS_PER_ACCOUNT,
  delayBetweenRequests: config.DELAY_BETWEEN_REQUESTS / 1000,
  userAgentRotation: true,
  maxRetries: 3,
  backoffMultiplier: 2,
};

// User-Agents rotativos
const USER_AGENTS = config.USER_AGENTS;

// Path to cookies file
const COOKIES_PATH = path.resolve(__dirname, '..', '..', 'config', 'cookies.json');

/**
 * Load cookies from config file if available
 * @returns {Array|null} - Array of cookies or null
 */
function loadCookies() {
  try {
    if (fs.existsSync(COOKIES_PATH)) {
      const raw = fs.readFileSync(COOKIES_PATH, 'utf8');
      const cookies = JSON.parse(raw);
      if (Array.isArray(cookies) && cookies.length > 0) {
        console.log(`🍪 Loaded ${cookies.length} cookies from config`);
        return cookies;
      }
    }
  } catch (error) {
    console.warn('⚠️ Error loading cookies:', error.message);
  }
  return null;
}

/**
 * Create browser context with optional cookie injection
 * @param {Object} browser - Playwright browser instance
 * @param {string} userAgent - User agent string
 * @returns {Object} - Browser context
 */
async function createAuthContext(browser, userAgent) {
  const context = await browser.newContext({ userAgent });
  const cookies = loadCookies();
  if (cookies) {
    await context.addCookies(cookies);
    console.log('🍪 Cookies injected into browser context');
  }
  return context;
}

/**
 * Cargar cuentas de Twitter desde archivo JSON
 * @returns {Object} - Configuración de cuentas
 */
function loadAccounts() {
  try {
    const accountsPath = path.resolve(__dirname, '..', '..', 'config', 'twitter_accounts.json');
    const accountsData = fs.readFileSync(accountsPath, 'utf8');
    return JSON.parse(accountsData);
  } catch (error) {
    console.error('Error cargando cuentas:', error.message);
    return {
      my_accounts: {
        account_1: { username: 'fosho_nam', description: 'Cuenta principal' },
        account_2: { username: 'cuevadeloso_', description: 'Cuenta principal' }
      }
    };
  }
}

/**
 * Obtener datos de un perfil de Twitter
 * @param {string} twitterUsername - Nombre de usuario de Twitter
 * @returns {Object} - Datos del perfil
 */
async function getTwitterProfile(username) {
  let retries = 0;
  
  while (retries <= SCRAPE_CONFIG.maxRetries) {
    let browser = null;
    try {
      const randomUA = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

      browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
        ]
      });

      const context = await createAuthContext(browser, randomUA);
      const page = await context.newPage();

      console.log(`🔄 Navegando a https://x.com/${username} (intento ${retries + 1})...`);
      await page.goto(`https://x.com/${username}`, {
        waitUntil: 'domcontentloaded',
        timeout: 90000
      });
      // Wait for tweets to render
      await page.waitForSelector('article[data-testid="tweet"]', { timeout: 30000 }).catch(() => {
        console.log('⚠️ No se encontraron tweets, intentando extraer perfil de todas formas...');
      });

      const profileData = await extractProfileData(page);
      
      await browser.close();

      console.log(`✅ Perfil extraído: ${username}`);
      return profileData;

    } catch (error) {
      console.error(`❌ Error al extraer perfil ${username}:`, error.message);
      if (browser) await browser.close().catch(() => {});
      retries++;
      if (retries > SCRAPE_CONFIG.maxRetries) {
        throw new Error(`Max retries reached for ${username}`);
      }
      await new Promise(resolve => setTimeout(resolve, 5000 * SCRAPE_CONFIG.backoffMultiplier));
    }
  }
}

/**
 * Extraer datos del perfil de Twitter
 * @param {Object} page - Elemento Playwright
 * @returns {Object} - Datos del perfil
 */
async function extractProfileData(page) {
  const profile = {
    username: '',
    displayName: '',
    bio: '',
    followers: 0,
    following: 0,
    verified: false,
    profileImage: '',
    analysis: {
      tipo: 'desconocido', // 'pasivo', 'activo', 'modelo', 'hybrid'
      estado: '', // Estado/actividad del usuario
      viaje: null, // ¿Planeando un viaje?
      links: {
        onlyfans: false,
        justforfans: false,
        telegram: false
      }
    }
  };

  try {
    // Extract display name
    const nameEl = page.locator('[data-testid="UserName"]').first();
    if (await nameEl.count() > 0) {
      profile.displayName = await nameEl.innerText().catch(() => '');
    }

    // Extract bio
    const bioEl = page.locator('[data-testid="UserDescription"]').first();
    if (await bioEl.count() > 0) {
      profile.bio = await bioEl.innerText().catch(() => '');
    }

    // Extract user location from profile header
    try {
      const locationEl = page.locator('[data-testid="UserLocation"]').first();
      if (await locationEl.count() > 0) {
        profile.userLocation = (await locationEl.innerText().catch(() => '')).trim();
      }
    } catch (e) {
      // Silent fail
    }

    // Extract followers - try multiple selectors
    let followersFound = false;
    
    // Try selector 1: Profile header stat links
    let followersLink = page.locator('a[href*="/followers"]');
    let followersCount = await followersLink.count();
    
    if (followersCount > 0) {
      try {
        const followersText = await followersLink.first().innerText().catch(() => '0');
        const match = followersText.match(/(\d+\.?\d*)\s*([KMB])?/i);
        if (match) {
          let num = parseFloat(match[1]);
          const multiplier = match[2];
          if (multiplier?.toUpperCase() === 'K') num *= 1000;
          else if (multiplier?.toUpperCase() === 'M') num *= 1000000;
          else if (multiplier?.toUpperCase() === 'B') num *= 1000000000;
          profile.followers = Math.floor(num) || 0;
          followersFound = true;
          console.log(`  👥 Followers encontrados: ${profile.followers} (de ${followersText})`);
        }
      } catch (e) {
        // Silent fail, try next selector
      }
    }

    // Try selector 2: Look for text containing "Followers"
    if (!followersFound) {
      const allText = await page.locator('div').first().innerText().catch(() => '');
      const followerMatch = allText.match(/(\d+(?:[.,]\d+)*)\s*(?:followers?|follower)/i);
      if (followerMatch) {
        profile.followers = parseInt(followerMatch[1].replace(/[.,]/g, ''), 10) || 0;
        followersFound = true;
      }
    }

    // Extract following
    try {
      const followingLink = page.locator('a[href*="/following"]');
      if (await followingLink.count() > 0) {
        const followingText = await followingLink.first().innerText().catch(() => '0');
        profile.following = parseInt(followingText.replace(/[^\d.KMBT]/g, ''), 10) * 
          (followingText.includes('K') ? 1000 : followingText.includes('M') ? 1000000 : 1);
      }
    } catch (e) {
      // Silent fail
    }

    // Check verified badge
    const verifiedBadge = page.locator('[data-testid="icon-verified"]');
    profile.verified = (await verifiedBadge.count()) > 0;

    // Extract profile image
    const avatarImg = page.locator('img[alt*="profile"], img[alt*="avatar"]');
    if (await avatarImg.count() > 0) {
      profile.profileImage = await avatarImg.first().getAttribute('src').catch(() => '');
    }

    // Analyze bio for keywords and patterns
    if (profile.bio) {
      analyzeBioProfile(profile);
    }

  } catch (error) {
    console.error('Error extrayendo datos del perfil:', error.message);
  }

  return profile;
}

/**
 * Analizar el bio del perfil para extraer información
 * @param {Object} profile - Datos del perfil
 */
function analyzeBioProfile(profile) {
  const bio = profile.bio.toLowerCase();
  
  // Detectar modelo (links a OnlyFans, JustForFans, etc)
  if (bio.includes('onlyfans') || bio.includes('only fans')) {
    profile.analysis.links.onlyfans = true;
    profile.analysis.tipo = 'modelo';
  }
  if (bio.includes('justforfans') || bio.includes('just for fans')) {
    profile.analysis.links.justforfans = true;
    profile.analysis.tipo = 'modelo';
  }
  if (bio.includes('telegram') || bio.match(/t\.me|telegram/)) {
    profile.analysis.links.telegram = true;
  }

  // Detectar estado/actividad
  // Pasivo
  if (bio.match(/pasivo|gay/i)) {
    profile.analysis.tipo = profile.analysis.tipo === 'modelo' ? 'modelo' : 'pasivo';
    profile.analysis.estado = 'pasivo';
  }
  // Activo
  if (bio.match(/activo|top|penetrador/i)) {
    profile.analysis.tipo = profile.analysis.tipo === 'modelo' ? 'modelo' : 'activo';
    profile.analysis.estado = 'activo';
  }
  // Versátil
  if (bio.match(/versátil|flex|bottom|switch|both/i)) {
    profile.analysis.tipo = profile.analysis.tipo === 'modelo' ? 'modelo' : 'activo';
    profile.analysis.estado = 'versatil';
  }

  // Detectar viajes
  const viajeMatcher = bio.match(/viaj(e|ando|o)?\s+(?:a|en|para)\s+([a-záéíóú\s]+)(?:[,.]|$)/i) ||
                       bio.match(/en\s+([a-záéíóú\s]+)?\s+(?:ahorita|ahora|próximamente)/i) ||
                       bio.match(/próximo\s+viaje\s*:\s*([a-záéíóú\s]+)/i);
  
  if (viajeMatcher) {
    profile.analysis.viaje = {
      planeado: true,
      destino: viajeMatcher[1] ? viajeMatcher[1].trim() : 'No especificado'
    };
  } else if (bio.match(/viajero|mochilero|nomada/i)) {
    profile.analysis.viaje = {
      planeado: true,
      destino: 'Viajando frecuentemente'
    };
  }

  console.log(`  📊 Análisis de bio: tipo=${profile.analysis.tipo}, estado=${profile.analysis.estado}`);
}

/**
 * Descargar tweets de un usuario
 * @param {string} twitterUsername - Nombre de usuario de Twitter
 * @param {number} limit - Límite de tweets a descargar
 * @returns {Array} - Array de tweets
 */
async function downloadTweets(username, limit = 100) {
  let retries = 0;
  const MAX_OPERATION_TIME = 180000; // 3 minutos máximo por usuario
  
  while (retries <= SCRAPE_CONFIG.maxRetries) {
    let browser = null;
    const operationStartTime = Date.now();
    
    try {
      const randomUA = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

      browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
        ]
      });

      const context = await createAuthContext(browser, randomUA);
      const page = await context.newPage();
      
      // Set default navigation timeout
      page.setDefaultNavigationTimeout(60000);
      page.setDefaultTimeout(60000);

      console.log(`🔄 Navegando a https://x.com/${username} para descargar tweets (intento ${retries + 1})...`);
      await page.goto(`https://x.com/${username}`, {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      });
      
      // Wait for tweets to render with timeout
      const tweetsFound = await page.waitForSelector('article[data-testid="tweet"]', { timeout: 15000 }).catch(() => null);
      
      if (!tweetsFound) {
        console.log(`⚠️ No tweets found for ${username}. Account might be blocked or private.`);
        const tweetsData = {
          username,
          fetchedAt: new Date().toISOString(),
          tweets: []
        };
        
        const dataDir = path.resolve(__dirname, '..', '..', 'data');
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        
        const filePath = path.join(dataDir, `tweets_${username}_${Date.now()}.json`);
        fs.writeFileSync(filePath, JSON.stringify(tweetsData, null, 2));
        await browser.close();
        return tweetsData;
      }

      // Extract tweets with time limit
      const tweets = await extractTweetsFromPage(page, limit, MAX_OPERATION_TIME - (Date.now() - operationStartTime));

      // Extract profile data (for profile image)
      const profile = await extractProfileData(page);
      
      // Sort tweets by likes to identify top tweets
      const sortedByLikes = [...tweets].sort((a, b) => (b.likes || 0) - (a.likes || 0));

      const tweetsData = {
        username,
        profile: {
          displayName: profile.displayName,
          bio: profile.bio,
          followers: profile.followers,
          verified: profile.verified,
          profileImageUrl: profile.profileImage,
          profileImageLocal: null, // Will be set after download
          analysis: profile.analysis // Add analysis data (estado, tipo, viaje, links)
        },
        fetchedAt: new Date().toISOString(),
        tweets
      };
      
      // Save to data directory
      const dataDir = path.resolve(__dirname, '..', '..', 'data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      // Create media directory for images
      const profileMediaDir = path.resolve(__dirname, '..', '..', 'media', 'profiles');
      if (!fs.existsSync(profileMediaDir)) {
        fs.mkdirSync(profileMediaDir, { recursive: true });
      }

      // Download profile image
      if (profile.profileImage) {
        console.log(`📷 Descargando imagen de perfil de @${username}...`);
        const profileImagePath = await downloadImage(profile.profileImage, profileMediaDir);
        if (profileImagePath) {
          tweetsData.profile.profileImageLocal = profileImagePath;
          console.log(`  ✅ Imagen de perfil descargada`);
        }
      }

      // Create media directory for tweet images
      const mediaDir = path.resolve(__dirname, '..', '..', 'media', 'tweets', username);
      if (!fs.existsSync(mediaDir)) {
        fs.mkdirSync(mediaDir, { recursive: true });
      }

      // Download images from tweets with most likes (top 5)
      console.log(`📸 Descargando imágenes de tweets con más likes...`);
      for (let i = 0; i < Math.min(5, sortedByLikes.length); i++) {
        const tweet = sortedByLikes[i];
        if (tweet.images && tweet.images.length > 0) {
          for (const imageUrl of tweet.images) {
            try {
              const localPath = await downloadImage(imageUrl, mediaDir);
              if (localPath) {
                // Add local path to tweet
                const tweetIndex = tweets.findIndex(t => t.id === tweet.id);
                if (tweetIndex >= 0) {
                  if (!tweets[tweetIndex].localImages) {
                    tweets[tweetIndex].localImages = [];
                  }
                  tweets[tweetIndex].localImages.push(localPath);
                }
                console.log(`  ✅ Imagen descargada: ${path.basename(localPath)}`);
              }
            } catch (err) {
              // Skip failed image downloads
            }
          }
        }
      }

      const filePath = path.join(dataDir, `tweets_${username}_${Date.now()}.json`);
      fs.writeFileSync(filePath, JSON.stringify(tweetsData, null, 2));
      
      console.log(`✅ ${tweets.length} tweets extraídos para: ${username}`);
      await browser.close();
      
      return tweetsData;

    } catch (error) {
      const elapsedTime = Date.now() - operationStartTime;
      console.error(`❌ Error al descargar tweets de ${username} (${elapsedTime}ms):`, error.message);
      
      if (browser) await browser.close().catch(() => {});
      
      // If operation took too long, don't retry
      if (elapsedTime > MAX_OPERATION_TIME) {
        console.error(`⏱️ Operación excedió timeout máximo (${MAX_OPERATION_TIME}ms). Abortando reintentos.`);
        throw new Error(`Timeout exceeded for ${username} after ${elapsedTime}ms`);
      }
      
      retries++;
      if (retries > SCRAPE_CONFIG.maxRetries) {
        throw new Error(`Max retries reached for ${username} after ${Date.now() - operationStartTime}ms`);
      }
      
      // Shorter wait between retries
      const waitTime = Math.min(5000 * Math.pow(SCRAPE_CONFIG.backoffMultiplier, retries - 1), 30000);
      console.log(`⏳ Reintentando en ${waitTime}ms... (intento ${retries}/${SCRAPE_CONFIG.maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}

/**
 * Extraer tweets de una página de Twitter
 * @param {Object} page - Elemento Playwright
 * @param {number} limit - Número máximo de tweets
 * @param {number} timeRemaining - Tiempo restante en ms
 * @returns {Array} - Array de tweets
 */
async function extractTweetsFromPage(page, limit = 100, timeRemaining = 120000) {
  const tweets = [];
  const startTime = Date.now();
  const TIMEOUT_THRESHOLD = 5000; // Dejar 5 segundos de margen
  
  // Scroll to load tweets
  let previousHeight = 0;
  let scrollAttempts = 0;
  const maxScrollAttempts = Math.min(limit / 2, 20);
  let noNewTweetsCount = 0;

  while (tweets.length < limit && scrollAttempts < maxScrollAttempts) {
    // Check time remaining
    const elapsedTime = Date.now() - startTime;
    if (elapsedTime > timeRemaining - TIMEOUT_THRESHOLD) {
      console.log(`⏱️ Tiempo agotado durante extracción. ${tweets.length} tweets reunidos en ${elapsedTime}ms.`);
      break;
    }

    try {
      // Find tweet articles
      const tweetArticles = page.locator('article[data-testid="tweet"]');
      const count = await tweetArticles.count();

      if (count === 0) {
        scrollAttempts++;
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await page.waitForTimeout(1500);
        continue;
      }

      for (let i = tweets.length; i < count && tweets.length < limit; i++) {
        try {
          const article = tweetArticles.nth(i);
          const tweet = await extractTweetData(article, i).catch(() => null);
          if (tweet && tweet.text) {
            tweets.push(tweet);
            noNewTweetsCount = 0; // Reset counter on success
          }
        } catch (e) {
          // Skip unreadable tweets
        }
      }

      // Scroll down to load more
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await page.waitForTimeout(1500);
      
      const currentHeight = await page.evaluate(() => document.body.scrollHeight);
      if (currentHeight === previousHeight) {
        noNewTweetsCount++;
        if (noNewTweetsCount >= 3) {
          // No new content for 3 scrolls, stop trying
          break;
        }
        scrollAttempts++;
      } else {
        scrollAttempts = 0;
        noNewTweetsCount = 0;
      }
      previousHeight = currentHeight;

    } catch (error) {
      console.error(`⚠️ Error durante extracción: ${error.message}`);
      scrollAttempts++;
    }
  }

  return tweets;
}

/**
 * Extraer datos de un tweet individual
 * @param {Object} article - Locator del artículo del tweet
 * @param {number} index - Índice del tweet
 * @returns {Object} - Datos del tweet
 */
async function extractTweetData(article, index) {
  const tweet = {
    id: `tweet_${index}`,
    author: '',
    text: '',
    timestamp: '',
    likes: 0,
    retweets: 0,
    views: 0,
    images: [] // Array de URLs de imágenes
  };

  try {
    // Extract tweet text
    const textEl = article.locator('[data-testid="tweetText"]').first();
    if (await textEl.count() > 0) {
      tweet.text = await textEl.innerText().catch(() => '');
    }

    // Extract author
    const authorEl = article.locator('[data-testid="User-Name"]').first();
    if (await authorEl.count() > 0) {
      tweet.author = await authorEl.innerText().catch(() => '');
    }

    // Extract timestamp
    const timeEl = article.locator('time').first();
    if (await timeEl.count() > 0) {
      tweet.timestamp = await timeEl.getAttribute('datetime').catch(() => '');
    }

    // Extract engagement metrics
    const likeEl = article.locator('[data-testid="like"] span, [data-testid="unlike"] span').first();
    if (await likeEl.count() > 0) {
      const likesText = await likeEl.innerText().catch(() => '0');
      tweet.likes = parseInt(likesText.replace(/[^\d]/g, ''), 10) || 0;
    }

    const retweetEl = article.locator('[data-testid="retweet"] span').first();
    if (await retweetEl.count() > 0) {
      const rtText = await retweetEl.innerText().catch(() => '0');
      tweet.retweets = parseInt(rtText.replace(/[^\d]/g, ''), 10) || 0;
    }

    // Extract image URLs from tweet (try multiple selectors)
    // Try selector 1: Images with role="presentation" (common in Twitter)
    let images = article.locator('img[role="presentation"]');
    let imageCount = await images.count().catch(() => 0);
    
    // Try selector 2: Images with specific tweet photo patterns
    if (imageCount === 0) {
      images = article.locator('[data-testid="tweetPhoto"] img');
      imageCount = await images.count().catch(() => 0);
    }
    
    // Try selector 3: Any img tags that have a proper src (not icons/avatars)
    if (imageCount === 0) {
      images = article.locator('img[src*="twimg.com"]');
      imageCount = await images.count().catch(() => 0);
    }

    for (let i = 0; i < imageCount; i++) {
      try {
        const src = await images.nth(i).getAttribute('src').catch(() => '');
        // Look for actual image URLs (not profile pictures or small icons)
        if (src && src.includes('twimg.com') && !tweet.images.includes(src)) {
          // Remove size parameters and add the image
          const cleanUrl = src.split('?')[0];
          tweet.images.push(cleanUrl);
          console.log(`      📸 Imagen encontrada en tweet: ${cleanUrl.substring(0, 50)}...`);
        }
      } catch (e) {
        // Skip unreadable image
      }
    }
  } catch (error) {
    // Partial data is fine
  }

  return tweet;
}

/**
 * Descargar imagen de una URL
 * @param {string} imageUrl - URL de la imagen
 * @param {string} outputPath - Ruta donde guardar la imagen
 * @returns {Promise<string|null>} - Ruta local o null si falla
 */
async function downloadImage(imageUrl, outputPath) {
  return new Promise((resolve) => {
    if (!imageUrl || typeof imageUrl !== 'string') {
      resolve(null);
      return;
    }

    try {
      // Extract only the base URL (remove size parameters from Twitter)
      let cleanUrl = imageUrl;
      if (imageUrl.includes('?')) {
        cleanUrl = imageUrl.split('?')[0];
      }

      const urlObj = new URL(cleanUrl);
      const protocol = urlObj.protocol === 'https:' ? https : http;
      const fileName = path.basename(urlObj.pathname);
      const filePath = path.join(outputPath, fileName);

      // Skip if file already exists
      if (fs.existsSync(filePath)) {
        resolve(filePath);
        return;
      }

      protocol.get(cleanUrl, { timeout: 10000 }, (response) => {
        if (response.statusCode !== 200) {
          resolve(null);
          return;
        }

        const fileStream = fs.createWriteStream(filePath);
        response.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close();
          resolve(filePath);
        });

        fileStream.on('error', (err) => {
          fs.unlink(filePath, () => {}); // Delete file on error
          resolve(null);
        });
      }).on('error', () => {
        resolve(null);
      });
    } catch (error) {
      resolve(null);
    }
  });
}

/**
 * Extraer la lista de cuentas que sigue un usuario (following)
 * Handles Twitter/X's virtualized list (DOM recycles cells as you scroll)
 * @param {string} username - Nombre de usuario de Twitter
 * @param {number} maxAccounts - Máximo de cuentas a extraer
 * @returns {Array<string>} - Lista de usernames
 */
async function getFollowing(username, maxAccounts = 50) {
  let browser = null;
  let retries = 0;

  while (retries <= SCRAPE_CONFIG.maxRetries) {
    try {
      const randomUA = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];

      browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
      });

      const context = await createAuthContext(browser, randomUA);
      const page = await context.newPage();
      
      page.setDefaultNavigationTimeout(60000);
      page.setDefaultTimeout(60000);

      console.log(`🔄 Navegando a https://x.com/${username}/following (intento ${retries + 1})...`);
      await page.goto(`https://x.com/${username}/following`, {
        waitUntil: 'domcontentloaded',
        timeout: 60000
      });

      // Wait for user cells to render
      await page.waitForSelector('[data-testid="UserCell"]', { timeout: 15000 }).catch(() => {
        console.log('⚠️ No se encontraron celdas de usuario, continuando con scroll...');
      });

      // Use a Set to track unique usernames (handles Twitter's virtualized/recycled DOM)
      const usernameSet = new Set();
      let staleRounds = 0;
      const MAX_STALE_ROUNDS = 20; // how many scrolls without finding new users
      const MAX_TOTAL_SCROLLS = 200; // absolute safety limit
      let totalScrolls = 0;
      let lastNewCount = 0;

      while (usernameSet.size < maxAccounts && staleRounds < MAX_STALE_ROUNDS && totalScrolls < MAX_TOTAL_SCROLLS) {
        // Extract usernames from ALL currently visible UserCell elements
        // (must re-scan all because Twitter virtualizes - old cells are replaced)
        const handles = await page.evaluate((srcUser) => {
          const cells = document.querySelectorAll('[data-testid="UserCell"]');
          const found = [];
          cells.forEach(cell => {
            const links = cell.querySelectorAll('a[role="link"][href^="/"]');
            links.forEach(link => {
              const href = link.getAttribute('href');
              if (href) {
                const handle = href.substring(1).split('/')[0];
                if (handle && /^[a-zA-Z0-9_]+$/.test(handle) && handle !== srcUser) {
                  found.push(handle);
                }
              }
            });
          });
          return found;
        }, username);

        // Add all found handles to our set
        for (const h of handles) {
          usernameSet.add(h);
        }

        // Check if we found new users this round
        if (usernameSet.size === lastNewCount) {
          staleRounds++;
        } else {
          staleRounds = 0;
        }
        lastNewCount = usernameSet.size;

        console.log(`  📋 ${usernameSet.size}/${maxAccounts} cuentas únicas (scroll ${totalScrolls}, stale: ${staleRounds}/${MAX_STALE_ROUNDS})`);

        if (usernameSet.size >= maxAccounts) {
          console.log(`✅ Meta alcanzada: ${usernameSet.size} cuentas`);
          break;
        }

        // Scroll strategy: alternate between different scroll amounts to handle virtualization
        const scrollAmount = totalScrolls % 3 === 0
          ? 'window.innerHeight * 2'
          : totalScrolls % 3 === 1
            ? 'window.innerHeight * 4'
            : 'document.body.scrollHeight'; // scroll to absolute bottom periodically
        
        await page.evaluate(`window.scrollBy(0, ${scrollAmount})`);
        
        // Vary wait time (1-2.5s) to appear more human-like
        const waitMs = 1000 + Math.random() * 1500;
        await page.waitForTimeout(waitMs);

        // Every 10 scrolls, try scrolling up a bit and back down to trigger lazy loading
        if (totalScrolls > 0 && totalScrolls % 10 === 0) {
          await page.evaluate('window.scrollBy(0, -window.innerHeight)');
          await page.waitForTimeout(500);
          await page.evaluate('window.scrollBy(0, window.innerHeight * 3)');
          await page.waitForTimeout(1000);
        }

        totalScrolls++;
      }

      await browser.close();
      
      const result = Array.from(usernameSet).slice(0, maxAccounts);
      console.log(`✅ ${result.length} cuentas following extraídas de @${username} (${totalScrolls} scrolls, ${staleRounds} stale)`);
      return result;

    } catch (error) {
      console.error(`❌ Error extrayendo following de ${username}:`, error.message);
      if (browser) await browser.close().catch(() => {});
      retries++;
      if (retries > SCRAPE_CONFIG.maxRetries) {
        throw new Error(`Max retries reached getting following for ${username}`);
      }
      await new Promise(resolve => setTimeout(resolve, 5000 * SCRAPE_CONFIG.backoffMultiplier));
    }
  }
  return [];
}

export { 
  getTwitterProfile, 
  downloadTweets, 
  getFollowing,
  SCRAPE_CONFIG,
  USER_AGENTS,
  loadAccounts
};
