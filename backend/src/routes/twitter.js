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

// User overrides file (manual corrections for location, tipo, etc.)
const OVERRIDES_PATH = path.join(CONFIG_DIR, 'user_overrides.json');
function loadOverrides() {
  try {
    if (fs.existsSync(OVERRIDES_PATH)) return JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'));
  } catch (e) { /* ignore */ }
  return {};
}
function saveOverrides(data) {
  fs.writeFileSync(OVERRIDES_PATH, JSON.stringify(data, null, 2));
}

// --- Location detection from bio/userLocation ---
// Canonical locations to detect (order matters: longer/more specific first)
const KNOWN_LOCATIONS = [
  'Ciudad de México', 'Mexico City', 'CDMX',
  'Puerto Vallarta', 'Guadalajara', 'Jalisco',
  'Monterrey', 'Nuevo León', 'Nuevo Leon',
  'San Luis Potosí', 'San Luis Potosi',
  'Estado de México', 'Estado de Mexico',
  'Baja California', 'Quintana Roo',
  'Buenos Aires', 'Los Angeles', 'Los Ángeles', 'New York', 'San Francisco', 'São Paulo',
  'Puebla', 'Querétaro', 'Queretaro', 'Cancún', 'Cancun',
  'Mérida', 'Yucatán', 'Yucatan',
  'Tijuana', 'León', 'Leon', 'Guanajuato',
  'Toluca', 'Veracruz', 'Oaxaca', 'Chiapas', 'Aguascalientes',
  'Morelia', 'Michoacán', 'Michoacan',
  'Hermosillo', 'Sonora', 'Culiacán', 'Culiacan', 'Sinaloa',
  'Tampico', 'Tamaulipas', 'Chihuahua', 'Durango',
  'Acapulco', 'Guerrero', 'Tabasco', 'Villahermosa',
  'Saltillo', 'Coahuila', 'Zacatecas', 'Colima',
  'Tuxtla', 'Campeche', 'Pachuca', 'Hidalgo',
  'Tlaxcala', 'Nayarit', 'Tepic',
  'Bogotá', 'Bogota', 'Colombia', 'Lima', 'Perú', 'Peru',
  'Santiago', 'Chile', 'Brasil', 'Brazil',
  'Madrid', 'España', 'Barcelona',
  'Miami', 'Houston', 'Chicago', 'Texas', 'California', 'Argentina',
];

// Map aliases to canonical names (only aliases that are safe with word boundaries)
const LOCATION_ALIASES = {
  'ciudad de méxico': 'CDMX', 'ciudad de mexico': 'CDMX', 'mexico city': 'CDMX', 'cdmx': 'CDMX', 'distrito federal': 'CDMX', 'df': 'CDMX',
  'gdl': 'Guadalajara', 'guadalajara': 'Guadalajara', 'jalisco': 'Guadalajara',
  'mty': 'Monterrey', 'monterrey': 'Monterrey', 'nuevo león': 'Monterrey', 'nuevo leon': 'Monterrey',
  'qro': 'Querétaro', 'queretaro': 'Querétaro',
  'qroo': 'Cancún', 'quintana roo': 'Cancún',
  'yucatán': 'Mérida', 'yucatan': 'Mérida',
  'edomex': 'Estado de México', 'estado de méxico': 'Estado de México', 'estado de mexico': 'Estado de México',
  'baja california': 'Tijuana',
  'slp': 'San Luis Potosí', 'san luis potosí': 'San Luis Potosí', 'san luis potosi': 'San Luis Potosí',
  'michoacán': 'Morelia', 'michoacan': 'Morelia',
  'los angeles': 'Los Angeles', 'los ángeles': 'Los Angeles',
  'nyc': 'New York', 'new york': 'New York',
  'puerto vallarta': 'Puerto Vallarta', 'vallarta': 'Puerto Vallarta',
  'são paulo': 'São Paulo', 'sao paulo': 'São Paulo',
  'buenos aires': 'Buenos Aires',
};

// Helper: check if a term appears as a whole word in text
function matchesWord(text, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(?:^|[\\s,;.#@/()\\-])' + escaped + '(?:$|[\\s,;.#@/()\\-])', 'i');
  return re.test(text);
}

// Internal: find a location match in text, return canonical name or null
function findLocationInText(text) {
  if (!text || !text.trim()) return null;
  const padded = ' ' + text.toLowerCase() + ' ';
  for (const [alias, canonical] of Object.entries(LOCATION_ALIASES)) {
    if (matchesWord(padded, alias) || padded.includes(' ' + alias + ' ')) return canonical;
  }
  for (const loc of KNOWN_LOCATIONS) {
    if (matchesWord(padded, loc.toLowerCase())) return loc;
  }
  return null;
}

function detectLocation(userLocation, bio, username) {
  const signals = []; // collect all location signals with their source

  // 1. userLocation from profile header (most reliable single source)
  if (userLocation && userLocation.trim()) {
    const locLower = userLocation.toLowerCase().trim();
    const matched = findLocationInText(userLocation);
    if (matched) {
      signals.push({ value: matched, source: 'userLocation' });
    } else if (locLower.length > 1 && locLower !== 'null' && locLower !== 'undefined') {
      signals.push({ value: userLocation.trim(), source: 'userLocation' });
    }
  }

  // 2. Bio text
  if (bio && bio.trim()) {
    const matched = findLocationInText(bio);
    if (matched) {
      signals.push({ value: matched, source: 'bio' });
    }
  }

  // 3. Username (e.g. 3_cdmx, foxxGDL, userMTY)
  if (username) {
    const matched = findLocationInText(username.replace(/[_\-0-9]/g, ' '));
    if (matched) {
      signals.push({ value: matched, source: 'username' });
    }
  }

  if (signals.length === 0) {
    return { value: 'desconocido', confidence: 'low' };
  }

  // Use the highest-priority signal as the value (userLocation > bio > username)
  const value = signals[0].value;

  // Determine confidence based on number of corroborating signals
  const hasProfileField = signals.some(s => s.source === 'userLocation');
  const corroborating = signals.filter(s => s.value === value).length;

  let confidence;
  if (hasProfileField) {
    // Profile location field is the most direct source
    confidence = 'high';
  } else if (corroborating >= 2) {
    // Multiple sources agree (e.g. bio + username both say CDMX)
    confidence = 'high';
  } else {
    // Single indirect source (bio only, or username only)
    confidence = 'medium';
  }

  const sources = signals.map(s => s.source);
  return { value, confidence, sources };
}

// --- Language detection per user ---
function detectUserLanguage(tweets) {
  if (!tweets || tweets.length === 0) return { value: 'desconocido', confidence: 'low' };
  const esWords = new Set(['que', 'con', 'para', 'por', 'como', 'pero', 'más', 'este', 'esta', 'todo', 'cuando', 'también', 'muy', 'aquí', 'donde', 'tiene', 'puede', 'hace', 'solo', 'bien', 'siempre', 'nunca', 'quiero', 'mucho', 'hoy', 'quien', 'les', 'nos', 'eso', 'hay']);
  const enWords = new Set(['the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'not', 'but', 'are', 'was', 'been', 'will', 'can', 'just', 'about', 'when', 'your', 'what', 'would', 'there', 'their', 'some', 'into', 'could', 'them', 'should']);
  const ptWords = new Set(['não', 'com', 'uma', 'mais', 'isso', 'está', 'são', 'muito', 'também', 'pode', 'tem', 'já', 'ainda', 'aqui', 'então', 'depois', 'mesmo', 'nós', 'você']);

  let es = 0, en = 0, pt = 0;
  for (const t of tweets) {
    if (!t.text) continue;
    const words = t.text.toLowerCase().split(/\s+/);
    for (const w of words) {
      if (esWords.has(w)) es++;
      if (enWords.has(w)) en++;
      if (ptWords.has(w)) pt++;
    }
  }
  const total = es + en + pt;
  if (total === 0) return { value: 'desconocido', confidence: 'low' };

  const max = Math.max(es, en, pt);
  const second = [es, en, pt].sort((a, b) => b - a)[1];
  // Confidence: high if winner has >70% of hits, medium if >50%, low otherwise
  const ratio = max / total;
  const margin = second > 0 ? max / second : 10;
  const confidence = (ratio > 0.7 && margin > 2) ? 'high' : (ratio > 0.5) ? 'medium' : 'low';

  let value = 'desconocido';
  if (es >= en && es >= pt) value = 'español';
  else if (en > es && en >= pt) value = 'english';
  else if (pt > es && pt > en) value = 'português';

  return { value, confidence };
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
    const overrides = loadOverrides();
    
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
      const userOverride = overrides[data.username] || {};
      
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

      // Detect location: override > userLocation field > bio detection
      const locationResult = detectLocation(profile.userLocation, profile.bio, data.username);
      const detectedLocation = locationResult.value;
      const location = userOverride.location || detectedLocation;

      // Detect language from tweets
      const languageResult = detectUserLanguage(tweets);
      const detectedLanguage = languageResult.value;
      const language = userOverride.language || detectedLanguage;

      // Tipo: override > analysis
      const detectedTipo = profileAnalysis.tipo || 'desconocido';
      const tipo = userOverride.tipo || detectedTipo;

      // Confidence: 'high' if manually overridden, otherwise from detection
      const confidence = {
        location: userOverride.location ? 'high' : locationResult.confidence,
        language: userOverride.language ? 'high' : languageResult.confidence,
        tipo: userOverride.tipo ? 'high' : (detectedTipo !== 'desconocido' ? 'medium' : 'low'),
      };

      return {
        username: data.username,
        displayName: profile.displayName || data.username,
        followers: profile.followers || 0,
        verified: profile.verified || false,
        bio: profile.bio || '',
        profileImage: profileImageUrl,
        
        // Location
        location: location,
        detectedLocation: detectedLocation,
        userLocation: profile.userLocation || '',
        locationSources: locationResult.sources || [],
        
        // Analysis
        estado: profileAnalysis.estado || 'desconocido',
        tipo: tipo,
        detectedTipo: profileAnalysis.tipo || 'desconocido',
        modelo: profileAnalysis.links?.onlyfans || profileAnalysis.links?.justforfans || false,
        viaje: profileAnalysis.viaje || null,
        links: profileAnalysis.links || { onlyfans: false, justforfans: false, telegram: false },
        
        // Language
        language: language,
        detectedLanguage: detectedLanguage,
        
        // Confidence scores per field
        confidence: confidence,
        
        // Tweet stats
        tweetCount: tweets.length,
        avgLikes: tweets.length > 0 ? (totalLikes / tweets.length).toFixed(2) : 0,
        avgRetweets: tweets.length > 0 ? (totalRetweets / tweets.length).toFixed(2) : 0,
        topTweet: topTweet ? topTweet.text : 'N/A',
        topTweetLikes: topTweet ? topTweet.likes : 0,
        topTweets: topTweets,
        
        // Images (now as relative URLs)
        topImages: topImages,
        
        // Whether fields have manual overrides
        hasOverrides: Object.keys(userOverride).length > 0,
        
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
 * GET /api/analytics - Compute real analytics from scraped data
 */
router.get('/analytics', (req, res) => {
  try {
    const files = fs.readdirSync(DATA_DIR).filter(f => f.startsWith('tweets_') && f.endsWith('.json'));

    // Load latest data per user
    const userMap = {};
    for (const file of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
        const username = data.username;
        if (!userMap[username] || data.fetchedAt > userMap[username].fetchedAt) {
          userMap[username] = data;
        }
      } catch (e) { /* skip */ }
    }

    const allUsers = Object.values(userMap);
    const allTweets = [];
    for (const u of allUsers) {
      if (u.tweets) {
        for (const t of u.tweets) {
          allTweets.push({ ...t, _username: u.username });
        }
      }
    }

    // --- Hour distribution ---
    const hourCounts = new Array(24).fill(0);
    for (const t of allTweets) {
      if (t.timestamp) {
        try {
          const d = new Date(t.timestamp);
          if (!isNaN(d.getTime())) {
            hourCounts[d.getHours()]++;
          }
        } catch (e) { /* skip */ }
      }
    }

    // --- Day of week distribution ---
    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const dayCounts = new Array(7).fill(0);
    for (const t of allTweets) {
      if (t.timestamp) {
        try {
          const d = new Date(t.timestamp);
          if (!isNaN(d.getTime())) {
            dayCounts[d.getDay()]++;
          }
        } catch (e) { /* skip */ }
      }
    }

    // --- Word frequency (excluding common stopwords) ---
    const stopwords = new Set([
      'de', 'la', 'el', 'en', 'que', 'y', 'a', 'los', 'del', 'se', 'las', 'por', 'un', 'para',
      'con', 'no', 'una', 'su', 'al', 'lo', 'como', 'más', 'pero', 'sus', 'le', 'ya',
      'o', 'este', 'sí', 'porque', 'esta', 'entre', 'cuando', 'muy', 'sin', 'sobre',
      'también', 'me', 'hasta', 'hay', 'donde', 'quien', 'desde', 'todo', 'nos', 'durante',
      'todos', 'uno', 'les', 'ni', 'contra', 'otros', 'ese', 'eso', 'ante', 'ellos', 'e',
      'esto', 'mi', 'antes', 'algunos', 'qué', 'unos', 'yo', 'otro', 'otras', 'otra',
      'él', 'tanto', 'esa', 'estos', 'mucho', 'quienes', 'nada', 'muchos', 'cual',
      'the', 'is', 'at', 'it', 'of', 'and', 'to', 'in', 'for', 'on', 'with', 'as', 'was',
      'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'his', 'her', 'its', 'our',
      'http', 'https', 'com', 'www', 'rt', 't', 'co', 'amp',
      'si', 'te', 'tu', 'es', 'ser', 'son', 'era', 'fue', 'han', 'ha', 'va', 'tan',
      'ver', 'bien', 'así', 'aquí', 'solo', 'puede', 'tiene', 'hace', 'vez', 'cada',
    ]);
    const wordCounts = {};
    for (const t of allTweets) {
      if (t.text) {
        const words = t.text.toLowerCase()
          .replace(/https?:\/\/\S+/g, '') // remove URLs
          .replace(/[^\p{L}\p{N}\s#@]/gu, '') // keep letters, numbers, #, @
          .split(/\s+/)
          .filter(w => w.length > 2 && !stopwords.has(w));
        for (const w of words) {
          wordCounts[w] = (wordCounts[w] || 0) + 1;
        }
      }
    }
    const topWords = Object.entries(wordCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([word, count]) => ({ word, count }));

    // --- Hashtag frequency ---
    const hashtagCounts = {};
    for (const t of allTweets) {
      if (t.text) {
        const tags = t.text.match(/#\w+/g) || [];
        for (const tag of tags) {
          const lower = tag.toLowerCase();
          hashtagCounts[lower] = (hashtagCounts[lower] || 0) + 1;
        }
      }
    }
    const topHashtags = Object.entries(hashtagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([tag, count]) => ({ tag, count }));

    // --- Language detection (simple heuristic) ---
    const langCounts = { es: 0, en: 0, pt: 0, other: 0 };
    const esWords = new Set(['que', 'con', 'para', 'por', 'como', 'pero', 'más', 'este', 'esta', 'todo', 'cuando', 'también', 'muy', 'aquí', 'donde', 'tiene', 'puede', 'hace', 'solo', 'bien', 'siempre', 'nunca', 'quiero', 'mucho', 'hoy']);
    const enWords = new Set(['the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'not', 'but', 'are', 'was', 'been', 'will', 'can', 'just', 'about', 'when', 'your', 'what', 'would', 'there', 'their', 'some', 'into', 'could', 'them']);
    const ptWords = new Set(['não', 'com', 'para', 'uma', 'que', 'mais', 'isso', 'está', 'são', 'muito', 'como', 'também', 'pode', 'tem', 'já', 'ainda', 'aqui', 'então', 'depois', 'mesmo']);

    for (const t of allTweets) {
      if (t.text) {
        const words = t.text.toLowerCase().split(/\s+/);
        let es = 0, en = 0, pt = 0;
        for (const w of words) {
          if (esWords.has(w)) es++;
          if (enWords.has(w)) en++;
          if (ptWords.has(w)) pt++;
        }
        if (es >= en && es >= pt) langCounts.es++;
        else if (en > es && en >= pt) langCounts.en++;
        else if (pt > es && pt > en) langCounts.pt++;
        else langCounts.other++;
      }
    }

    // --- Top tweets by likes (with images) ---
    const topTweetsByLikes = [...allTweets]
      .sort((a, b) => (b.likes || 0) - (a.likes || 0))
      .slice(0, 10)
      .map(t => ({
        username: t._username,
        text: t.text,
        likes: t.likes || 0,
        retweets: t.retweets || 0,
        image: t.localImages && t.localImages.length > 0 ? convertPathToUrl(t.localImages[0]) : null,
        timestamp: t.timestamp,
      }));

    // --- Top users by engagement ---
    const userStats = allUsers.map(u => {
      const tweets = u.tweets || [];
      const totalLikes = tweets.reduce((s, t) => s + (t.likes || 0), 0);
      const totalRTs = tweets.reduce((s, t) => s + (t.retweets || 0), 0);
      const withImages = tweets.filter(t => t.images && t.images.length > 0).length;
      return {
        username: u.username,
        followers: u.profile?.followers || 0,
        tweetCount: tweets.length,
        totalLikes,
        totalRTs,
        avgLikes: tweets.length > 0 ? +(totalLikes / tweets.length).toFixed(1) : 0,
        tweetsWithImages: withImages,
        profileImage: convertPathToUrl(u.profile?.profileImageLocal) || u.profile?.profileImageUrl,
        tipo: u.profile?.analysis?.tipo || 'desconocido',
      };
    }).sort((a, b) => b.totalLikes - a.totalLikes);

    // --- Avg tweet length ---
    const totalChars = allTweets.reduce((s, t) => s + (t.text?.length || 0), 0);
    const avgLength = allTweets.length > 0 ? Math.round(totalChars / allTweets.length) : 0;

    // --- Images stats ---
    const tweetsWithImages = allTweets.filter(t => t.images && t.images.length > 0);
    const tweetsNoImages = allTweets.length - tweetsWithImages.length;
    const avgLikesWithImg = tweetsWithImages.length > 0
      ? +(tweetsWithImages.reduce((s, t) => s + (t.likes || 0), 0) / tweetsWithImages.length).toFixed(1) : 0;
    const avgLikesNoImg = tweetsNoImages > 0
      ? +((allTweets.filter(t => !t.images || t.images.length === 0).reduce((s, t) => s + (t.likes || 0), 0)) / tweetsNoImages).toFixed(1) : 0;

    // --- User type distribution ---
    const tipoCounts = {};
    for (const u of allUsers) {
      const tipo = u.profile?.analysis?.tipo || 'desconocido';
      tipoCounts[tipo] = (tipoCounts[tipo] || 0) + 1;
    }

    res.json({
      totalUsers: allUsers.length,
      usersWithTweets: allUsers.filter(u => u.tweets && u.tweets.length > 0).length,
      totalTweets: allTweets.length,
      avgTweetsPerUser: allUsers.length > 0 ? +(allTweets.length / allUsers.length).toFixed(1) : 0,
      avgTweetLength: avgLength,
      hourDistribution: hourCounts,
      dayDistribution: dayNames.map((name, i) => ({ day: name, count: dayCounts[i] })),
      topWords,
      topHashtags,
      languages: langCounts,
      topTweetsByLikes,
      topUsers: userStats.slice(0, 15),
      imageStats: {
        tweetsWithImages: tweetsWithImages.length,
        tweetsNoImages,
        avgLikesWithImage: avgLikesWithImg,
        avgLikesNoImage: avgLikesNoImg,
      },
      userTypes: tipoCounts,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * PATCH /api/users/:username - Update user overrides (location, tipo, language)
 */
router.patch('/users/:username', (req, res) => {
  try {
    const { username } = req.params;
    const { location, tipo, language } = req.body;
    
    const overrides = loadOverrides();
    if (!overrides[username]) overrides[username] = {};
    
    if (location !== undefined) overrides[username].location = location || null;
    if (tipo !== undefined) overrides[username].tipo = tipo || null;
    if (language !== undefined) overrides[username].language = language || null;
    
    // Clean empty overrides
    if (overrides[username].location === null) delete overrides[username].location;
    if (overrides[username].tipo === null) delete overrides[username].tipo;
    if (overrides[username].language === null) delete overrides[username].language;
    if (Object.keys(overrides[username]).length === 0) delete overrides[username];
    
    saveOverrides(overrides);
    res.json({ success: true, username, overrides: overrides[username] || {} });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/locations - Get all available location options
 */
router.get('/locations', (req, res) => {
  const locations = [
    'CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro', 'Cancún',
    'Mérida', 'Tijuana', 'León', 'Toluca', 'Estado de México',
    'Veracruz', 'Oaxaca', 'Chiapas', 'Aguascalientes', 'San Luis Potosí',
    'Morelia', 'Hermosillo', 'Culiacán', 'Tampico', 'Chihuahua', 'Durango',
    'Acapulco', 'Villahermosa', 'Saltillo', 'Zacatecas', 'Colima',
    'Pachuca', 'Tlaxcala', 'Tepic',
    'Bogotá', 'Lima', 'Buenos Aires', 'Santiago', 'São Paulo',
    'Madrid', 'Barcelona', 'Los Angeles', 'New York', 'Miami', 'Houston',
    'desconocido',
  ];
  res.json(locations);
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
