import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { execFile, execSync } from 'child_process';
import { DEFAULT_MAP_PLACES } from './src/utils/mapsParser';
import firebaseConfig from './firebase-applet-config.json';

const ADMIN_EMAIL = 'feranando22@gmail.com';
const verifiedFirebaseTokenCache = new Map<string, { email: string; expiresAt: number }>();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = isProd ? Number(process.env.PORT || 8080) : 3000;

const app = express();
app.use(express.json());

// Persistent storage directory and file for short codes
// Persistent storage directory and files
const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'games.json');
const RESTAURANTS_FILE = path.join(DATA_DIR, 'restaurants.json');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const SHARED_GAME_FILE = path.join(DATA_DIR, 'shared_game.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

interface StoredGame {
  id: string;
  code: string;
  title: string;
  creatorName: string;
  options: Array<{
    id: string;
    name: string;
    cuisine?: string;
    note?: string;
    address?: string;
    mapsUrl?: string;
    review?: any;
  }>;
  createdAt: number;
}

interface RestaurantPlace {
  id: string;
  name: string;
  address?: string;
  cuisine?: string;
  note?: string;
  mapsUrl?: string;
  lat?: number;
  lng?: number;
  addedAt: number;
}

interface IndividualRating {
  id?: string;
  authorName: string;
  score: number;
  note?: string;
  dish?: string;
  ratedAt?: number;
}

interface RestaurantReview {
  id: string;
  placeId: string;
  placeName: string;
  score: number; // 1 to 10 (e.g. 8.5)
  note: string;
  visitedAt: number;
  author?: string;
  ratings?: IndividualRating[];
  ratingCount?: number;
}

let gamesMemory: Record<string, StoredGame> = {};
let restaurantsMemory: RestaurantPlace[] = [];
let reviewsMemory: Record<string, RestaurantReview> = {};
let adminConfig: { pin: string; activeTokens: string[] } = { pin: '1234', activeTokens: [] };
let sharedGameMemory: StoredGame | null = null;

// Load games
try {
  if (fs.existsSync(DATA_FILE)) {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    gamesMemory = JSON.parse(raw);
  }
} catch (e) {
  console.error('Error loading games data file, starting with empty store', e);
  gamesMemory = {};
}

// Load restaurants (seed defaults if missing or empty)
try {
  if (fs.existsSync(RESTAURANTS_FILE)) {
    const raw = fs.readFileSync(RESTAURANTS_FILE, 'utf-8');
    restaurantsMemory = JSON.parse(raw);
  }
  if (!Array.isArray(restaurantsMemory) || restaurantsMemory.length === 0) {
    restaurantsMemory = DEFAULT_MAP_PLACES.map(p => ({ ...p }));
    fs.writeFileSync(RESTAURANTS_FILE, JSON.stringify(restaurantsMemory, null, 2), 'utf-8');
  }
} catch (e) {
  console.error('Error loading restaurants file', e);
  restaurantsMemory = DEFAULT_MAP_PLACES.map(p => ({ ...p }));
}

// Load reviews
try {
  if (fs.existsSync(REVIEWS_FILE)) {
    const raw = fs.readFileSync(REVIEWS_FILE, 'utf-8');
    reviewsMemory = JSON.parse(raw);
  }
} catch (e) {
  console.error('Error loading reviews file', e);
  reviewsMemory = {};
}

// Load admin credentials & active session tokens
try {
  if (fs.existsSync(ADMIN_FILE)) {
    const raw = fs.readFileSync(ADMIN_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    adminConfig = {
      pin: String(parsed?.pin || '1234'),
      activeTokens: Array.isArray(parsed?.activeTokens) ? parsed.activeTokens : [],
    };
  } else {
    fs.writeFileSync(ADMIN_FILE, JSON.stringify(adminConfig, null, 2), 'utf-8');
  }
} catch (e) {
  adminConfig = { pin: '1234', activeTokens: [] };
}

// Load shared game
try {
  if (fs.existsSync(SHARED_GAME_FILE)) {
    const raw = fs.readFileSync(SHARED_GAME_FILE, 'utf-8');
    sharedGameMemory = JSON.parse(raw);
  }
} catch (e) {
  sharedGameMemory = null;
}

function saveGamesToFile() {
  try {
    // Keep max 50 recent games to prevent file bloat
    const keys = Object.keys(gamesMemory);
    if (keys.length > 50) {
      const sortedKeys = keys.sort((a, b) => (gamesMemory[b].createdAt || 0) - (gamesMemory[a].createdAt || 0));
      const pruned: Record<string, StoredGame> = {};
      sortedKeys.slice(0, 50).forEach(k => {
        pruned[k] = gamesMemory[k];
      });
      gamesMemory = pruned;
    }
    fs.promises.writeFile(DATA_FILE, JSON.stringify(gamesMemory, null, 2), 'utf-8').catch(err => {
      console.error('Async write games failed', err);
    });
  } catch (e) {
    console.error('Failed to save games to file', e);
  }
}

function saveRestaurantsToFile() {
  try {
    fs.promises.writeFile(RESTAURANTS_FILE, JSON.stringify(restaurantsMemory, null, 2), 'utf-8').catch(err => {
      console.error('Async write restaurants failed', err);
    });
  } catch (e) {
    console.error('Failed to save restaurants to file', e);
  }
}

function saveReviewsToFile() {
  try {
    fs.promises.writeFile(REVIEWS_FILE, JSON.stringify(reviewsMemory, null, 2), 'utf-8').catch(err => {
      console.error('Async write reviews failed', err);
    });
  } catch (e) {
    console.error('Failed to save reviews to file', e);
  }
}

function saveAdminToFile() {
  try {
    fs.writeFileSync(ADMIN_FILE, JSON.stringify(adminConfig, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save admin config to file', e);
  }
}

function saveSharedGameToFile() {
  try {
    if (sharedGameMemory) {
      fs.writeFileSync(SHARED_GAME_FILE, JSON.stringify(sharedGameMemory, null, 2), 'utf-8');
    }
  } catch (e) {
    console.error('Failed to save shared game to file', e);
  }
}

// Helper to pick 5 random places with reviews attached
function pickFiveRandomPlaces(): any[] {
  if (!restaurantsMemory || restaurantsMemory.length === 0) return [];
  const count = Math.min(5, restaurantsMemory.length);
  const shuffled = [...restaurantsMemory].sort(() => 0.5 - Math.random());
  const picked = shuffled.slice(0, count);
  return picked.map((p, idx) => {
    const rev = findExistingReview(p.id, p.name);
    return {
      id: p.id || String(idx + 1),
      name: p.name,
      address: p.address,
      cuisine: p.cuisine,
      note: p.note,
      mapsUrl: p.mapsUrl,
      review: rev || undefined,
    };
  });
}

// Generate short 6-character readable code (e.g., 'm7k2x9')
function generateShortCode(): string {
  const chars = '23456789abcdefghjkmnpqrstuvwxyz';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function sanitizeSlug(slug: string): string {
  return slug
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove accents
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 30);
}

// Endpoint to create a short code or custom slug for a game
app.post('/api/games', (req, res) => {
  try {
    const { title, creatorName, options, customSlug } = req.body;
    if (!options || !Array.isArray(options) || options.length < 2 || options.length > 10) {
      return res.status(400).json({ error: 'Debes proporcionar las opciones de comida (hasta 5 opciones)' });
    }

    let code = '';
    if (customSlug && typeof customSlug === 'string' && customSlug.trim()) {
      const sanitized = sanitizeSlug(customSlug);
      if (sanitized) {
        code = sanitized;
        // If already taken, add a small random suffix
        if (gamesMemory[code]) {
          code = `${code}-${Math.floor(Math.random() * 89 + 10)}`;
        }
      }
    }

    if (!code) {
      code = generateShortCode();
      let attempts = 0;
      while (gamesMemory[code] && attempts < 20) {
        code = generateShortCode();
        attempts++;
      }
    }

    const game: StoredGame = {
      id: `box_${code}`,
      code,
      title: title || '¿Dónde comemos hoy?',
      creatorName: creatorName || '',
      options,
      createdAt: Date.now(),
    };

    gamesMemory[code] = game;
    saveGamesToFile();

    res.json({ success: true, code, game });
  } catch (err) {
    console.error('Error creating game', err);
    res.status(500).json({ error: 'Error del servidor al crear la partida' });
  }
});

// Endpoint to get a game by short code or custom slug (EXACT MATCH ONLY)
app.get('/api/games/:code', (req, res) => {
  const rawCode = (req.params.code || '').trim();
  const code = sanitizeSlug(rawCode);

  // Reload from file if memory is empty
  if (Object.keys(gamesMemory).length === 0 && fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      gamesMemory = JSON.parse(raw);
    } catch (e) {
      // ignore
    }
  }

  // Exact match only (case-insensitive) - NO prefix matching
  let game = gamesMemory[code];
  if (!game && code) {
    const keys = Object.keys(gamesMemory);
    const exactCaseKey = keys.find(k => k.toLowerCase() === code.toLowerCase());
    if (exactCaseKey) {
      game = gamesMemory[exactCaseKey];
    }
  }

  if (!game) {
    return res.status(404).json({ error: 'Partida no encontrada o código expirado' });
  }
  res.json({ success: true, game });
});

// Endpoint to sync client game into server storage
app.post('/api/games/sync', (req, res) => {
  try {
    const { game } = req.body;
    if (game && game.code && game.options && Array.isArray(game.options)) {
      gamesMemory[game.code] = game;
      saveGamesToFile();
      return res.json({ success: true });
    }
    res.status(400).json({ error: 'Datos de partida inválidos' });
  } catch (err) {
    res.status(500).json({ error: 'Error sincronizando partida' });
  }
});

// Endpoint to generate an ultra-short TinyURL link
app.post('/api/tinyurl', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'Falta la URL para acortar' });
    }

    const response = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`);
    if (response.ok) {
      const shortUrl = (await response.text()).trim();
      if (shortUrl.startsWith('http')) {
        return res.json({ success: true, shortUrl });
      }
    }
    res.status(502).json({ error: 'No se pudo contactar con TinyURL' });
  } catch (err) {
    console.error('Error with TinyURL service', err);
    res.status(500).json({ error: 'Error interno acortando URL' });
  }
});

// ==========================================
// ADMIN AUTH & SESSION ENDPOINTS
// ==========================================
function extractAdminToken(req: express.Request): string {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  return '';
}

async function verifyFirebaseAdminIdToken(idToken: string): Promise<boolean> {
  if (!idToken || idToken.length < 40 || !firebaseConfig?.apiKey) return false;

  const cached = verifiedFirebaseTokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return false;
    const data: any = await resp.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (
      user &&
      typeof user.email === 'string' &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified === true
    ) {
      verifiedFirebaseTokenCache.set(idToken, {
        email: user.email,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      return true;
    }
  } catch {
    // ignore network errors
  }
  return false;
}

async function verifyFirestoreAdminPinHash(pinHash: string): Promise<boolean> {
  if (!pinHash || !/^[a-f0-9]{64}$/i.test(pinHash)) return false;
  if (!firebaseConfig?.projectId || !firebaseConfig?.firestoreDatabaseId) return false;

  const cleanHash = pinHash.toLowerCase();
  const currentPin = String(adminConfig.pin || '1234').trim();
  const localHash = crypto.createHash('sha256').update(`cajas_admin_v1:${currentPin}`).digest('hex');
  if (cleanHash === localHash) {
    return true;
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents:commit`;
    const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admin_actions/pin_verify_export`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: { pinHash: { stringValue: cleanHash } },
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ],
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function isAdminAuthenticated(req: express.Request): Promise<boolean> {
  const token = extractAdminToken(req);
  if (token) {
    if (Array.isArray(adminConfig.activeTokens) && adminConfig.activeTokens.includes(token)) {
      return true;
    }
    if (await verifyFirebaseAdminIdToken(token)) {
      return true;
    }
  }
  const pinHashHeader = req.headers['x-admin-pin-hash'];
  if (typeof pinHashHeader === 'string' && pinHashHeader.trim()) {
    return verifyFirestoreAdminPinHash(pinHashHeader.trim());
  }
  return false;
}

async function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!(await isAdminAuthenticated(req))) {
    return res.status(401).json({ success: false, error: 'Se requiere sesión de administrador' });
  }
  next();
}

app.get('/api/admin/status', async (req, res) => {
  res.json({
    success: true,
    isAdmin: await isAdminAuthenticated(req),
    hasPin: !!adminConfig.pin,
  });
});

app.post('/api/admin/verify', (req, res) => {
  try {
    const { pin } = req.body;
    const inputPin = String(pin || '').trim();
    const currentPin = String(adminConfig.pin || '1234').trim();
    if (inputPin && inputPin === currentPin) {
      const token = crypto.randomBytes(24).toString('hex');
      if (!Array.isArray(adminConfig.activeTokens)) {
        adminConfig.activeTokens = [];
      }
      adminConfig.activeTokens.push(token);
      if (adminConfig.activeTokens.length > 25) {
        adminConfig.activeTokens = adminConfig.activeTokens.slice(-25);
      }
      saveAdminToFile();
      return res.json({ success: true, isAdmin: true, token });
    }
    return res.status(401).json({ success: false, error: 'Contraseña o PIN incorrecto' });
  } catch (err) {
    res.status(500).json({ error: 'Error verificando credenciales' });
  }
});

app.post('/api/admin/logout', (req, res) => {
  try {
    const token = extractAdminToken(req);
    if (token && Array.isArray(adminConfig.activeTokens)) {
      adminConfig.activeTokens = adminConfig.activeTokens.filter(t => t !== token);
      saveAdminToFile();
    }
    return res.json({ success: true, isAdmin: false });
  } catch (err) {
    res.status(500).json({ error: 'Error cerrando sesión' });
  }
});

app.post('/api/admin/change-pin', requireAdmin, (req, res) => {
  try {
    const { currentPin, newPin } = req.body;
    const inputCurrent = String(currentPin || '').trim();
    const storedPin = String(adminConfig.pin || '1234').trim();
    if (inputCurrent !== storedPin) {
      return res.status(401).json({ success: false, error: 'La contraseña o PIN actual es incorrecta' });
    }
    const cleanNew = String(newPin || '').trim();
    if (!cleanNew || cleanNew.length < 3) {
      return res.status(400).json({ success: false, error: 'La nueva contraseña o PIN debe tener al menos 3 caracteres' });
    }
    adminConfig.pin = cleanNew;
    saveAdminToFile();
    return res.json({ success: true, message: 'Contraseña / PIN actualizado correctamente' });
  } catch (err) {
    res.status(500).json({ error: 'Error cambiando la contraseña' });
  }
});

// ==========================================
// GITHUB / EXPORT PROJECT ZIP (ADMIN ONLY)
// ==========================================
async function handleExportProjectZip(req: express.Request, res: express.Response) {
  const stamp = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const zipPath = path.join(os.tmpdir(), `cajas-sorpresa-gastro-${stamp}.zip`);
  let backupJsonPath = '';

  const cleanup = () => {
    try {
      if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    } catch {}
    try {
      if (backupJsonPath && fs.existsSync(backupJsonPath)) fs.unlinkSync(backupJsonPath);
    } catch {}
  };

  try {
    const incomingBackup = req.method === 'POST' && req.body && typeof req.body === 'object'
      ? req.body.backupData
      : null;

    if (incomingBackup && typeof incomingBackup === 'object') {
      backupJsonPath = path.join(os.tmpdir(), `backup-datos-${stamp}.json`);
      await fs.promises.writeFile(
        backupJsonPath,
        JSON.stringify(incomingBackup, null, 2),
        'utf-8'
      );
    }

    const pythonScript = `
import zipfile, os, sys
zip_path = sys.argv[1]
backup_path = sys.argv[2] if len(sys.argv) > 2 else ''
exclude_dirs = {'node_modules', 'dist', '.git', '.gmp_cache', '.aistudio', 'data'}
exclude_files = {'cajas-sorpresa-gastro.zip', '.env'}
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk('.'):
        dirs[:] = [d for d in dirs if d not in exclude_dirs]
        for f in files:
            if f in exclude_files or f.endswith('.zip'):
                continue
            filepath = os.path.join(root, f)
            arcname = os.path.relpath(filepath, '.')
            zipf.write(filepath, arcname)
    if backup_path and os.path.isfile(backup_path):
        zipf.write(backup_path, 'backup-datos.json')
`;

    execFile(
      'python3',
      ['-c', pythonScript, zipPath, backupJsonPath],
      { cwd: __dirname, maxBuffer: 10 * 1024 * 1024 },
      (err) => {
        if (err) {
          console.error('Error generating project zip', err);
          cleanup();
          return res.status(500).json({ error: 'Error generando archivo zip del repositorio' });
        }
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="cajas-sorpresa-gastro.zip"');
        res.download(zipPath, 'cajas-sorpresa-gastro.zip', () => {
          cleanup();
        });
      }
    );
  } catch (err) {
    console.error('Error generating export zip', err);
    cleanup();
    res.status(500).json({ error: 'Error generando archivo zip del repositorio' });
  }
}

app.get('/api/export-zip', requireAdmin, handleExportProjectZip);
app.post('/api/export-zip', express.json({ limit: '5mb' }), requireAdmin, handleExportProjectZip);

// ==========================================
// AUTOCOMPLETE SEARCH FOR VALORAR (REQUIRES >= 2 CHARS QUERY)
// ==========================================
function normalizeSearchText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
}

function scoreRestaurantMatch(name: string, normQuery: string, queryTokens: string[]): number {
  const normName = normalizeSearchText(name);
  if (!normName || !normQuery) return 0;

  if (normName === normQuery) return 1000;
  if (normName.startsWith(normQuery)) return 850;

  const words = normName.split(/[\s,.\-_/()]+/).filter(Boolean);
  if (words.some(w => w === normQuery)) return 750;
  if (words.some(w => w.startsWith(normQuery))) return 650;
  if (normName.includes(normQuery)) return 500;

  if (queryTokens.length > 1 && queryTokens.every(t => normName.includes(t))) {
    return 400;
  }

  // Fuzzy similarity for minor typos when query >= 3 chars
  if (normQuery.length >= 3) {
    const maxAllowedDist = normQuery.length >= 6 ? 2 : 1;
    let bestDist = Infinity;
    for (const w of words) {
      if (Math.abs(w.length - normQuery.length) <= maxAllowedDist + 2) {
        const prefixSlice = w.slice(0, Math.min(w.length, normQuery.length + 1));
        const d1 = levenshteinDistance(normQuery, w);
        const d2 = levenshteinDistance(normQuery, prefixSlice);
        bestDist = Math.min(bestDist, d1, d2);
      }
    }
    if (bestDist <= maxAllowedDist) {
      return 250 - bestDist * 40;
    }
  }

  return 0;
}

app.get('/api/places/search', (req, res) => {
  try {
    const rawQ = String(req.query.q || '').trim();
    const normQ = normalizeSearchText(rawQ);
    if (normQ.length < 2) {
      return res.json({ success: true, matches: [] });
    }

    const queryTokens = normQ.split(/\s+/).filter(Boolean);
    const seenKeys = new Set<string>();
    const candidates: Array<{
      id: string;
      name: string;
      address?: string;
      cuisine?: string;
      note?: string;
      mapsUrl?: string;
      review?: RestaurantReview;
      matchScore: number;
    }> = [];

    // 1. Search saved restaurants list
    for (const p of restaurantsMemory) {
      if (!p || !p.name) continue;
      const key = cleanReviewMatchKey(p.name) || normalizeSearchText(p.name);
      if (seenKeys.has(key)) continue;
      const matchScore = scoreRestaurantMatch(p.name, normQ, queryTokens);
      if (matchScore > 0) {
        seenKeys.add(key);
        const rev = findExistingReview(p.id, p.name);
        candidates.push({
          id: p.id,
          name: p.name,
          address: p.address,
          cuisine: p.cuisine,
          note: p.note,
          mapsUrl: p.mapsUrl,
          review: rev || undefined,
          matchScore,
        });
      }
    }

    // 2. Also include any custom rated restaurants from reviewsMemory that might not be in restaurantsMemory
    for (const rev of Object.values(reviewsMemory)) {
      if (!rev || !rev.placeName) continue;
      const key = cleanReviewMatchKey(rev.placeName) || normalizeSearchText(rev.placeName);
      if (seenKeys.has(key)) continue;
      const matchScore = scoreRestaurantMatch(rev.placeName, normQ, queryTokens);
      if (matchScore > 0) {
        seenKeys.add(key);
        candidates.push({
          id: rev.placeId || rev.placeName.toLowerCase().trim(),
          name: rev.placeName,
          review: rev,
          matchScore,
        });
      }
    }

    candidates.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return a.name.length - b.name.length || a.name.localeCompare(b.name, 'es');
    });

    const matches = candidates.slice(0, 20).map(({ matchScore: _ms, ...rest }) => rest);
    return res.json({ success: true, matches });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Error buscando restaurantes' });
  }
});

// ==========================================
// SHARED PLACES (RESTAURANTS) ENDPOINTS (ADMIN ONLY)
// ==========================================
app.get('/api/places', requireAdmin, (_req, res) => {
  // Attach reviews if present
  const withReviews = restaurantsMemory.map(p => {
    const rev = findExistingReview(p.id, p.name);
    return {
      ...p,
      review: rev || undefined,
    };
  });
  res.json({ success: true, places: withReviews });
});

app.post('/api/places', requireAdmin, (req, res) => {
  try {
    const { name, address, cuisine, note } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'El nombre del restaurante es obligatorio' });
    }
    const cleanName = name.trim();
    const addressQuery = address ? `${cleanName}, ${address.trim()}` : cleanName;
    const newPlace: RestaurantPlace = {
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: cleanName,
      address: address?.trim() || undefined,
      cuisine: cuisine?.trim() || undefined,
      note: note?.trim() || undefined,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`,
      addedAt: Date.now(),
    };

    restaurantsMemory.unshift(newPlace);
    saveRestaurantsToFile();
    res.json({ success: true, place: newPlace });
  } catch (err) {
    res.status(500).json({ error: 'Error añadiendo restaurante' });
  }
});

app.put('/api/places/:id', requireAdmin, (req, res) => {
  try {
    const rawId = req.params.id || '';
    const decodedId = decodeURIComponent(rawId).trim();
    const { originalName, name, address, cuisine, note } = req.body;
    
    // Search by ID, decoded ID, originalName, or current name
    let idx = restaurantsMemory.findIndex(p => p.id === rawId || p.id === decodedId);
    if (idx === -1 && originalName) {
      const normOrig = originalName.toLowerCase().trim();
      idx = restaurantsMemory.findIndex(p => p.name.toLowerCase().trim() === normOrig);
    }
    if (idx === -1) {
      idx = restaurantsMemory.findIndex(p => 
        p.name.toLowerCase().trim() === decodedId.toLowerCase() ||
        (name && p.name.toLowerCase().trim() === name.trim().toLowerCase())
      );
    }

    const cleanName = name ? name.trim() : (idx >= 0 ? restaurantsMemory[idx].name : 'Restaurante');
    const cleanAddress = address !== undefined ? (address ? address.trim() : undefined) : (idx >= 0 ? restaurantsMemory[idx].address : undefined);
    const addressQuery = cleanAddress ? `${cleanName}, ${cleanAddress}` : cleanName;

    if (idx === -1) {
      // If not yet in server memory (e.g. was custom/local), insert it so it stays permanently saved!
      const createdPlace: RestaurantPlace = {
        id: rawId || `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: cleanName,
        address: cleanAddress,
        cuisine: cuisine !== undefined ? (cuisine ? cuisine.trim() : undefined) : undefined,
        note: note !== undefined ? (note ? note.trim() : undefined) : undefined,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`,
        addedAt: Date.now(),
      };
      restaurantsMemory.unshift(createdPlace);
      saveRestaurantsToFile();
      return res.json({ success: true, place: createdPlace });
    }

    const oldPlace = restaurantsMemory[idx];
    const oldName = oldPlace.name;

    const updatedPlace: RestaurantPlace = {
      ...oldPlace,
      name: cleanName,
      address: cleanAddress,
      cuisine: cuisine !== undefined ? (cuisine ? cuisine.trim() : undefined) : oldPlace.cuisine,
      note: note !== undefined ? (note ? note.trim() : undefined) : oldPlace.note,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`,
    };
    restaurantsMemory[idx] = updatedPlace;

    // 1. If name changed, migrate reviews in reviewsMemory so ratings are NOT lost!
    if (oldName.toLowerCase().trim() !== cleanName.toLowerCase().trim()) {
      const oldNorm = oldName.toLowerCase().trim();
      const newNorm = cleanName.toLowerCase().trim();
      if (reviewsMemory[oldNorm]) {
        reviewsMemory[newNorm] = {
          ...reviewsMemory[oldNorm],
          placeName: cleanName,
        };
        delete reviewsMemory[oldNorm];
      }
      if (reviewsMemory[oldPlace.id]) {
        reviewsMemory[oldPlace.id] = {
          ...reviewsMemory[oldPlace.id],
          placeName: cleanName,
        };
      }
      saveReviewsToFile();
    }

    // 2. Also update current shared game options if this place is active in 5 boxes!
    if (sharedGameMemory && Array.isArray(sharedGameMemory.options)) {
      sharedGameMemory.options = sharedGameMemory.options.map((opt: any) => {
        if (
          opt.id === oldPlace.id ||
          opt.name.toLowerCase().trim() === oldName.toLowerCase().trim()
        ) {
          return {
            ...opt,
            name: updatedPlace.name,
            address: updatedPlace.address,
            cuisine: updatedPlace.cuisine,
            note: updatedPlace.note,
            mapsUrl: updatedPlace.mapsUrl,
          };
        }
        return opt;
      });
      saveSharedGameToFile();
    }

    saveRestaurantsToFile();
    res.json({ success: true, place: updatedPlace });
  } catch (err) {
    res.status(500).json({ error: 'Error actualizando restaurante' });
  }
});

app.delete('/api/places/:id', requireAdmin, (req, res) => {
  try {
    const rawId = req.params.id || '';
    const decodedId = decodeURIComponent(rawId).trim();
    
    // Find place by id or name
    const found = restaurantsMemory.find(p => p.id === rawId || p.id === decodedId || p.name.toLowerCase().trim() === decodedId.toLowerCase());
    const targetId = found?.id || rawId;
    const targetName = found?.name.toLowerCase().trim() || decodedId.toLowerCase();

    restaurantsMemory = restaurantsMemory.filter(p => 
      p.id !== rawId && p.id !== decodedId && p.id !== targetId && p.name.toLowerCase().trim() !== targetName
    );
    saveRestaurantsToFile();

    // If active in shared game, replace it with another available place
    if (sharedGameMemory && Array.isArray(sharedGameMemory.options)) {
      const remainingPlaces = restaurantsMemory.filter(p => !sharedGameMemory!.options.some((o: any) => o.id === p.id));
      sharedGameMemory.options = sharedGameMemory.options.map((opt: any) => {
        if (opt.id === targetId || opt.name.toLowerCase().trim() === targetName) {
          if (remainingPlaces.length > 0) {
            const replacement = remainingPlaces[Math.floor(Math.random() * remainingPlaces.length)];
            return {
              id: replacement.id,
              name: replacement.name,
              address: replacement.address,
              cuisine: replacement.cuisine,
              note: replacement.note,
              mapsUrl: replacement.mapsUrl,
            };
          }
        }
        return opt;
      });
      saveSharedGameToFile();
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando restaurante' });
  }
});

// ==========================================
// REVIEWS & RATINGS ("YA FUIMOS") ENDPOINTS
// ==========================================
function cleanReviewMatchKey(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findExistingReview(placeId: string, placeName: string): RestaurantReview | undefined {
  if (placeId && reviewsMemory[placeId]) return reviewsMemory[placeId];
  const normName = placeName ? placeName.toLowerCase().trim() : '';
  if (normName && reviewsMemory[normName]) return reviewsMemory[normName];
  const cleanKey = cleanReviewMatchKey(placeName);
  if (cleanKey && reviewsMemory[cleanKey]) return reviewsMemory[cleanKey];

  return Object.values(reviewsMemory).find(r => {
    if (!r) return false;
    if (placeId && r.placeId === placeId) return true;
    if (normName && r.placeName && r.placeName.toLowerCase().trim() === normName) return true;
    if (cleanKey && r.placeName && cleanReviewMatchKey(r.placeName) === cleanKey) return true;
    return false;
  });
}

function syncReviewToSharedGame(review: RestaurantReview) {
  if (!sharedGameMemory || !Array.isArray(sharedGameMemory.options)) return;
  const normTarget = review.placeName.toLowerCase().trim();
  const cleanTarget = cleanReviewMatchKey(review.placeName);
  let changed = false;
  sharedGameMemory.options = sharedGameMemory.options.map((opt: any) => {
    const matches =
      opt.id === review.placeId ||
      (normTarget && opt.name && opt.name.toLowerCase().trim() === normTarget) ||
      (cleanTarget && opt.name && cleanReviewMatchKey(opt.name) === cleanTarget);
    if (matches) {
      changed = true;
      return { ...opt, review };
    }
    return opt;
  });
  if (changed) saveSharedGameToFile();
}

app.get('/api/reviews', (_req, res) => {
  res.json({ success: true, reviews: reviewsMemory });
});

app.post('/api/reviews', async (req, res) => {
  try {
    const isAdminReq = await isAdminAuthenticated(req);
    const { placeId, placeName, score, note, visitedAt, author, ratings, authorName, isRevisit } = req.body;
    if (!placeId && !placeName) {
      return res.status(400).json({ error: 'Identificador o nombre de restaurante requerido' });
    }

    const cleanName = (placeName || '').trim();
    const cleanPlaceId = (placeId || cleanName.toLowerCase()).trim();

    if (isAdminReq) {
      // ADMIN: full edit / overwrite permissions
      let numScore = parseFloat(Number(score).toFixed(1));
      const normalizedRatings: IndividualRating[] | undefined = Array.isArray(ratings)
        ? ratings.map((r: any, idx: number) => ({
            id: r.id || `r_${Date.now()}_${idx}`,
            authorName: String(r.authorName || 'Comensal').trim(),
            score: parseFloat(Number(r.score).toFixed(1)),
            note: r.note ? String(r.note).trim() : undefined,
            dish: r.dish ? String(r.dish).trim() : undefined,
            ratedAt: r.ratedAt ? Number(r.ratedAt) : Date.now(),
          }))
        : undefined;

      if (normalizedRatings && normalizedRatings.length > 0) {
        const validRatings = normalizedRatings.filter(r => !isNaN(r.score) && r.score >= 1 && r.score <= 10);
        if (validRatings.length > 0) {
          const sum = validRatings.reduce((acc, r) => acc + r.score, 0);
          numScore = parseFloat((sum / validRatings.length).toFixed(1));
        }
      }

      if (isNaN(numScore) || numScore < 1 || numScore > 10) {
        return res.status(400).json({ error: 'La puntuación debe ser entre 1 y 10 (decimales permitidos)' });
      }

      const existing = findExistingReview(cleanPlaceId, cleanName);
      const reviewId = existing?.id || `rev_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      const review: RestaurantReview = {
        id: reviewId,
        placeId: cleanPlaceId,
        placeName: cleanName,
        score: numScore,
        note: (note || '').trim(),
        visitedAt: visitedAt ? Number(visitedAt) : Date.now(),
        author: author || 'Nosotros',
        ratings: normalizedRatings,
        ratingCount: normalizedRatings && normalizedRatings.length > 0 ? normalizedRatings.length : 1,
      };

      reviewsMemory[cleanPlaceId] = review;
      if (cleanName) {
        reviewsMemory[cleanName.toLowerCase().trim()] = review;
      }

      saveReviewsToFile();
      syncReviewToSharedGame(review);
      return res.json({ success: true, review });
    }

    // GUEST: can add a rating (initial or revisit), CANNOT modify or overwrite existing ratings
    const singleRatingInput = Array.isArray(ratings) && ratings.length > 0 ? ratings[0] : null;
    const rawGuestName = String(authorName || singleRatingInput?.authorName || author || '').trim();
    const rawGuestScore = singleRatingInput?.score ?? score;
    const rawGuestNote = String(singleRatingInput?.note ?? note ?? '').trim();

    if (!rawGuestName || rawGuestName.length < 2) {
      return res.status(400).json({ success: false, error: 'Debes escribir tu nombre (mínimo 2 caracteres) para guardar tu puntuación' });
    }

    const guestScore = parseFloat(Number(rawGuestScore).toFixed(1));
    if (isNaN(guestScore) || guestScore < 1 || guestScore > 10) {
      return res.status(400).json({ success: false, error: 'La puntuación debe estar entre 1.0 y 10.0' });
    }

    const nowTs = Date.now();
    const newRatingItem: IndividualRating = {
      id: `r_${nowTs}_${Math.random().toString(36).substring(2, 6)}`,
      authorName: rawGuestName,
      score: guestScore,
      note: rawGuestNote || undefined,
      ratedAt: nowTs,
    };

    const existing = findExistingReview(cleanPlaceId, cleanName);

    if (existing) {
      // Preserve existing ratings (migrate legacy single review if needed)
      const baseRatings: IndividualRating[] =
        Array.isArray(existing.ratings) && existing.ratings.length > 0
          ? [...existing.ratings]
          : [
              {
                id: 'legacy_1',
                authorName: existing.author || 'Comensal',
                score: existing.score,
                note: existing.note || undefined,
                ratedAt: existing.visitedAt,
              },
            ];

      const normGuestName = rawGuestName.toLowerCase();
      const alreadyRatedWithName = baseRatings.some(
        r => (r.authorName || '').trim().toLowerCase() === normGuestName
      );

      if (alreadyRatedWithName && !isRevisit) {
        return res.status(403).json({
          success: false,
          error: `Ya existe una puntuación guardada con el nombre «${rawGuestName}». Pulsa «Volver a valorar» si quieres añadir una nueva visita sin modificar la anterior.`,
        });
      }

      const mergedRatings = [...baseRatings, newRatingItem];
      const sum = mergedRatings.reduce((acc, r) => acc + Number(r.score || 0), 0);
      const avgScore = parseFloat((sum / mergedRatings.length).toFixed(1));

      const noteSegments: string[] = [];
      if (existing.note) {
        noteSegments.push(existing.note);
      }
      if (rawGuestNote) {
        noteSegments.push(`${rawGuestName}: «${rawGuestNote}»`);
      }

      const uniqueAuthors = Array.from(new Set(mergedRatings.map(r => r.authorName)));

      const updatedReview: RestaurantReview = {
        ...existing,
        placeId: existing.placeId || cleanPlaceId,
        placeName: existing.placeName || cleanName,
        score: avgScore,
        visitedAt: nowTs,
        author: uniqueAuthors.join(' y '),
        note: noteSegments.join(' · ') || existing.note || mergedRatings.map(r => `${r.authorName} (${r.score}⭐)`).join(' & '),
        ratings: mergedRatings,
        ratingCount: mergedRatings.length,
      };

      reviewsMemory[updatedReview.placeId] = updatedReview;
      if (cleanPlaceId !== updatedReview.placeId) {
        reviewsMemory[cleanPlaceId] = updatedReview;
      }
      if (cleanName) {
        reviewsMemory[cleanName.toLowerCase().trim()] = updatedReview;
      }

      saveReviewsToFile();
      syncReviewToSharedGame(updatedReview);
      return res.json({ success: true, review: updatedReview });
    }

    // First rating for this restaurant
    const newReview: RestaurantReview = {
      id: `rev_${nowTs}_${Math.random().toString(36).substring(2, 6)}`,
      placeId: cleanPlaceId,
      placeName: cleanName,
      score: guestScore,
      note: rawGuestNote ? `${rawGuestName}: «${rawGuestNote}»` : `${rawGuestName} (${guestScore}⭐)`,
      visitedAt: nowTs,
      author: rawGuestName,
      ratings: [newRatingItem],
      ratingCount: 1,
    };

    reviewsMemory[cleanPlaceId] = newReview;
    if (cleanName) {
      reviewsMemory[cleanName.toLowerCase().trim()] = newReview;
    }

    saveReviewsToFile();
    syncReviewToSharedGame(newReview);
    return res.json({ success: true, review: newReview });
  } catch (err) {
    console.error('Error saving review', err);
    res.status(500).json({ error: 'Error guardando valoración' });
  }
});

function purgeReviewCompletely(rawPlaceId: string, decodedId: string, rev?: RestaurantReview) {
  const normDecoded = decodedId.toLowerCase();
  const targetPlaceId = rev?.placeId || decodedId;
  const targetPlaceName = rev?.placeName ? rev.placeName.toLowerCase().trim() : normDecoded;
  const cleanTargetName = cleanReviewMatchKey(rev?.placeName || decodedId);

  Object.keys(reviewsMemory).forEach(k => {
    const item = reviewsMemory[k];
    if (
      k === rawPlaceId ||
      k === decodedId ||
      k.toLowerCase() === normDecoded ||
      (cleanTargetName && k === cleanTargetName) ||
      (item &&
        (item.placeId === targetPlaceId ||
          item.placeName.toLowerCase().trim() === targetPlaceName ||
          (cleanTargetName && cleanReviewMatchKey(item.placeName) === cleanTargetName)))
    ) {
      delete reviewsMemory[k];
    }
  });

  if (sharedGameMemory && Array.isArray(sharedGameMemory.options)) {
    sharedGameMemory.options = sharedGameMemory.options.map((opt: any) => {
      const matches =
        opt.id === targetPlaceId ||
        opt.id === rawPlaceId ||
        opt.id === decodedId ||
        opt.name.toLowerCase().trim() === targetPlaceName ||
        (cleanTargetName && cleanReviewMatchKey(opt.name) === cleanTargetName);
      if (matches) {
        const { review: _removed, ...rest } = opt;
        return rest;
      }
      return opt;
    });
    saveSharedGameToFile();
  }

  saveReviewsToFile();
}

function removeRatingFromReviewNote(
  existingNote: string | undefined,
  removed: IndividualRating,
  remainingRatings: IndividualRating[]
): string {
  const raw = (existingNote || '').trim();
  if (!raw) return '';

  const removedAuthor = (removed.authorName || '').trim();
  const removedNoteText = (removed.note || '').trim();
  const removedScoreOneDec = Number(removed.score).toFixed(1);
  const removedScoreRaw = String(removed.score);

  // Check if another remaining rating happens to carry the exact same author+note
  const exactNoteStillExists = removedNoteText
    ? remainingRatings.some(
        r =>
          (r.authorName || '').trim().toLowerCase() === removedAuthor.toLowerCase() &&
          (r.note || '').trim() === removedNoteText
      )
    : false;

  const isSegmentFromRemoved = (segment: string): boolean => {
    const s = segment.trim();
    if (!s) return true;
    if (removedNoteText && !exactNoteStillExists && s === `${removedAuthor}: «${removedNoteText}»`) {
      return true;
    }
    if (
      s === `${removedAuthor} (${removedScoreOneDec}⭐)` ||
      s === `${removedAuthor} (${removedScoreRaw}⭐)`
    ) {
      return true;
    }
    return false;
  };

  // Strip segments separated by ' · ' or ' & ' if the note was auto-generated
  const segments = raw
    .split(/\s·\s/)
    .map(seg => seg.trim())
    .filter(seg => !isSegmentFromRemoved(seg));

  const cleaned = segments.join(' · ').trim();
  // Also handle legacy auto-generated "A (8.0⭐) & B (9.0⭐)" summary note
  if (cleaned.includes(' & ') && cleaned.includes('⭐)')) {
    const andParts = cleaned
      .split(/\s&\s/)
      .map(seg => seg.trim())
      .filter(seg => !isSegmentFromRemoved(seg));
    return andParts.join(' & ').trim();
  }
  return cleaned;
}

app.delete('/api/reviews/:placeId/ratings/:ratingId', requireAdmin, (req, res) => {
  try {
    const rawPlaceId = req.params.placeId || '';
    const decodedPlaceId = decodeURIComponent(rawPlaceId).trim();
    const rawRatingId = req.params.ratingId || '';
    const decodedRatingId = decodeURIComponent(rawRatingId).trim();
    const queryPlaceName = typeof req.query.placeName === 'string' ? req.query.placeName.trim() : '';

    const rev = findExistingReview(decodedPlaceId, queryPlaceName || decodedPlaceId);
    if (!rev) {
      return res.status(404).json({ success: false, error: 'Valoración no encontrada' });
    }

    const baseRatings: IndividualRating[] =
      Array.isArray(rev.ratings) && rev.ratings.length > 0
        ? rev.ratings.map((r, idx) => ({
            ...r,
            id: r.id || `idx_${idx}`,
          }))
        : [
            {
              id: 'legacy_1',
              authorName: rev.author || 'Comensal',
              score: rev.score,
              note: rev.note || undefined,
              ratedAt: rev.visitedAt,
            },
          ];

    let targetIndex = baseRatings.findIndex(r => r.id === decodedRatingId);
    if (targetIndex === -1 && decodedRatingId.startsWith('idx_')) {
      const parsedIdx = Number(decodedRatingId.slice(4));
      if (!Number.isNaN(parsedIdx) && parsedIdx >= 0 && parsedIdx < baseRatings.length) {
        targetIndex = parsedIdx;
      }
    }

    if (targetIndex === -1) {
      return res.status(404).json({ success: false, error: 'Puntuación individual no encontrada' });
    }

    const removedItem = baseRatings[targetIndex];
    const remainingRatings = baseRatings.filter((_, idx) => idx !== targetIndex);

    if (remainingRatings.length === 0) {
      purgeReviewCompletely(rawPlaceId, decodedPlaceId, rev);
      return res.json({ success: true, deletedAll: true, review: null });
    }

    const sum = remainingRatings.reduce((acc, r) => acc + Number(r.score || 0), 0);
    const avgScore = parseFloat((sum / remainingRatings.length).toFixed(1));
    const uniqueAuthors = Array.from(new Set(remainingRatings.map(r => r.authorName)));
    const cleanedNote = removeRatingFromReviewNote(rev.note, removedItem, remainingRatings);
    const latestRatedAt = remainingRatings.reduce(
      (maxTs, r) => Math.max(maxTs, Number(r.ratedAt) || 0),
      0
    );

    const updatedReview: RestaurantReview = {
      ...rev,
      score: avgScore,
      note: cleanedNote,
      visitedAt: latestRatedAt || rev.visitedAt,
      author: uniqueAuthors.join(' y '),
      ratings: remainingRatings,
      ratingCount: remainingRatings.length,
    };

    reviewsMemory[updatedReview.placeId] = updatedReview;
    if (decodedPlaceId && decodedPlaceId !== updatedReview.placeId) {
      reviewsMemory[decodedPlaceId] = updatedReview;
    }
    if (updatedReview.placeName) {
      reviewsMemory[updatedReview.placeName.toLowerCase().trim()] = updatedReview;
    }

    saveReviewsToFile();
    syncReviewToSharedGame(updatedReview);
    return res.json({ success: true, deletedAll: false, review: updatedReview });
  } catch (err) {
    console.error('Error deleting individual rating', err);
    res.status(500).json({ success: false, error: 'Error eliminando la puntuación individual' });
  }
});

app.delete('/api/reviews/:placeId', requireAdmin, (req, res) => {
  try {
    const rawPlaceId = req.params.placeId || '';
    const decodedId = decodeURIComponent(rawPlaceId).trim();
    const queryPlaceName = typeof req.query.placeName === 'string' ? req.query.placeName.trim() : '';

    const rev = findExistingReview(decodedId, queryPlaceName || decodedId);
    purgeReviewCompletely(rawPlaceId, decodedId, rev);
    res.json({ success: true, deleted: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando valoración' });
  }
});

// ==========================================
// SHARED 5-BOXES GAME ("UN MISMO ENLACE")
// ==========================================
app.get('/api/shared-game', (_req, res) => {
  if (!sharedGameMemory || !sharedGameMemory.options || sharedGameMemory.options.length < 2) {
    const picked = pickFiveRandomPlaces();
    sharedGameMemory = {
      id: 'shared_pareja',
      code: 'pareja',
      title: '¿Dónde comemos hoy?',
      creatorName: '',
      options: picked,
      createdAt: Date.now(),
    };
    saveSharedGameToFile();
  } else {
    // Refresh reviews on existing options
    sharedGameMemory.options = sharedGameMemory.options.map((opt: any) => {
      const rev = findExistingReview(opt.id, opt.name);
      return {
        ...opt,
        review: rev || undefined,
      };
    });
  }

  res.json({ success: true, game: sharedGameMemory });
});

app.post('/api/shared-game/reroll', (_req, res) => {
  const picked = pickFiveRandomPlaces();
  sharedGameMemory = {
    id: `shared_${Date.now()}`,
    code: 'pareja',
    title: '¿Dónde comemos hoy?',
    creatorName: '',
    options: picked,
    createdAt: Date.now(),
  };
  saveSharedGameToFile();
  res.json({ success: true, game: sharedGameMemory });
});

// Endpoint for health / status check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', totalGames: Object.keys(gamesMemory).length });
});

// Endpoint to export project ZIP for GitHub (Admin only)
app.get('/api/export/zip', requireAdmin, handleExportProjectZip);

// Vite Middleware in dev, Static files in prod
if (!isProd) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: false,
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.resolve(__dirname, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
  });
}

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
