const express = require('express');
const path = require('path');
const fs = require('fs');
const fsPromises = require('fs').promises;
const crypto = require('crypto');
const multer = require('multer');
const unzipper = require('unzipper');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const { exec } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'buff_one_webmaster_super_secret_key_2026';

// Paths
const DATA_DIR = path.join(__dirname, '..', 'data');
const SITES_DIR = path.join(DATA_DIR, 'sites');
const METADATA_PATH = path.join(DATA_DIR, 'metadata.json');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(SITES_DIR)) fs.mkdirSync(SITES_DIR, { recursive: true });
if (!fs.existsSync(METADATA_PATH)) {
  fs.writeFileSync(METADATA_PATH, JSON.stringify({ sites: [] }, null, 2));
}

// Multer config for file uploads
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Build process logs tracker
const buildLogs = {};
const activeBuilds = {};

// Middlewares
app.use(express.json());
app.use(cookieParser());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));

// Setup default credentials
const USERS = {
  [process.env.USER_1_NAME || 'admin']: process.env.USER_1_PASSWORD || 'buffadmin2026',
  [process.env.USER_2_NAME || 'webmaster']: process.env.USER_2_PASSWORD || 'buffweb2026'
};

// ---------------------------------------------------------
// Authentication Middleware
// ---------------------------------------------------------
function authenticateToken(req, res, next) {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }
  try {
    const verified = jwt.verify(token, JWT_SECRET);
    req.user = verified;
    next();
  } catch (err) {
    res.status(403).json({ error: 'Invalid or expired token.' });
  }
}

// Helper to read database
async function getMetadata() {
  try {
    const data = await fsPromises.readFile(METADATA_PATH, 'utf8');
    return JSON.parse(data);
  } catch {
    return { sites: [] };
  }
}

// Helper to write database
async function saveMetadata(metadata) {
  await fsPromises.writeFile(METADATA_PATH, JSON.stringify(metadata, null, 2), 'utf8');
}

// Helper to clean paths (security)
function safeJoin(base, ...segments) {
  const resolved = path.join(base, ...segments);
  if (resolved.startsWith(base)) {
    return resolved;
  }
  throw new Error('Directory traversal attack detected');
}

// Helper to recursively flatten directories if there is exactly 1 child folder and no files
function flattenDirectoryIfNeeded(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) return;
    
    let entries = fs.readdirSync(dirPath);
    
    // Ignore hidden files like .DS_Store or __MACOSX
    entries = entries.filter(e => e !== '.DS_Store' && e !== '__MACOSX' && !e.startsWith('.'));
    
    if (entries.length === 1) {
      const singleItemPath = path.join(dirPath, entries[0]);
      const stat = fs.statSync(singleItemPath);
      
      if (stat.isDirectory()) {
        console.log(`[Re-routing] Single nested directory detected: "${entries[0]}". Flattening...`);
        
        // Move all items from nested folder to parent
        const nestedEntries = fs.readdirSync(singleItemPath);
        for (const entry of nestedEntries) {
          const src = path.join(singleItemPath, entry);
          const dest = path.join(dirPath, entry);
          fs.renameSync(src, dest);
        }
        
        // Remove empty nested folder
        fs.rmdirSync(singleItemPath);
        
        // Check again recursively (in case of double nesting e.g. folder/folder/index.html)
        flattenDirectoryIfNeeded(dirPath);
      }
    }
  } catch (err) {
    console.error('[Error flattening directory]:', err);
  }
}

// ---------------------------------------------------------
// Authentication API
// ---------------------------------------------------------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  const expectedPassword = USERS[username];
  if (expectedPassword && expectedPassword === password) {
    const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '7d' });
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });
    return res.json({ username });
  }

  res.status(401).json({ error: 'Invalid username or password' });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out successfully' });
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ username: req.user.username });
});

// ---------------------------------------------------------
// Websites API
// ---------------------------------------------------------

// List sites
app.get('/api/sites', authenticateToken, async (req, res) => {
  const metadata = await getMetadata();
  res.json(metadata.sites);
});

// Start/Stop site
app.post('/api/sites/:siteId/toggle', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const { status } = req.body; // 'Started' or 'Stopped'

  const metadata = await getMetadata();
  const siteIndex = metadata.sites.findIndex(s => s.id === siteId);

  if (siteIndex === -1) {
    return res.status(404).json({ error: 'Site not found' });
  }

  metadata.sites[siteIndex].status = status;
  await saveMetadata(metadata);

  res.json({ message: `Site status updated to ${status}`, site: metadata.sites[siteIndex] });
});

// Delete site
app.delete('/api/sites/:siteId', authenticateToken, async (req, res) => {
  const { siteId } = req.params;

  const metadata = await getMetadata();
  const siteIndex = metadata.sites.findIndex(s => s.id === siteId);

  if (siteIndex === -1) {
    return res.status(404).json({ error: 'Site not found' });
  }

  const sitePath = safeJoin(SITES_DIR, siteId);
  try {
    if (fs.existsSync(sitePath)) {
      await fsPromises.rm(sitePath, { recursive: true, force: true });
    }
    metadata.sites.splice(siteIndex, 1);
    await saveMetadata(metadata);

    // Clean build logs
    delete buildLogs[siteId];
    delete activeBuilds[siteId];

    res.json({ message: 'Site deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete site files: ' + err.message });
  }
});

// Build log streaming endpoint
app.get('/api/sites/:siteId/build-logs', authenticateToken, (req, res) => {
  const { siteId } = req.params;
  res.json({
    logs: buildLogs[siteId] || '',
    isBuilding: !!activeBuilds[siteId]
  });
});

// Orchestrate Vite Site Build
function buildViteSite(siteId, siteName) {
  if (activeBuilds[siteId]) return;

  activeBuilds[siteId] = true;
  buildLogs[siteId] = `[${new Date().toISOString()}] Started building Vite project: ${siteName}\n`;

  const sitePath = safeJoin(SITES_DIR, siteId);

  buildLogs[siteId] += `Running "npm install" inside ${siteId}...\n`;

  exec('npm install', { cwd: sitePath, env: { ...process.env, NODE_ENV: 'development' } }, async (err, stdout, stderr) => {
    buildLogs[siteId] += stdout || '';
    if (err) {
      buildLogs[siteId] += `\n[ERROR] npm install failed: ${err.message}\n`;
      buildLogs[siteId] += stderr || '';
      activeBuilds[siteId] = false;
      await updateSiteBuildStatus(siteId, 'Error');
      return;
    }

    buildLogs[siteId] += `\nRunning "npm run build"...\n`;
    exec(`npm run build -- --base=/sites/${siteId}/`, { cwd: sitePath }, async (err, stdout, stderr) => {
      buildLogs[siteId] += stdout || '';
      if (err) {
        buildLogs[siteId] += `\n[ERROR] npm run build failed: ${err.message}\n`;
        buildLogs[siteId] += stderr || '';
        activeBuilds[siteId] = false;
        await updateSiteBuildStatus(siteId, 'Error');
        return;
      }

      buildLogs[siteId] += `\n[SUCCESS] Vite site built successfully! Serving directory: /dist\n`;
      activeBuilds[siteId] = false;
      await updateSiteBuildStatus(siteId, 'Ready');
    });
  });
}

async function updateSiteBuildStatus(siteId, buildStatus) {
  const metadata = await getMetadata();
  const siteIndex = metadata.sites.findIndex(s => s.id === siteId);
  if (siteIndex !== -1) {
    metadata.sites[siteIndex].buildStatus = buildStatus;
    // Set to started automatically if build succeeds
    if (buildStatus === 'Ready') {
      metadata.sites[siteIndex].status = 'Started';
    }
    await saveMetadata(metadata);
  }
}

// Force build trigger
app.post('/api/sites/:siteId/build', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const metadata = await getMetadata();
  const site = metadata.sites.find(s => s.id === siteId);

  if (!site) {
    return res.status(404).json({ error: 'Site not found' });
  }

  if (site.type !== 'vite') {
    return res.status(400).json({ error: 'Only Vite sites can be built' });
  }

  site.buildStatus = 'Building';
  await saveMetadata(metadata);

  buildViteSite(siteId, site.name);
  res.json({ message: 'Build started', site });
});

// ---------------------------------------------------------
// UPLOADS (ZIP & Folder)
// ---------------------------------------------------------

// Upload ZIP Archive
app.post('/api/sites/upload-zip', authenticateToken, upload.single('zipFile'), async (req, res) => {
  const { siteName } = req.body;
  const file = req.file;

  if (!siteName || !file) {
    return res.status(400).json({ error: 'Site name and zip file are required' });
  }

  const siteId = siteName.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
  const metadata = await getMetadata();

  if (metadata.sites.some(s => s.id === siteId)) {
    return res.status(400).json({ error: 'A website with this name already exists' });
  }

  const sitePath = safeJoin(SITES_DIR, siteId);
  if (!fs.existsSync(sitePath)) {
    fs.mkdirSync(sitePath, { recursive: true });
  }

  try {
    // Extract zip buffer
    await unzipper.Open.buffer(file.buffer)
      .then(d => d.extract({ path: sitePath }));

    // Auto-flatten directory structure if nested inside a single folder
    flattenDirectoryIfNeeded(sitePath);

    // Detect if this is a Vite site (check if package.json exists in root)
    const isVite = fs.existsSync(path.join(sitePath, 'package.json'));

    const newSite = {
      id: siteId,
      name: siteName,
      type: isVite ? 'vite' : 'static',
      status: isVite ? 'Stopped' : 'Started',
      buildStatus: isVite ? 'Idle' : 'N/A',
      createdAt: new Date().toISOString()
    };

    metadata.sites.push(newSite);
    await saveMetadata(metadata);

    if (isVite) {
      newSite.buildStatus = 'Building';
      await saveMetadata(metadata);
      buildViteSite(siteId, siteName);
    }

    res.json({ message: 'Website uploaded successfully', site: newSite });
  } catch (err) {
    // Cleanup files if upload failed
    if (fs.existsSync(sitePath)) {
      await fsPromises.rm(sitePath, { recursive: true, force: true });
    }
    res.status(500).json({ error: 'Failed to extract ZIP archive: ' + err.message });
  }
});

// Upload Raw Files Folder (Array of Files)
app.post('/api/sites/upload-folder', authenticateToken, upload.array('files'), async (req, res) => {
  const { siteName, relativePaths } = req.body;
  const files = req.files;

  if (!siteName || !files || files.length === 0) {
    return res.status(400).json({ error: 'Site name and files are required' });
  }

  const paths = JSON.parse(relativePaths || '[]');
  if (paths.length !== files.length) {
    return res.status(400).json({ error: 'Paths list must match uploaded files length' });
  }

  const siteId = siteName.toLowerCase().replace(/[^a-z0-9-_]/g, '-');
  const metadata = await getMetadata();

  if (metadata.sites.some(s => s.id === siteId)) {
    return res.status(400).json({ error: 'A website with this name already exists' });
  }

  const sitePath = safeJoin(SITES_DIR, siteId);
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const relPath = paths[i];
      const filePath = safeJoin(sitePath, relPath);
      const dirPath = path.dirname(filePath);

      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      await fsPromises.writeFile(filePath, file.buffer);
    }

    // Auto-flatten directory structure if nested inside a single folder
    flattenDirectoryIfNeeded(sitePath);

    const isVite = fs.existsSync(path.join(sitePath, 'package.json'));

    const newSite = {
      id: siteId,
      name: siteName,
      type: isVite ? 'vite' : 'static',
      status: isVite ? 'Stopped' : 'Started',
      buildStatus: isVite ? 'Idle' : 'N/A',
      createdAt: new Date().toISOString()
    };

    metadata.sites.push(newSite);
    await saveMetadata(metadata);

    if (isVite) {
      newSite.buildStatus = 'Building';
      await saveMetadata(metadata);
      buildViteSite(siteId, siteName);
    }

    res.json({ message: 'Website folder uploaded successfully', site: newSite });
  } catch (err) {
    if (fs.existsSync(sitePath)) {
      await fsPromises.rm(sitePath, { recursive: true, force: true });
    }
    res.status(500).json({ error: 'Failed to write folder files: ' + err.message });
  }
});

// ---------------------------------------------------------
// FILE EDITOR API
// ---------------------------------------------------------

// Helper to recursively read directory structure (returns files only, formatted nicely for our tree explorer)
async function getFileTree(dirPath, currentPath = '') {
  const entries = await fsPromises.readdir(dirPath, { withFileTypes: true });
  const tree = [];

  for (const entry of entries) {
    const relative = path.join(currentPath, entry.name);
    // Ignore heavy or build-specific folders
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.git' ||
      entry.name === '.vite' ||
      entry.name === 'package-lock.json'
    ) {
      continue;
    }

    if (entry.isDirectory()) {
      const children = await getFileTree(path.join(dirPath, entry.name), relative);
      tree.push({
        name: entry.name,
        path: relative.replace(/\\/g, '/'),
        type: 'directory',
        children
      });
    } else {
      tree.push({
        name: entry.name,
        path: relative.replace(/\\/g, '/'),
        type: 'file'
      });
    }
  }

  // Sort directories first, then files alphabetically
  return tree.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name);
    return a.type === 'directory' ? -1 : 1;
  });
}

// Fetch file tree
app.get('/api/sites/:siteId/files', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const sitePath = safeJoin(SITES_DIR, siteId);

  if (!fs.existsSync(sitePath)) {
    return res.status(404).json({ error: 'Site files directory not found' });
  }

  try {
    const tree = await getFileTree(sitePath);
    res.json(tree);
  } catch (err) {
    res.status(500).json({ error: 'Failed to build file explorer tree: ' + err.message });
  }
});

// Fetch raw file content
app.get('/api/sites/:siteId/file-content', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const { filePath } = req.query; // E.g., 'src/App.jsx' or 'index.html'

  if (!filePath) {
    return res.status(400).json({ error: 'File path parameter is required' });
  }

  try {
    const sitePath = safeJoin(SITES_DIR, siteId);
    const targetFile = safeJoin(sitePath, filePath);

    if (!fs.existsSync(targetFile)) {
      return res.status(404).json({ error: 'File not found' });
    }

    const content = await fsPromises.readFile(targetFile, 'utf8');
    res.json({ content });
  } catch (err) {
    res.status(500).json({ error: 'Failed to read file contents: ' + err.message });
  }
});

// Save modified file content
app.post('/api/sites/:siteId/save-file', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const { filePath, content } = req.body;

  if (!filePath || content === undefined) {
    return res.status(400).json({ error: 'File path and code content are required' });
  }

  try {
    const sitePath = safeJoin(SITES_DIR, siteId);
    const targetFile = safeJoin(sitePath, filePath);

    // Write file back
    await fsPromises.writeFile(targetFile, content, 'utf8');

    // Fetch site metadata
    const metadata = await getMetadata();
    const site = metadata.sites.find(s => s.id === siteId);

    // If Vite site, trigger automatic background build!
    if (site && site.type === 'vite') {
      site.buildStatus = 'Building';
      await saveMetadata(metadata);
      buildViteSite(siteId, site.name);
    }

    res.json({
      message: site && site.type === 'vite'
        ? 'File saved! Background Vite rebuild has been triggered.'
        : 'File saved successfully.',
      site
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to write file: ' + err.message });
  }
});

// ---------------------------------------------------------
// HOSTED WEBSITES STATIC SERVER
// Serves uploaded static files or built Vite /dist folders
// ---------------------------------------------------------
app.use('/sites/:siteId', async (req, res, next) => {
  const { siteId } = req.params;

  // Enforce trailing slash redirect for subdirectory route integrity
  const cleanPath = req.originalUrl.split('?')[0];
  if (cleanPath === `/sites/${siteId}`) {
    const query = req.originalUrl.includes('?') ? req.originalUrl.substring(req.originalUrl.indexOf('?')) : '';
    return res.redirect(301, `/sites/${siteId}/${query}`);
  }

  let metadata;
  try {
    metadata = await getMetadata();
  } catch {
    return res.status(500).send('Database read error');
  }

  const site = metadata.sites.find(s => s.id === siteId);

  // If site doesn't exist in system, go to 404
  if (!site) {
    return res.status(404).sendFile(path.join(__dirname, 'templates', 'not-found.html'));
  }

  // If site exists but is stopped, display stopped screen
  if (site.status === 'Stopped') {
    return res.status(403).sendFile(path.join(__dirname, 'templates', 'stopped.html'));
  }

  const sitePath = safeJoin(SITES_DIR, siteId);
  const servePath = site.type === 'vite' ? path.join(sitePath, 'dist') : sitePath;

  // Let express serve files statically from the correct directory
  express.static(servePath, {
    fallthrough: true // If file not found, let it proceed to next middleware for SPA routing
  })(req, res, () => {
    // Handle SPA Routing (Vite or static SPA): Fallback to index.html for virtual subdirectory navigation
    const fallbackIndex = path.join(servePath, 'index.html');
    if (fs.existsSync(fallbackIndex)) {
      return res.sendFile(fallbackIndex);
    }
    res.status(404).send('Resource not found in this hosted site');
  });
});

// Create templates directory with offline / error pages
const TEMPLATES_DIR = path.join(__dirname, 'templates');
if (!fs.existsSync(TEMPLATES_DIR)) {
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
}

// Write the template html files
fs.writeFileSync(path.join(TEMPLATES_DIR, 'stopped.html'), `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Site Stopped | Buff One Webmaster</title>
  <style>
    body {
      background-color: #09090b;
      color: #f4f4f5;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      margin: 0;
      text-align: center;
    }
    .container {
      border: 1px solid #27272a;
      background-color: #18181b;
      padding: 3rem 2rem;
      border-radius: 12px;
      max-width: 480px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    }
    .badge {
      display: inline-block;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background-color: #3f3f46;
      color: #e4e4e7;
      margin-bottom: 1.5rem;
    }
    h1 {
      margin: 0 0 1rem 0;
      font-size: 1.75rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    p {
      color: #a1a1aa;
      font-size: 0.95rem;
      line-height: 1.5;
      margin: 0 0 2rem 0;
    }
    .footer {
      font-size: 0.8rem;
      color: #52525b;
      border-top: 1px solid #27272a;
      padding-top: 1.5rem;
    }
    .accent {
      color: #10b981;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="badge">Offline</div>
    <h1>Website Suspended</h1>
    <p>This preview site is currently <span class="accent">Stopped</span> by the webmaster. To view this site, it must be reactivated in the main hosting dashboard.</p>
    <div class="footer">
      Powered by Buff <span class="accent">One Webmaster</span>
    </div>
  </div>
</body>
</html>
`, 'utf8');

fs.writeFileSync(path.join(TEMPLATES_DIR, 'not-found.html'), `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Site Not Found | Buff One Webmaster</title>
  <style>
    body {
      background-color: #09090b;
      color: #f4f4f5;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      margin: 0;
      text-align: center;
    }
    .container {
      border: 1px solid #27272a;
      background-color: #18181b;
      padding: 3rem 2rem;
      border-radius: 12px;
      max-width: 480px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    }
    .badge {
      display: inline-block;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      background-color: #7f1d1d;
      color: #fca5a5;
      margin-bottom: 1.5rem;
    }
    h1 {
      margin: 0 0 1rem 0;
      font-size: 1.75rem;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    p {
      color: #a1a1aa;
      font-size: 0.95rem;
      line-height: 1.5;
      margin: 0 0 2rem 0;
    }
    .footer {
      font-size: 0.8rem;
      color: #52525b;
      border-top: 1px solid #27272a;
      padding-top: 1.5rem;
    }
    .accent {
      color: #ef4444;
      font-weight: 600;
    }
    .brand {
      color: #10b981;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="badge">404 Error</div>
    <h1>Site Not Found</h1>
    <p>The site you are trying to access does not exist on this webmaster. Double-check your URL parameter or contact the system administrator.</p>
    <div class="footer">
      Powered by Buff <span class="brand">One Webmaster</span>
    </div>
  </div>
</body>
</html>
`, 'utf8');

// ---------------------------------------------------------
// DASHBOARD STATIC CLIENT SERVING
// ---------------------------------------------------------
// Referrer-based asset re-routing for hosted sites with absolute paths
app.use((req, res, next) => {
  const referer = req.headers.referer || '';
  const match = referer.match(/\/sites\/([^/]+)/);
  
  if (match) {
    const siteId = match[1];
    
    // Check if the request is not already prefixed with /sites/ or /api/
    if (!req.path.startsWith('/sites/') && !req.path.startsWith('/api/')) {
      try {
        const sitePath = safeJoin(SITES_DIR, siteId);
        
        // Determine if this is a Vite site (and thus serves from dist) or static site
        const isVite = fs.existsSync(path.join(sitePath, 'package.json'));
        const servePath = isVite ? path.join(sitePath, 'dist') : sitePath;
        const filePath = safeJoin(servePath, req.path);
        
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          console.log(`[Referer Redirect] Re-routing absolute asset request "${req.path}" to site "${siteId}"`);
          return res.sendFile(filePath);
        }
      } catch (err) {
        // Safe check failed or folder deleted
      }
    }
  }
  next();
});

// In production, the backend container will serve the built React UI
const CLIENT_BUILD_PATH = path.join(__dirname, 'public');
app.use(express.static(CLIENT_BUILD_PATH));

// For SPA routing, serve index.html for any unhandled routes
app.get('*', (req, res) => {
  // If it's a static site request that didn't match the route correctly, don't serve the react index
  if (req.path.startsWith('/sites/')) {
    return res.status(404).sendFile(path.join(__dirname, 'templates', 'not-found.html'));
  }

  const clientIndex = path.join(CLIENT_BUILD_PATH, 'index.html');
  if (fs.existsSync(clientIndex)) {
    res.sendFile(clientIndex);
  } else {
    // Friendly fallback if React frontend hasn't been built inside server/public yet
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Buff One Webmaster - Starting Up</title>
        <style>
          body { background: #09090b; color: #a1a1aa; font-family: monospace; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
          h1 { color: #10b981; margin-bottom: 0.5rem; font-weight: normal; }
          p { margin-top: 0; max-width: 450px; text-align: center; line-height: 1.5; }
        </style>
      </head>
      <body>
        <h1>Buff One Webmaster</h1>
        <p>The backend hosting API is up and running on port ${PORT}! Built React client files have not yet been copied to 'server/public'. Build the client dashboard to activate the full interface.</p>
      </body>
      </html>
    `);
  }
});

// Start Server
app.listen(PORT, async () => {
  console.log(`====================================================`);
  console.log(`🚀 Buff One Webmaster Engine active on port ${PORT}`);
  console.log(`📁 Local Sites Directory: ${SITES_DIR}`);
  console.log(`🔒 Authentication users: ${Object.keys(USERS).join(', ')}`);
  
  // Repair any existing uploads (flatten directories if they are nested)
  try {
    const metadata = await getMetadata();
    for (const site of metadata.sites) {
      const sitePath = safeJoin(SITES_DIR, site.id);
      if (fs.existsSync(sitePath)) {
        flattenDirectoryIfNeeded(sitePath);
      }
    }
  } catch (err) {
    console.error('Error repairing existing uploads on startup:', err);
  }
  
  console.log(`====================================================`);
});
