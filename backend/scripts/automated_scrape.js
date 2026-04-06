import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadAccounts } from '../src/services/twitterScraper.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const OUTPUT_DIR = path.join(__dirname, '..', 'outputs');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const CONFIG_FILE = path.join(__dirname, '..', 'config', 'twitter_accounts.json');
const ACCOUNTS_FILE = path.join(__dirname, '..', 'config', 'accounts_to_scrape.json');

/**
 * Cargar cuentas a scrapear
 */
function loadAccountsToScrape() {
  try {
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const accountsData = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
      return JSON.parse(accountsData);
    }
  } catch (error) {
    console.error('Error cargando cuentas:', error);
  }
  return null;
}

/**
 * Descargar seguidores de una cuenta
 * @param {string} username - Nombre de usuario
 * @returns {Array} - Lista de usernames de seguidores
 */
async function getFollowers(username) {
  return new Promise(async (resolve, reject) => {
    const browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
      ]
    });

    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

    try {
      await page.goto(`https://twitter.com/${username}/followers`, {
        waitUntil: 'networkidle',
        timeout: 60000
      });

      // Extraer usernames de la página de seguidores
      const followers = await extractFollowersFromPage(page);
      
      console.log(`✅ ${followers.length} seguidores extraídos de: ${username}`);
      
      await browser.close();
      resolve(followers);
    } catch (error) {
      console.error(`❌ Error obteniendo seguidores de ${username}:`, error);
      await browser.close();
      reject(error);
    }
  });
}

/**
 * Extraer seguidores de una página de Twitter
 * @param {Object} page - Elemento Playwright
 * @returns {Array} - Array de usernames
 */
function extractFollowersFromPage(page) {
  const usernames = [];
  const selectors = [
    '[data-testid="profile-name"]',
    'article[data-testid="tweet"]',
    '.Text-[-16px]',
  ];
  
  for (const selector of selectors) {
    try {
      const elements = page.locator(selector);
      const count = elements.count();
      
      if (count > 0) {
        console.log(`Encontrado selector: ${selector} (${count} elementos)`);
        
        // Extraer usernames
        for (let i = 0; i < Math.min(count, 1000); i++) {
          const element = page.locator(selector).nth(i);
          if (element) {
            const username = element.inputValue();
            if (username && username.trim() !== '') {
              usernames.push(username.trim());
            }
          }
        }
        
        return usernames;
      }
    } catch (selectorError) {
      continue;
    }
  }
  
  return usernames;
}

/**
 * Descargar tweets de un usuario específico
 * @param {string} username - Nombre de usuario
 * @param {number} limit - Límite de tweets
 */
async function downloadTweets(username, limit = 100) {
  return new Promise(async (resolve) => {
    try {
      const browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

      await page.goto(`https://twitter.com/${username}`, {
        waitUntil: 'networkidle',
        timeout: limit * 1000
      });

      const tweets = await extractTweetsFromPage(page);

      const tweetsData = {
        username,
        fetchedAt: new Date().toISOString(),
        tweets
      };
      
      const filePath = path.join(DATA_DIR, `tweets_${username}_${Date.now()}.json`);
      fs.writeFileSync(filePath, JSON.stringify(tweetsData, null, 2));
      
      console.log(`✅ ${tweets.length} tweets extraídos para: ${username}`);

      await browser.close();
      resolve(tweetsData);
    } catch (error) {
      console.error(`❌ Error descargando tweets de ${username}:`, error);
      resolve(null);
    }
  });
}

/**
 * Extraer tweets de una página de Twitter
 * @param {Object} page - Elemento Playwright
 * @returns {Array} - Array de tweets
 */
function extractTweetsFromPage(page) {
  const tweets = [];
  
  const selectors = [
    '.tweet-text',
    '[data-testid="tweet"]',
    'article[data-testid="tweet"]',
  ];
  
  for (const selector of selectors) {
    try {
      const elements = page.locator(selector);
      const count = elements.count();
      
      if (count > 0) {
        for (let i = 0; i < Math.min(count, 100); i++) {
          const element = page.locator(selector).nth(i);
          if (element) {
            tweets.push({
              id: i.toString(),
              text: element.inputValue(),
              timestamp: '',
              likes: 0,
              retweets: 0,
              views: 0
            });
          }
        }
        break;
      }
    } catch (error) {
      continue;
    }
  }
  
  return tweets;
}

/**
 * Scraping automático completo
 */
async function automatedScraping() {
  console.log('🚀 Iniciando scraping automático...\n');
  
  // Cargar cuentas
  const accountsToScrape = loadAccountsToScrape();
  
  if (!accountsToScrape || !accountsToScrape.followers_accounts) {
    console.error('❌ No se encontraron cuentas a scrapear');
    console.log('Asegúrate de configurar cuentas en accounts_to_scrape.json');
    return;
  }
  
  const accounts = accountsToScrape.followers_accounts;
  const results = [];
  
  console.log(`📊 Cuentas a procesar: ${Object.keys(accounts).length}\n`);
  
  for (const [accountName, account] of Object.entries(accounts)) {
    try {
      console.log(`\n📝 Procesando: ${accountName}`);
      console.log(`   ${account.description}`);
      
      // Descargar seguidores
      console.log(`\n📥 Descargando seguidores...`);
      const followers = await getFollowers(account.username);
      
      if (followers.length === 0) {
        console.log(`⚠️ No se encontraron seguidores`);
        continue;
      }
      
      // Descargar tweets de los primeros 50 seguidores (para demostración)
      console.log(`\n📥 Descargando tweets de seguidores...`);
      
      for (let i = 0; i < Math.min(followers.length, 50); i++) {
        const followerUsername = followers[i];
        console.log(`   ${i + 1}/${followers.length}: ${followerUsername}`);
        
        await new Promise(resolve => setTimeout(resolve, 5000)); // 5 segundos entre cada cuenta
        
        const tweetsData = await downloadTweets(followerUsername, 100);
        
        if (tweetsData) {
          results.push({
            account,
            followers,
            tweetsData,
            processed: true
          });
        }
      }
      
      console.log(`✅ Completado: ${accountName}\n`);
    } catch (error) {
      console.error(`❌ Error procesando ${accountName}:`, error);
    }
  }
  
  console.log('\n✅ Scraping completado');
  console.log(`📊 Total de cuentas procesadas: ${results.length}`);
  console.log(`📊 Total de tweets descargados: ${results.reduce((sum, r) => sum + Object.values(r.tweetsData)[0]?.tweets.length, 0)}`);
  
  return results;
}

// Ejecutar scraping
automatedScraping().catch(console.error);
