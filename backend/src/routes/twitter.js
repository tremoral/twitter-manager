import express from 'express';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getTwitterProfile, downloadTweets, getFollowing, SCRAPE_CONFIG, loadAccounts } from '../services/twitterScraper.js';

// Obtener path del archivo actual
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const router = Router();

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const OUTPUT_DIR = path.join(__dirname, '..', '..', 'outputs');
const CONFIG_DIR = path.join(__dirname, '..', '..', 'config');
const COOKIES_PATH = path.join(CONFIG_DIR, 'cookies.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

/**
 * GET /api/status - Estado del scraper
 */
router.get('/status', async (req, res) => {
  try {
    const status = {
      scraper: 'active',
      lastRun: null,
      activeUsers: 0,
      lastStatus: 'Listo para scraping'
    };
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Helper function to convert file paths to relative paths for serving
 */
function convertPathToUrl(filePath) {
  if (!filePath) return null;
  // Convert absolute path to relative path starting with /media/
  // Example: /home/user/.../media/profiles/image.jpg -> /media/profiles/image.jpg
  const match = filePath.match(/media[\\/](.+)$/);
  if (match) {
    return `/media/${match[1]}`.replace(/\\/g, '/');
  }
  return filePath;
}

/**
 * GET /api/users - Listar usuarios reales del scraping
 */
router.get('/users', async (req, res) => {
  try {
    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
    
    // Group by username, keep latest file per user
    const userMap = {};
    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
        const username = data.username;
        if (!userMap[username] || data.fetchedAt > userMap[username].fetchedAt) {
          userMap[username] = data;
        }
      } catch (e) {
        // skip unreadable files
      }
    }

    const users = Object.values(userMap).map(data => {
      const tweets = data.tweets || [];
      const profile = data.profile || {};
      const profileAnalysis = profile.analysis || {};
      
      const totalLikes = tweets.reduce((sum, t) => sum + (t.likes || 0), 0);
      const totalRetweets = tweets.reduce((sum, t) => sum + (t.retweets || 0), 0);
      const sortedTweets = [...tweets].sort((a, b) => (b.likes || 0) - (a.likes || 0));
      const topTweet = sortedTweets[0];

      // Get top tweets with text for agent training
      const topTweets = sortedTweets
        .filter(t => t.text && t.text.trim().length > 0)
        .slice(0, 5)
        .map(t => ({
          text: t.text,
          likes: t.likes || 0,
          retweets: t.retweets || 0,
          image: t.localImages && t.localImages.length > 0 ? convertPathToUrl(t.localImages[0]) : null,
        }));

      // Get top images from tweets (convert paths to URLs)
      const topImages = sortedTweets
        .filter(t => t.localImages && t.localImages.length > 0)
        .slice(0, 3)
        .map(t => convertPathToUrl(t.localImages[0]))
        .filter(url => url !== null);

      // Convert profile image path to URL
      const profileImageUrl = convertPathToUrl(profile.profileImageLocal) || profile.profileImageUrl;

      return {
        username: data.username,
        displayName: profile.displayName || data.username,
        followers: profile.followers || 0,
        verified: profile.verified || false,
        bio: profile.bio || '',
        profileImage: profileImageUrl,
        
        // Analysis from bio
        estado: profileAnalysis.estado || 'desconocido',
        tipo: profileAnalysis.tipo || (tweets.length > 10 ? 'activo' : 'pasivo'),
        modelo: profileAnalysis.links?.onlyfans || profileAnalysis.links?.justforfans || false,
        viaje: profileAnalysis.viaje || null,
        links: profileAnalysis.links || { onlyfans: false, justforfans: false, telegram: false },
        
        // Tweet stats
        tweetCount: tweets.length,
        avgLikes: tweets.length > 0 ? (totalLikes / tweets.length).toFixed(2) : 0,
        avgRetweets: tweets.length > 0 ? (totalRetweets / tweets.length).toFixed(2) : 0,
        topTweet: topTweet ? topTweet.text : 'N/A',
        topTweetLikes: topTweet ? topTweet.likes : 0,
        topTweets: topTweets,
        
        // Images (now as relative URLs)
        topImages: topImages,
        
        fetchedAt: data.fetchedAt,
      };
    });

    res.json({ users, total: users.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/users/debug - DEBUG: Ver datos crudos del primer usuario
 */
router.get('/users/debug', async (req, res) => {
  try {
    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json') && f.startsWith('tweets_'));
    if (files.length === 0) {
      return res.json({ message: 'No data files found' });
    }
    
    const firstFile = files[0];
    const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, firstFile), 'utf8'));
    
    res.json({
      file: firstFile,
      username: data.username,
      rawProfile: data.profile,
      rawTweetsCount: data.tweets?.length || 0,
      hasAnalysis: !!data.profile?.analysis,
      followersValue: data.profile?.followers,
      profileImageLocal: data.profile?.profileImageLocal,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/scrape - Descargar tweets de un usuario
 */
router.post('/scrape', async (req, res) => {
  try {
    const { username, limit } = req.body;
    
    if (!username) {
      return res.status(400).json({ error: 'Username requerido' });
    }

    // Cargar cuentas de Twitter
    const accounts = loadAccounts();
    const myAccounts = accounts.my_accounts || {};
    
    // Si no se proporciona username, usar las cuentas configuradas
    const targetUsername = username || Object.values(myAccounts)[0].username;

    const tweetsData = await downloadTweets(targetUsername, limit || 100);
    
    res.json({
      success: true,
      username: targetUsername,
      tweetsCount: tweetsData.tweets.length,
      filePath: path.join(DATA_DIR, `tweets_${targetUsername}_${Date.now()}.json`)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Network scraping state ---
let networkScrapeState = {
  running: false,
  shouldStop: false,
  phase: 'idle', // 'idle' | 'extracting_following' | 'scraping_tweets' | 'done' | 'error' | 'stopped'
  sourceAccount: '',
  followingList: [],
  totalFollowing: 0,
  processed: 0,
  currentUser: '',
  errors: [],
  startedAt: null,
  log: [],
  // Batch tracking
  batch: 0,
  totalBatches: 0,
  totalScraped: 0,
  totalSkipped: 0,
  targetAccounts: 0,
  allScrapedUsers: [],
};

function addLog(msg) {
  const entry = `[${new Date().toLocaleTimeString()}] ${msg}`;
  console.log(entry);
  networkScrapeState.log.push(entry);
  // Keep last 100 log entries
  if (networkScrapeState.log.length > 100) networkScrapeState.log.shift();
}

/**
 * Check if a user already has complete scraped data
 * Returns: 'complete' | 'incomplete' | 'missing'
 */
function checkUserDataStatus(username) {
  try {
    const files = fs.readdirSync(DATA_DIR).filter(f => 
      f.startsWith(`tweets_${username}_`) && f.endsWith('.json')
    );
    if (files.length === 0) return 'missing';

    // Get latest file
    const latestFile = files.sort().pop();
    const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, latestFile), 'utf8'));

    const tweets = data.tweets || [];
    const profile = data.profile || {};

    // Consider incomplete if: no tweets, no profile image, or no bio
    if (tweets.length === 0) return 'incomplete';
    if (!profile.profileImageLocal && !profile.profileImageUrl) return 'incomplete';
    if (!profile.bio && !profile.displayName) return 'incomplete';

    return 'complete';
  } catch (e) {
    return 'missing';
  }
}

/**
 * POST /api/scrape-network - Scrape following de una cuenta principal y luego tweets de cada seguido
 * Auto-batch: si getFollowing retorna menos de lo solicitado, repite hasta llegar al target
 */
router.post('/scrape-network', async (req, res) => {
  if (networkScrapeState.running) {
    return res.json({ success: false, message: 'Ya hay un scraping en curso', state: networkScrapeState });
  }

  const { sourceUsername, maxFollowing, tweetsPerUser } = req.body;
  if (!sourceUsername) {
    return res.status(400).json({ error: 'sourceUsername requerido' });
  }

  const targetAccounts = maxFollowing || 100;
  const tpu = tweetsPerUser || 100;

  // Reset state
  networkScrapeState = {
    running: true,
    shouldStop: false,
    phase: 'extracting_following',
    sourceAccount: sourceUsername,
    followingList: [],
    totalFollowing: 0,
    processed: 0,
    currentUser: '',
    errors: [],
    startedAt: new Date().toISOString(),
    log: [],
    batch: 0,
    totalBatches: 0,
    totalScraped: 0,
    totalSkipped: 0,
    targetAccounts: targetAccounts,
    allScrapedUsers: [],
  };

  // Respond immediately, processing continues in background
  res.json({ success: true, message: `Scraping de red iniciado para @${sourceUsername} (target: ${targetAccounts} cuentas)`, state: networkScrapeState });

  // Background processing with auto-batch
  (async () => {
    try {
      const allKnownUsers = new Set(); // Track all usernames seen across batches
      let consecutiveEmptyBatches = 0;
      const MAX_EMPTY_BATCHES = 3;

      while (networkScrapeState.totalScraped < targetAccounts && !networkScrapeState.shouldStop) {
        networkScrapeState.batch++;
        const remaining = targetAccounts - networkScrapeState.totalScraped;

        // Phase 1: Extract following list
        networkScrapeState.phase = 'extracting_following';
        addLog(`🔄 ═══ BATCH ${networkScrapeState.batch} ═══ Necesitamos ${remaining} cuentas más...`);
        addLog(`🔍 Extrayendo cuentas que sigue @${sourceUsername} (máx ${targetAccounts})...`);

        let following;
        try {
          following = await getFollowing(sourceUsername, targetAccounts);
        } catch (err) {
          addLog(`❌ Error extrayendo following: ${err.message}`);
          networkScrapeState.errors.push({ username: sourceUsername, error: `getFollowing: ${err.message}` });
          break;
        }

        // Save following list
        const followingPath = path.join(DATA_DIR, `following_${sourceUsername}_${Date.now()}.json`);
        fs.writeFileSync(followingPath, JSON.stringify({ sourceUsername, following, fetchedAt: new Date().toISOString() }, null, 2));
        addLog(`📋 ${following.length} cuentas following encontradas en este batch`);

        if (following.length === 0) {
          addLog('⚠️ No se encontraron cuentas following. X.com puede requerir autenticación.');
          break;
        }

        // Add to known users
        following.forEach(u => allKnownUsers.add(u));

        // Filter: remove already scraped (complete) users, keep incomplete/missing
        const toScrape = [];
        let skippedThisBatch = 0;

        for (const user of following) {
          if (networkScrapeState.allScrapedUsers.includes(user)) {
            // Already scraped in this session
            continue;
          }

          const status = checkUserDataStatus(user);
          if (status === 'complete') {
            skippedThisBatch++;
            networkScrapeState.totalSkipped++;
            networkScrapeState.allScrapedUsers.push(user);
            continue;
          }

          toScrape.push(user);
        }

        if (skippedThisBatch > 0) {
          addLog(`⏭️ ${skippedThisBatch} cuentas ya completas (saltadas)`);
        }

        // Limit to remaining needed
        const batchList = toScrape.slice(0, remaining);

        if (batchList.length === 0) {
          consecutiveEmptyBatches++;
          addLog(`⚠️ No hay cuentas nuevas para scrappear en este batch (intento vacío ${consecutiveEmptyBatches}/${MAX_EMPTY_BATCHES})`);
          if (consecutiveEmptyBatches >= MAX_EMPTY_BATCHES) {
            addLog(`🛑 ${MAX_EMPTY_BATCHES} batches seguidos sin cuentas nuevas. Finalizando.`);
            break;
          }
          // Wait before retrying
          await new Promise(resolve => setTimeout(resolve, 10000));
          continue;
        }

        consecutiveEmptyBatches = 0;

        // Phase 2: Scrape tweets from this batch
        networkScrapeState.phase = 'scraping_tweets';
        networkScrapeState.followingList = batchList;
        networkScrapeState.totalFollowing = batchList.length;
        networkScrapeState.processed = 0;

        addLog(`🚀 Batch ${networkScrapeState.batch}: Descargando tweets de ${batchList.length} cuentas (${tpu} tweets c/u)...`);
        addLog(`📊 Progreso global: ${networkScrapeState.totalScraped}/${targetAccounts} completadas | ${networkScrapeState.totalSkipped} saltadas`);

        for (let i = 0; i < batchList.length; i++) {
          if (networkScrapeState.shouldStop) {
            networkScrapeState.phase = 'stopped';
            networkScrapeState.running = false;
            addLog(`🛑 Scraping detenido por usuario en @${batchList[i]}`);
            return;
          }

          const user = batchList[i];
          networkScrapeState.currentUser = user;
          networkScrapeState.processed = i;
          addLog(`📥 [Batch ${networkScrapeState.batch} | ${i + 1}/${batchList.length}] (Global: ${networkScrapeState.totalScraped + 1}/${targetAccounts}) @${user}...`);

          try {
            await downloadTweets(user, tpu);
            networkScrapeState.totalScraped++;
            networkScrapeState.allScrapedUsers.push(user);
            addLog(`✅ @${user} completado (${networkScrapeState.totalScraped}/${targetAccounts} total)`);
          } catch (err) {
            addLog(`❌ @${user} falló: ${err.message}`);
            networkScrapeState.errors.push({ username: user, error: err.message });
            networkScrapeState.allScrapedUsers.push(user); // Don't retry failed ones in this run
          }

          // Delay between users
          if (i < batchList.length - 1) {
            const delay = SCRAPE_CONFIG.delayBetweenRequests * 1000;
            addLog(`⏳ Esperando ${SCRAPE_CONFIG.delayBetweenRequests}s...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }

        networkScrapeState.processed = batchList.length;
        addLog(`✅ Batch ${networkScrapeState.batch} completado. Total global: ${networkScrapeState.totalScraped}/${targetAccounts}`);

        // If we've reached the target, stop
        if (networkScrapeState.totalScraped >= targetAccounts) {
          addLog(`🎯 Meta alcanzada: ${networkScrapeState.totalScraped} cuentas scrapeadas`);
          break;
        }

        // Wait between batches to avoid rate limiting
        addLog(`⏳ Esperando 15s antes del siguiente batch...`);
        await new Promise(resolve => setTimeout(resolve, 15000));
      }

      networkScrapeState.phase = 'done';
      networkScrapeState.running = false;
      const successCount = networkScrapeState.totalScraped;
      const errorCount = networkScrapeState.errors.length;
      addLog(`🎉 Scraping completado. ${successCount} scrapeadas, ${networkScrapeState.totalSkipped} ya existentes, ${errorCount} errores. ${networkScrapeState.batch} batches ejecutados.`);

    } catch (error) {
      networkScrapeState.phase = 'error';
      networkScrapeState.running = false;
      addLog(`💥 Error fatal: ${error.message}`);
    }
  })();
});

/**
 * GET /api/cookies/status - Check if cookies are configured
 */
router.get('/cookies/status', (req, res) => {
  try {
    if (fs.existsSync(COOKIES_PATH)) {
      const raw = fs.readFileSync(COOKIES_PATH, 'utf8');
      const cookies = JSON.parse(raw);
      if (Array.isArray(cookies) && cookies.length > 0) {
        const hasAuth = cookies.some(c => c.name === 'auth_token');
        const hasCt0 = cookies.some(c => c.name === 'ct0');
        return res.json({ configured: true, count: cookies.length, hasAuth, hasCt0 });
      }
    }
    res.json({ configured: false, count: 0 });
  } catch (error) {
    res.json({ configured: false, count: 0, error: error.message });
  }
});

/**
 * POST /api/cookies - Save cookies for authenticated scraping
 */
router.post('/cookies', (req, res) => {
  try {
    const { cookies } = req.body;
    if (!cookies || !Array.isArray(cookies)) {
      return res.status(400).json({ error: 'Se requiere un array de cookies' });
    }

    // Validate cookie structure
    for (const cookie of cookies) {
      if (!cookie.name || !cookie.domain) {
        return res.status(400).json({ error: 'Cada cookie necesita al menos "name" y "domain"' });
      }
    }

    fs.writeFileSync(COOKIES_PATH, JSON.stringify(cookies, null, 2));
    res.json({ success: true, message: `${cookies.length} cookies guardadas`, count: cookies.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * DELETE /api/cookies - Remove saved cookies
 */
router.delete('/cookies', (req, res) => {
  try {
    fs.writeFileSync(COOKIES_PATH, '[]');
    res.json({ success: true, message: 'Cookies eliminadas' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/scrape-network/status - Progreso del scraping de red
 */
router.get('/scrape-network/status', (req, res) => {
  res.json(networkScrapeState);
});

/**
 * POST /api/scrape-network/stop - Detener scraping de red en progreso
 */
router.post('/scrape-network/stop', (req, res) => {
  if (!networkScrapeState.running) {
    return res.json({ success: false, message: 'No hay scraping en curso', state: networkScrapeState });
  }

  networkScrapeState.shouldStop = true;
  res.json({ 
    success: true, 
    message: 'Scraping detenido (completando usuario actual...)', 
    state: networkScrapeState 
  });
});

/**
 * POST /api/profile - Obtener datos de un perfil
 */
router.post('/profile', async (req, res) => {
  try {
    const { username } = req.body;
    
    if (!username) {
      return res.status(400).json({ error: 'Username requerido' });
    }

    const profileData = await getTwitterProfile(username);
    
    res.json({
      success: true,
      profile: profileData
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/analyze - Analizar tweets y usuarios
 */
router.post('/analyze', async (req, res) => {
  try {
    const { usernames } = req.body;
    const results = [];

    for (const username of usernames || []) {
      try {
        const tweetsData = await downloadTweets(username, 100);
        
        const analysis = await analyzeTweets(tweetsData.tweets);
        
        results.push({
          username,
          analysis
        });
      } catch (error) {
        results.push({
          username,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/csv - Exportar a CSV
 */
router.post('/csv', async (req, res) => {
  try {
    const { outputFileName } = req.body;
    const filePath = outputFileName || 'all_users.csv';
    
    const csvData = await exportToCSV();
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${filePath}`);
    res.send(csvData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Analizar tweets de un usuario
 * @param {Array} tweets - Array de tweets
 * @returns {Object} - Análisis de tweets
 */
function analyzeTweets(tweets) {
  const analysis = {
    totalTweets: tweets.length,
    totalLikes: 0,
    totalRetweets: 0,
    avgLikes: 0,
    avgRetweets: 0,
    hourlyDistribution: {},
    topics: {},
    sentiment: {
      positive: 0,
      neutral: 0,
      negative: 0
    }
  };

  if (tweets.length === 0) {
    return analysis;
  }

  let totalLikes = 0;
  let totalRetweets = 0;
  const hourlyCounts = {};
  const topicCounts = {};
  const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };

  for (const tweet of tweets) {
    totalLikes += tweet.likes || 0;
    totalRetweets += tweet.retweets || 0;

    const hour = parseDateFromText(tweet.timestamp);
    if (hour) {
      hourlyCounts[hour] = (hourlyCounts[hour] || 0) + 1;
    }

    const hashtags = extractHashtags(tweet.text);
    hashtags.forEach(tag => {
      topicCounts[tag] = (topicCounts[tag] || 0) + 1;
    });

    const sentiment = analyzeSentiment(tweet.text);
    sentimentCounts[sentiment]++;
  }

  analysis.totalLikes = totalLikes;
  analysis.totalRetweets = totalRetweets;
  analysis.avgLikes = tweets.length > 0 ? totalLikes / tweets.length : 0;
  analysis.avgRetweets = tweets.length > 0 ? totalRetweets / tweets.length : 0;
  analysis.hourlyDistribution = hourlyCounts;
  analysis.topics = topicCounts;
  analysis.sentiment = sentimentCounts;

  return analysis;
}

function parseDateFromText(dateText) {
  const date = new Date(dateText);
  if (isNaN(date.getTime())) {
    return null;
  }
  return date.toTimeString().split(' ')[0];
}

function extractHashtags(text) {
  return text.match(/#[^\s#]+/g) || [];
}

function analyzeSentiment(text) {
  const positiveWords = ['bien', 'me encanta', 'fantástico', 'excelente', 'amado', 'genial'];
  const negativeWords = ['malo', 'terrible', 'enojado', 'frustrado', 'decepcionado'];

  const textLower = text.toLowerCase();
  const positiveCount = positiveWords.filter(word => textLower.includes(word)).length;
  const negativeCount = negativeWords.filter(word => textLower.includes(word)).length;

  if (positiveCount > negativeCount) {
    return 'positive';
  } else if (negativeCount > positiveCount) {
    return 'negative';
  } else {
    return 'neutral';
  }
}

/**
 * Exportar datos a CSV
 * @returns {string} - Contenido de CSV
 */
async function exportToCSV() {
  const csvContent = "usuario,estado,tipo_perfil,followers,is_modelo,viaje_planiado,horas_pico,media_hora_post,fecha_extraccion\n";
  
  const files = fs.readdirSync(DATA_DIR);
  
  for (const file of files) {
    if (file.endsWith('.json')) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
        
        const username = data.username;
        const followers = data.tweets[0]?.followers || 0;
        
        for (const tweet of data.tweets) {
          // Lógica para extraer estado, tipo, modelo, viaje
        }
      } catch (error) {
        console.error(`Error leyendo ${file}:`, error);
      }
    }
  }
  
  return csvContent;
}

export { router };
