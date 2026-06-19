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
app.use(express.urlencoded({ extended: true }));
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

// Configure site password protection
app.post('/api/sites/:siteId/password', authenticateToken, async (req, res) => {
  const { siteId } = req.params;
  const { passwordProtected, sitePassword } = req.body;

  const metadata = await getMetadata();
  const siteIndex = metadata.sites.findIndex(s => s.id === siteId);

  if (siteIndex === -1) {
    return res.status(404).json({ error: 'Site not found' });
  }

  metadata.sites[siteIndex].passwordProtected = !!passwordProtected;
  if (passwordProtected && sitePassword) {
    metadata.sites[siteIndex].sitePassword = sitePassword;
  }
  await saveMetadata(metadata);

  res.json({ message: 'Access control updated successfully', site: metadata.sites[siteIndex] });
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

  // Intercept for password protection check
  if (site.passwordProtected) {
    // 1. Handle verify-password form submission
    if (req.path === '/verify-password' && req.method === 'POST') {
      const { password } = req.body;
      if (password === site.sitePassword) {
        const hash = crypto.createHmac('sha256', JWT_SECRET).update(site.sitePassword).digest('hex');
        res.cookie('site_auth_' + siteId, hash, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 24 * 60 * 60 * 1000 // 1 day
        });
        return res.redirect(`/sites/${siteId}/`);
      } else {
        return res.redirect(`/sites/${siteId}/?error=1`);
      }
    }

    // 2. Validate session cookie
    const expectedHash = crypto.createHmac('sha256', JWT_SECRET).update(site.sitePassword).digest('hex');
    const authCookie = req.cookies['site_auth_' + siteId];

    if (authCookie !== expectedHash) {
      const isHtmlRequest = req.path === '/' || req.path === '/index.html' || (req.headers.accept && req.headers.accept.includes('text/html'));
      if (isHtmlRequest) {
        return res.sendFile(path.join(__dirname, 'templates', 'password.html'));
      } else {
        return res.status(401).json({ error: 'Unauthorized. Page is password protected.' });
      }
    }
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

fs.writeFileSync(path.join(TEMPLATES_DIR, 'password.html'), `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Protected Preview | Buff One Webmaster</title>
  
  <!-- Font import -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">

  <style>
    :root {
      --color-obsidian: #070709;
      --color-blue: #0066FF;
      --color-text-main: #FFFFFF;
      --color-text-sub: #A1A1AA;
      --color-text-grey: #52525B;
    }

    body {
      background-color: var(--color-obsidian);
      color: #F3F3F5;
      font-family: "Inter", system-ui, -apple-system, sans-serif;
      margin: 0;
      padding: 1rem;
      min-height: calc(100vh - 2rem);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow-x: hidden;
      position: relative;
    }

    @media (min-width: 768px) {
      body {
        padding: 2rem;
        min-height: calc(100vh - 4rem);
      }
    }

    /* Continuous CSS keyframes */
    @keyframes float-wave-1 {
      0%, 100% { transform: translateY(0px) scaleY(1) rotate(0deg); }
      50% { transform: translateY(-20px) scaleY(1.1) rotate(1deg); }
    }
    @keyframes float-wave-2 {
      0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
      50% { transform: translateY(15px) rotate(-1.5deg) scale(0.98); }
    }
    @keyframes float-wave-3 {
      0%, 100% { transform: translateY(0px) scaleX(1); }
      50% { transform: translateY(-10px) scaleX(1.05) rotate(0.5deg); }
    }
    @keyframes pulse-glow {
      0%, 100% { opacity: 0.35; transform: scale(1) translate(0px, 0px); }
      50% { opacity: 0.6; transform: scale(1.15) translate(15px, -15px); }
    }

    /* Grid Overlay */
    .grid-overlay {
      position: absolute;
      inset: 0;
      background-image: 
        linear-gradient(rgba(255, 255, 255, 0.008) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.008) 1px, transparent 1px);
      background-size: 45px 40px;
      pointer-events: none;
      z-index: 1;
    }

    .grain-overlay {
      position: absolute;
      inset: 0;
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E");
      opacity: 0.035;
      pointer-events: none;
      mix-blend-mode: overlay;
      z-index: 1;
    }

    /* Header */
    header {
      width: 100%;
      max-width: 1200px;
      margin: 0 auto;
      height: 48px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      z-index: 20;
      position: relative;
    }

    .header-logo {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }

    .logo-badge {
      height: 16px;
      width: 16px;
      border-radius: 50%;
      background-color: var(--color-blue);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      color: #FFFFFF;
    }

    .header-nav {
      display: none;
      align-items: center;
      gap: 32px;
      font-size: 11px;
      color: #52525B;
      font-weight: 500;
    }

    @media (min-width: 1024px) {
      .header-nav {
        display: flex;
      }
    }

    /* Main Container */
    main {
      width: 100%;
      max-width: 1200px;
      margin: auto auto;
      padding: 1.5rem 0;
      display: grid;
      grid-template-cols: 1fr;
      gap: 2rem;
      align-items: center;
      z-index: 10;
      position: relative;
    }

    @media (min-width: 1024px) {
      main {
        grid-template-cols: repeat(12, minmax(0, 1fr));
        gap: 3rem;
      }
    }

    /* Left Showcase Card */
    .showcase-card {
      position: relative;
      overflow: hidden;
      border-radius: 1.75rem;
      padding: 2rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 480px;
      background: linear-gradient(135deg, #0c051e 0%, #050414 50%, #04092b 100%);
      border: 1px solid rgba(255, 255, 255, 0.04);
      box-shadow: 0 24px 50px rgba(0, 0, 0, 0.8), inset 0 1px 1px rgba(255, 255, 255, 0.02);
    }

    @media (min-width: 768px) {
      .showcase-card {
        padding: 3rem;
      }
    }

    @media (min-width: 1024px) {
      .showcase-card {
        grid-column: span 7 / span 7;
        min-height: 580px;
        padding: 4rem;
      }
    }

    .ambient-glow {
      position: absolute;
      top: -25%;
      left: -25%;
      width: 150%;
      height: 150%;
      background: radial-gradient(circle at center, rgba(0, 102, 255, 0.12) 0%, rgba(147, 51, 234, 0.03) 40%, transparent 70%);
      pointer-events: none;
      z-index: 1;
      animation: pulse-glow 15s infinite ease-in-out;
    }

    /* SVG Waves */
    .waves-container {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 2;
      overflow: hidden;
    }

    .waves-container svg {
      width: 100%;
      height: 100%;
    }

    .wave-1 {
      animation: float-wave-1 12s infinite ease-in-out;
      transform-origin: center;
    }

    .wave-2 {
      animation: float-wave-2 16s infinite ease-in-out;
      transform-origin: center;
      opacity: 0.6;
    }

    .wave-3 {
      animation: float-wave-3 10s infinite ease-in-out;
      transform-origin: center;
      opacity: 0.45;
    }

    .badge-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background-color: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.04);
      border-radius: 9999px;
      padding: 0.35rem 0.9rem;
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.18em;
      color: #A1A1AA;
      z-index: 10;
      position: relative;
      align-self: flex-start;
    }

    .badge-pill-dot {
      height: 6px;
      width: 6px;
      border-radius: 50%;
      background-color: var(--color-blue);
      box-shadow: 0 0 10px rgba(0, 102, 255, 0.8);
    }

    .showcase-content {
      z-index: 10;
      text-align: center;
      margin: auto 0;
      position: relative;
    }

    .showcase-content h1 {
      font-family: "Syne", system-ui, sans-serif;
      font-weight: 800;
      font-size: 28px;
      line-height: 1.1;
      letter-spacing: -0.03em;
      color: #ffffff;
      margin: 0 0 1rem 0;
    }

    @media (min-width: 768px) {
      .showcase-content h1 {
        font-size: 38px;
      }
    }

    .showcase-content p {
      color: #A1A1AA;
      font-size: 13px;
      line-height: 1.6;
      max-w: 420px;
      margin: 0 auto 2.5rem auto;
    }

    .features-grid {
      display: grid;
      grid-template-cols: 1fr;
      gap: 1.5rem;
      max-width: 500px;
      margin: 0 auto;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
      padding-top: 2rem;
    }

    @media (min-width: 576px) {
      .features-grid {
        grid-template-cols: repeat(3, 1fr);
        gap: 1.5rem;
      }
    }

    .feature-item {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .feature-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--color-blue);
    }

    .feature-desc {
      font-size: 11px;
      color: #A1A1AA;
      margin: 0;
    }

    .carousel-controls {
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 10;
      position: relative;
      margin-top: auto;
    }

    .carousel-btn {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background-color: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.05);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #A1A1AA;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .carousel-btn:hover {
      background-color: rgba(255, 255, 255, 0.07);
      color: #ffffff;
    }

    .carousel-counter {
      font-size: 10px;
      letter-spacing: 0.2em;
      color: #52525B;
      font-weight: 600;
    }

    /* Right Column (Form Panel) */
    .form-column {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: stretch;
      padding: 1rem 0;
    }

    @media (min-width: 1024px) {
      .form-column {
        grid-column: span 5 / span 5;
        padding: 1rem 2rem;
      }
    }

    .form-header {
      margin-bottom: 2rem;
    }

    .form-header h2 {
      font-family: "Syne", system-ui, sans-serif;
      font-weight: 800;
      font-size: 28px;
      letter-spacing: -0.03em;
      color: #ffffff;
      margin: 0 0 0.5rem 0;
    }

    .form-header p {
      font-size: 12px;
      color: #52525B;
      margin: 0;
    }

    .form-header .link {
      color: #E2E2E7;
      text-decoration: underline;
      cursor: pointer;
    }

    .social-logins {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-bottom: 1.5rem;
    }

    .social-btn {
      height: 48px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 12px;
      letter-spacing: 0.05em;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      cursor: pointer;
      box-sizing: border-box;
      transition: all 0.3s ease;
    }

    .social-btn-google {
      background-color: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.06);
      color: #E2E2E7;
    }

    .social-btn-google:hover {
      background-color: rgba(255, 255, 255, 0.04);
    }

    .social-btn-github {
      background-color: #FFFFFF;
      border: none;
      color: #070709;
    }

    .social-btn-github:hover {
      background-color: #E2E2E7;
    }

    .divider {
      display: flex;
      align-items: center;
      margin: 1.25rem 0;
    }

    .divider-line {
      flex-grow: 1;
      height: 1px;
      background-color: rgba(255, 255, 255, 0.05);
    }

    .divider-text {
      font-size: 9px;
      font-weight: 700;
      color: #52525B;
      letter-spacing: 0.2em;
      padding: 0 1rem;
      text-transform: uppercase;
    }

    .form-group {
      margin-bottom: 1.25rem;
    }

    .form-group label {
      display: block;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #52525B;
      margin-bottom: 0.5rem;
    }

    input[type="password"] {
      width: 100%;
      box-sizing: border-box;
      background-color: rgba(12, 12, 15, 0.8);
      border: 1px solid rgba(255, 255, 255, 0.04);
      font-family: "Inter", sans-serif;
      font-size: 14px;
      color: #ffffff;
      padding: 0.9rem 1.1rem;
      border-radius: 8px;
      outline: none;
      transition: all 0.2s ease;
      text-align: center;
      letter-spacing: 0.35em;
    }

    input[type="password"]::placeholder {
      letter-spacing: 0.05em;
      color: #3f3f46;
    }

    input[type="password"]:focus {
      border-color: rgba(0, 102, 255, 0.35);
      background-color: #08080b;
      box-shadow: 0 0 15px rgba(0, 102, 255, 0.04);
    }

    .submit-container {
      position: relative;
      margin-top: 1.5rem;
    }

    .badge-overlap {
      position: absolute;
      top: -6px;
      right: 24px;
      z-index: 20;
      pointer-events: none;
    }

    .badge-overlap-pill {
      background-color: var(--color-blue);
      color: #ffffff;
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      padding: 0.2rem 0.5rem;
      border-radius: 9999px;
      box-shadow: 0 2px 8px rgba(0, 102, 255, 0.4);
    }

    button[type="submit"] {
      width: 100%;
      height: 48px;
      background-color: #FFFFFF;
      color: #070709;
      border: none;
      border-radius: 8px;
      font-family: "Inter", sans-serif;
      font-weight: 700;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      cursor: pointer;
      transition: all 0.3s ease;
    }

    button[type="submit"]:hover {
      background-color: #E2E2E7;
    }

    button[type="submit"]:active {
      transform: scale(0.98);
    }

    .error-box {
      display: none;
      padding: 0.85rem;
      border-radius: 8px;
      background-color: rgba(127, 29, 29, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.15);
      color: #F87171;
      font-size: 11px;
      margin-bottom: 1.25rem;
      text-align: center;
      line-height: 1.4;
    }

    .forgot-link {
      margin-top: 2rem;
      text-align: center;
    }

    .forgot-link span {
      font-size: 10px;
      color: #52525B;
      font-weight: 500;
      letter-spacing: 0.05em;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .forgot-link span:hover {
      color: #A1A1AA;
    }

    /* Footer */
    footer {
      width: 100%;
      max-width: 1200px;
      margin: 0 auto;
      height: 32px;
      display: flex;
      justify-content: center;
      align-items: center;
      border-top: 1px solid rgba(255, 255, 255, 0.03);
      padding-top: 1rem;
      z-index: 20;
      position: relative;
    }

    footer span {
      font-size: 9px;
      color: #52525B;
      letter-spacing: 0.2em;
      text-transform: uppercase;
    }

    footer .accent {
      color: var(--color-blue);
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="grid-overlay"></div>

  <!-- Global Header -->
  <header>
    <div class="header-logo">
      <div class="logo-badge">o1</div>
      <span>Buff. Self-hosted hosting</span>
    </div>
    <div class="header-nav">
      <span>Buff.cloud</span>
      <span>Vite Alternative</span>
      <span>Netlify Alternative</span>
      <span>Self-hosted Webmaster</span>
    </div>
  </header>

  <!-- Main Grid Content -->
  <main>
    
    <!-- Left Column: Showcase Card -->
    <div class="showcase-card">
      <div class="grain-overlay"></div>
      <div class="ambient-glow"></div>

      <!-- Waves animations -->
      <div class="waves-container">
        <svg viewBox="0 0 600 600" preserveAspectRatio="none">
          <defs>
            <linearGradient id="wave-neon-blue" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(0, 102, 255, 0)" />
              <stop offset="25%" stop-color="rgba(0, 180, 255, 0.85)" />
              <stop offset="75%" stop-color="rgba(0, 102, 255, 0.85)" />
              <stop offset="100%" stop-color="rgba(0, 80, 255, 0)" />
            </linearGradient>
            <linearGradient id="wave-neon-purple" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="rgba(147, 51, 234, 0)" />
              <stop offset="50%" stop-color="rgba(168, 85, 247, 0.45)" />
              <stop offset="100%" stop-color="rgba(147, 51, 234, 0)" />
            </linearGradient>
            <filter id="neon-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path class="wave-1" d="M-50 300 C150 120, 200 480, 350 300 C450 180, 500 420, 650 300" stroke="url(#wave-neon-blue)" stroke-width="2.5" fill="none" filter="url(#neon-glow)" />
          <path class="wave-2" d="M-50 330 C120 450, 280 210, 380 350 C480 470, 520 210, 650 330" stroke="url(#wave-neon-purple)" stroke-width="1.5" fill="none" />
          <path class="wave-3" d="M-50 270 C180 380, 220 180, 320 320 C420 440, 480 150, 650 270" stroke="url(#wave-neon-blue)" stroke-width="1" stroke-dasharray="6 6" fill="none" />
        </svg>
      </div>

      <!-- Badge -->
      <div class="badge-pill">
        <div class="badge-pill-dot"></div>
        <span>Protected Preview</span>
      </div>

      <!-- Center Copy -->
      <div class="showcase-content">
        <h1>Best self-hosted alternative</h1>
        <p>Vercel too restricted, Netlify too slow, Cpanel too old and boring. Compile, deploy, and configure Web projects locally.</p>
        
        <!-- Feature Ads -->
        <div class="features-grid">
          <div class="feature-item">
            <span class="feature-title">Compile</span>
            <p class="feature-desc">Zero-Config Vite & static compilers</p>
          </div>
          <div class="feature-item">
            <span class="feature-title">Secure</span>
            <p class="feature-desc">Passphrase-protected preview gates</p>
          </div>
          <div class="feature-item">
            <span class="feature-title">Edit</span>
            <p class="feature-desc">Universal browser live source IDE</p>
          </div>
        </div>
      </div>

      <!-- Bottom controls slider mockup -->
      <div class="carousel-controls">
        <button class="carousel-btn">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 19l-7-7 7-7"/></svg>
        </button>
        <span class="carousel-counter">01 / 03</span>
        <button class="carousel-btn">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 5l7 7-7 7"/></svg>
        </button>
      </div>
    </div>

    <!-- Right Column: Form Panel -->
    <div class="form-column">
      <div class="form-header">
        <h2>Protected Preview</h2>
        <p>This deployment is private. Enter your access passphrase to view the live build.</p>
      </div>

      <!-- Social Logins (Mocks matching Admin Login) -->
      <div class="social-logins">
        <button type="button" onclick="alert('Access to private builds is secured via security passphrase gates only.')" class="social-btn social-btn-google">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12.24 10.285V13.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.578-7.859-8s3.53-8 7.859-8c2.46 0 3.927 1.019 4.87 1.91l2.42-2.324C17.96 1.196 15.358 0 12.24 0 5.58 0 0 5.37 0 12s5.58 12 12.24 12c6.96 0 11.57-4.83 11.57-11.77 0-.79-.085-1.39-.187-1.945H12.24z"/></svg>
          Sign in with Google
        </button>
        <button type="button" onclick="alert('Access to private builds is secured via security passphrase gates only.')" class="social-btn social-btn-github">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.518-1.295.962-1.594-2.665-.303-5.467-1.332-5.467-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
          Sign in with Github
        </button>
      </div>

      <!-- Divider -->
      <div class="divider">
        <div class="divider-line"></div>
        <span class="divider-text">OR</span>
        <div class="divider-line"></div>
      </div>

      <!-- Error box -->
      <div class="error-box" id="errorBox">
        Authentication failed. Please verify your security passphrase and try again.
      </div>

      <!-- Credentials Form -->
      <form method="POST" action="verify-password">
        <div class="form-group">
          <label>Passphrase</label>
          <input type="password" name="password" placeholder="••••••••" required autocomplete="current-password" autofocus>
        </div>

        <div class="submit-container">
          <!-- Overlapping Pill Badge ("Used last time") -->
          <div class="badge-overlap">
            <span class="badge-overlap-pill">Used last time</span>
          </div>
          <button type="submit">Verify Gateway</button>
        </div>
      </form>

      <!-- Forgot Link Mock -->
      <div class="forgot-link">
        <span onclick="alert('Gateway passphrases are configured in your console dashboard. Contact the site owner to reset.')">Reset gateway passphrase?</span>
      </div>
    </div>
  </main>

  <!-- Global Footer -->
  <footer>
    <span>Powered by Buff <span class="accent">One Webmaster</span></span>
  </footer>

  <script>
    if (window.location.search.includes('error=1')) {
      document.getElementById('errorBox').style.display = 'block';
    }
  </script>
</body>
</html>`, 'utf8');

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
