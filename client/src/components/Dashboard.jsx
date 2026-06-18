import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, 
  Trash, 
  Play, 
  Stop, 
  Terminal, 
  FolderOpen, 
  Globe, 
  CloudArrowUp, 
  FileZip, 
  Warning, 
  CircleNotch,
  ArrowSquareOut
} from '@phosphor-icons/react';

export default function Dashboard({ onOpenEditor }) {
  const [sites, setSites] = useState([]);
  const [loadingSites, setLoadingSites] = useState(true);
  
  // Create site form state
  const [newSiteName, setNewSiteName] = useState('');
  const [uploadType, setUploadType] = useState('zip'); // 'zip' or 'folder'
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [selectedFolderFiles, setSelectedFolderFiles] = useState([]);
  const [selectedZipFile, setSelectedZipFile] = useState(null);

  // Selected site for live build log terminal
  const [activeLogSiteId, setActiveLogSiteId] = useState(null);
  const [activeLogSiteName, setActiveLogSiteName] = useState('');
  const [buildLogs, setBuildLogs] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);

  // File Inputs
  const zipInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const terminalBottomRef = useRef(null);

  const handleZipChange = (e) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (file) {
      setSelectedZipFile(file);
      if (!newSiteName) {
        const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        const formatted = baseName
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, c => c.toUpperCase());
        setNewSiteName(formatted);
      }
    } else {
      setSelectedZipFile(null);
    }
  };

  const handleFolderChange = (e) => {
    setUploadError('');
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length > 0) {
      const filtered = rawFiles.filter(file => {
        const path = file.webkitRelativePath || file.name;
        const parts = path.toLowerCase().split(/[/\\]/);
        return !parts.some(part => 
          part === 'node_modules' || 
          part === '.git' || 
          part === 'dist' || 
          part === 'build' ||
          part === '.vite' || 
          part === '.next' ||
          part === 'package-lock.json' ||
          part === '.ds_store'
        );
      });

      setSelectedFolderFiles(filtered);

      if (!newSiteName) {
        const firstFile = rawFiles[0];
        const path = firstFile.webkitRelativePath || '';
        const rootDir = path.split(/[/\\]/)[0];
        if (rootDir) {
          const formatted = rootDir
            .replace(/[-_]/g, ' ')
            .replace(/\b\w/g, c => c.toUpperCase());
          setNewSiteName(formatted);
        }
      }
    } else {
      setSelectedFolderFiles([]);
    }
  };

  // Poll for site metadata & logs
  useEffect(() => {
    fetchSites();
    const interval = setInterval(fetchSites, 4000);
    return () => clearInterval(interval);
  }, []);

  const buildingSiteId = sites.find(s => s.buildStatus === 'Building')?.id;
  const targetSiteId = activeLogSiteId || buildingSiteId;

  // Poll build logs if a site is building or terminal is focused on building site
  useEffect(() => {
    if (!targetSiteId) return;

    const fetchLogs = async () => {
      try {
        const response = await fetch(`/api/sites/${targetSiteId}/build-logs`);
        if (response.ok) {
          const data = await response.json();
          setBuildLogs(data.logs);
          setIsBuilding(data.isBuilding);
          
          // Auto scroll terminal
          if (terminalBottomRef.current) {
            terminalBottomRef.current.scrollIntoView({ behavior: 'smooth' });
          }
        }
      } catch (err) {
        console.error('Error fetching logs:', err);
      }
    };

    fetchLogs();
    const logInterval = setInterval(fetchLogs, 1500);
    return () => clearInterval(logInterval);
  }, [activeLogSiteId, buildingSiteId]);

  const fetchSites = async () => {
    try {
      const response = await fetch('/api/sites');
      if (response.ok) {
        const data = await response.json();
        setSites(data);

        // Auto-focus log site if one is newly building
        const buildingSite = data.find(s => s.buildStatus === 'Building');
        if (buildingSite && buildingSite.id !== activeLogSiteId) {
          setActiveLogSiteId(buildingSite.id);
          setActiveLogSiteName(buildingSite.name);
        }
      }
    } catch (err) {
      console.error('Failed to load websites:', err);
    } finally {
      setLoadingSites(false);
    }
  };

  const handleToggleStatus = async (site, currentStatus) => {
    const nextStatus = currentStatus === 'Started' ? 'Stopped' : 'Started';
    try {
      const response = await fetch(`/api/sites/${site.id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      if (response.ok) {
        fetchSites();
      }
    } catch (err) {
      console.error('Toggle failed:', err);
    }
  };

  const handleDeleteSite = async (siteId, siteName) => {
    if (!confirm(`Are you absolutely sure you want to completely delete "${siteName}"? This action is irreversible.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/sites/${siteId}`, { method: 'DELETE' });
      if (response.ok) {
        if (activeLogSiteId === siteId) {
          setActiveLogSiteId(null);
          setBuildLogs('');
        }
        fetchSites();
      } else {
        alert('Failed to delete the website.');
      }
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleTriggerBuild = async (siteId, siteName) => {
    try {
      const response = await fetch(`/api/sites/${siteId}/build`, { method: 'POST' });
      if (response.ok) {
        setActiveLogSiteId(siteId);
        setActiveLogSiteName(siteName);
        fetchSites();
      }
    } catch (err) {
      console.error('Build trigger failed:', err);
    }
  };

  const handleUploadZip = async (e) => {
    e.preventDefault();
    const file = selectedZipFile || zipInputRef.current?.files[0];
    if (!newSiteName || !file) {
      setUploadError('Please provide a site name and select a ZIP archive.');
      return;
    }

    setUploadError('');
    setIsUploading(true);
    setUploadProgress('Uploading files & extracting build...');

    const formData = new FormData();
    formData.append('siteName', newSiteName);
    formData.append('zipFile', file);

    try {
      const response = await fetch('/api/sites/upload-zip', {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        setNewSiteName('');
        setSelectedZipFile(null);
        if (zipInputRef.current) zipInputRef.current.value = '';
        fetchSites();

        if (data.site.type === 'vite') {
          setActiveLogSiteId(data.site.id);
          setActiveLogSiteName(data.site.name);
        }
      } else {
        const errorData = await response.json();
        setUploadError(errorData.error || 'Failed to upload website ZIP.');
      }
    } catch (err) {
      setUploadError('Network error. Failed to transfer files.');
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleUploadFolder = async (e) => {
    e.preventDefault();
    const files = selectedFolderFiles;
    if (!newSiteName || !files || files.length === 0) {
      setUploadError('Please provide a site name and select a website folder.');
      return;
    }

    setUploadError('');
    setIsUploading(true);
    setUploadProgress(`Bundling and transferring ${files.length} files...`);

    const formData = new FormData();
    formData.append('siteName', newSiteName);

    // Capture files and relative paths
    const relativePaths = [];
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
      relativePaths.push(files[i].webkitRelativePath || files[i].name);
    }
    formData.append('relativePaths', JSON.stringify(relativePaths));

    try {
      const response = await fetch('/api/sites/upload-folder', {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const data = await response.json();
        setNewSiteName('');
        setSelectedFolderFiles([]);
        if (folderInputRef.current) folderInputRef.current.value = '';
        fetchSites();

        if (data.site.type === 'vite') {
          setActiveLogSiteId(data.site.id);
          setActiveLogSiteName(data.site.name);
        }
      } else {
        const errorData = await response.json();
        setUploadError(errorData.error || 'Failed to upload folder directory.');
      }
    } catch (err) {
      setUploadError('Network error. Failed to transfer folder.');
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }
  };

  const handleMouseMove = (e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mouse-x', `${x}px`);
    card.style.setProperty('--mouse-y', `${y}px`);
  };

  const isAnySiteBuilding = isBuilding || sites.some(s => s.buildStatus === 'Building');
  const buildingSiteName = activeLogSiteName || sites.find(s => s.buildStatus === 'Building')?.name || 'Website';

  const getLatestLogLine = () => {
    if (!buildLogs) return 'Initializing compilation environment...';
    const lines = buildLogs.trim().split('\n').filter(Boolean);
    if (lines.length === 0) return 'Spawning builder process...';
    return lines[lines.length - 1] || 'Running compilation...';
  };

  return (
    <div className="space-y-8 flex-1 flex flex-col relative z-10 animate-fade-in">
      
      {/* Upper Grid (Main Bento System) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1 items-start">
        
        {/* Site List Bento Cell (Col 7/12) */}
        <div 
          onMouseMove={handleMouseMove}
          className="lg:col-span-7 spotlight-card p-6 md:p-8 flex flex-col h-full min-h-[500px]"
        >
          <div className="flex items-center justify-between border-b border-white/5 pb-5 mb-5 relative z-10">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white flex items-center gap-2">
                <Globe size={20} className="text-brand-neon" />
                Hosted Sites
              </h2>
              <p className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase mt-1">
                Static bundles and Vite preview trees
              </p>
            </div>
            <span className="text-[10px] font-mono bg-zinc-900 border border-white/5 rounded-full px-3 py-1 text-zinc-400">
              Active: {sites.filter(s => s.status === 'Started').length}/{sites.length}
            </span>
          </div>

          {loadingSites ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 relative z-10">
              <CircleNotch size={32} className="text-brand-neon animate-spin" />
              <span className="text-[10px] font-mono text-zinc-500 mt-4 uppercase tracking-widest">Scanning hosted databases...</span>
            </div>
          ) : sites.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-20 border border-dashed border-white/5 rounded-2xl bg-zinc-900/10 p-6 relative z-10">
              <FolderOpen size={48} className="text-zinc-700 mb-4" />
              <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">No Hosted Sites Found</h3>
              <p className="text-xs text-zinc-500 mt-2 max-w-[34ch] leading-relaxed">
                Use the quick launch uploader panel on the right to deploy your first static HTML folder or Vite project directory.
              </p>
            </div>
          ) : (
            <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1 relative z-10">
              {sites.map((site) => (
                <div 
                  key={site.id} 
                  className="bg-[#111115]/60 hover:bg-[#15151b]/80 border border-white/5 hover:border-brand-neon/10 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-all duration-300"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="mt-2 shrink-0">
                      {site.status === 'Started' ? (
                        <div className="h-2.5 w-2.5 rounded-full bg-brand-neon pulse-neon-indicator" title="Site Online"></div>
                      ) : (
                        <div className="h-2.5 w-2.5 rounded-full bg-zinc-700" title="Site Offline"></div>
                      )}
                    </div>
                    
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-white tracking-tight">{site.name}</h4>
                        <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          site.type === 'vite' 
                            ? 'bg-brand-neon/10 border border-brand-neon/20 text-brand-neon' 
                            : 'bg-zinc-800 border border-white/5 text-zinc-400'
                        }`}>
                          {site.type}
                        </span>

                        {site.type === 'vite' && (
                          <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            site.buildStatus === 'Building'
                              ? 'bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 animate-pulse'
                              : site.buildStatus === 'Error'
                              ? 'bg-red-500/10 border border-red-500/20 text-red-400'
                              : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                          }`}>
                            Build: {site.buildStatus}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[10px] text-zinc-500 font-mono mt-1.5 flex-wrap">
                        <span>ID: {site.id}</span>
                        <span>•</span>
                        <span>Created: {new Date(site.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center gap-2 self-end md:self-center">
                    {/* Public Live Link */}
                    {site.status === 'Started' ? (
                      <a
                        href={`/sites/${site.id}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-brand-neon/10 hover:bg-brand-neon/20 text-brand-neon border border-brand-neon/20 rounded-full px-3.5 py-2 transition-all cursor-pointer"
                      >
                        <ArrowSquareOut size={13} weight="bold" />
                        Preview
                      </a>
                    ) : (
                      <button
                        disabled
                        className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-zinc-900 border border-white/5 text-zinc-600 rounded-full px-3.5 py-2 cursor-not-allowed"
                      >
                        <ArrowSquareOut size={13} />
                        Offline
                      </button>
                    )}

                    {/* Editor Trigger */}
                    <button
                      onClick={() => onOpenEditor(site)}
                      className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-zinc-900 hover:bg-zinc-850 border border-white/5 hover:border-white/10 text-zinc-300 rounded-full px-3.5 py-2 transition-all cursor-pointer"
                    >
                      <FolderOpen size={13} />
                      IDE
                    </button>

                    {/* Build Button for Vite */}
                    {site.type === 'vite' && (
                      <button
                        onClick={() => handleTriggerBuild(site.id, site.name)}
                        disabled={site.buildStatus === 'Building'}
                        title="Rebuild Vite website"
                        className={`flex items-center justify-center h-9 w-9 rounded-full border transition-all cursor-pointer active:scale-90 ${
                          site.buildStatus === 'Building'
                            ? 'bg-zinc-900 border-white/5 text-yellow-500'
                            : 'bg-zinc-900 hover:bg-zinc-850 border-white/5 hover:border-brand-neon/20 text-zinc-400 hover:text-brand-neon'
                        }`}
                      >
                        <Terminal size={14} />
                      </button>
                    )}

                    {/* Status Power Toggle */}
                    <button
                      onClick={() => handleToggleStatus(site, site.status)}
                      title={site.status === 'Started' ? 'Stop hosting site' : 'Start hosting site'}
                      className={`flex items-center justify-center h-9 w-9 rounded-full border transition-all cursor-pointer active:scale-90 ${
                        site.status === 'Started'
                          ? 'bg-brand-neon/10 border-brand-neon/20 text-brand-neon hover:bg-brand-neon/20'
                          : 'bg-zinc-900 hover:bg-zinc-850 border-white/5 text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {site.status === 'Started' ? <Stop size={14} weight="fill" /> : <Play size={14} weight="fill" />}
                    </button>

                    {/* Trash Delete */}
                    <button
                      onClick={() => handleDeleteSite(site.id, site.name)}
                      disabled={site.buildStatus === 'Building'}
                      title="Delete website"
                      className="flex items-center justify-center h-9 w-9 rounded-full bg-zinc-900 hover:bg-red-950/20 border border-white/5 hover:border-red-500/20 text-zinc-500 hover:text-red-400 transition-all cursor-pointer active:scale-90"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Upload Bento Cell (Col 5/12) */}
        <div 
          onMouseMove={handleMouseMove}
          className="lg:col-span-5 spotlight-card p-6 md:p-8 flex flex-col h-full"
        >
          <div className="border-b border-white/5 pb-5 mb-5 relative z-10">
            <h2 className="text-lg font-extrabold tracking-tight text-white flex items-center gap-2">
              <CloudArrowUp size={20} className="text-brand-neon" />
              Quick Deploy
            </h2>
            <p className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase mt-1">
              Build and start live host previews
            </p>
          </div>

          <form onSubmit={uploadType === 'zip' ? handleUploadZip : handleUploadFolder} className="space-y-5 flex-1 flex flex-col relative z-10">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                Website Name
              </label>
              <input
                type="text"
                value={newSiteName}
                onChange={(e) => setNewSiteName(e.target.value)}
                disabled={isUploading}
                placeholder="e.g. My Portfolio Landing"
                className="w-full bg-[#111115]/80 border border-white/5 focus:border-brand-neon/30 focus:ring-1 focus:ring-brand-neon/10 text-sm text-white rounded-xl px-3.5 py-2.5 outline-none transition-all placeholder:text-zinc-600 font-sans"
                required
              />
            </div>

            {/* Custom Tab Switcher modeled exactly after Image 2 */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
                Upload Method
              </label>
              <div className="pill-switch-container grid grid-cols-2">
                <button
                  type="button"
                  onClick={() => { 
                    setUploadType('zip'); 
                    setUploadError(''); 
                    setSelectedFolderFiles([]);
                    if (folderInputRef.current) folderInputRef.current.value = '';
                  }}
                  disabled={isUploading}
                  className={`pill-switch-btn ${uploadType === 'zip' ? 'active' : 'inactive'}`}
                >
                  THE ZIP ARCHIVE
                </button>
                <button
                  type="button"
                  onClick={() => { 
                    setUploadType('folder'); 
                    setUploadError(''); 
                    setSelectedZipFile(null);
                    if (zipInputRef.current) zipInputRef.current.value = '';
                  }}
                  disabled={isUploading}
                  className={`pill-switch-btn ${uploadType === 'folder' ? 'active' : 'inactive'}`}
                >
                  THE DIRECTORY
                </button>
              </div>
            </div>

            {/* Upload Zone */}
            <div className="flex-1 flex flex-col">
              {uploadType === 'zip' ? (
                <div 
                  onClick={() => !isUploading && zipInputRef.current?.click()}
                  className="flex-1 border border-dashed border-white/10 hover:border-brand-neon/30 bg-zinc-900/10 hover:bg-[#111115]/60 rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all min-h-[160px]"
                >
                  <input
                    type="file"
                    ref={zipInputRef}
                    onChange={handleZipChange}
                    accept=".zip"
                    className="hidden"
                    disabled={isUploading}
                  />
                  <FileZip size={36} className="text-zinc-500 mb-2.5" />
                  <span className="text-xs font-semibold text-zinc-300">
                    {selectedZipFile ? selectedZipFile.name : 'Choose static ZIP file'}
                  </span>
                  <span className="text-[9px] text-zinc-500 font-mono mt-1.5 max-w-[24ch]">
                    Drag or browse a compressed static bundle or full Vite directory.
                  </span>
                </div>
              ) : (
                <div 
                  onClick={() => !isUploading && folderInputRef.current?.click()}
                  className="flex-1 border border-dashed border-white/10 hover:border-brand-neon/30 bg-zinc-900/10 hover:bg-[#111115]/60 rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all min-h-[160px]"
                >
                  <input
                    type="file"
                    ref={folderInputRef}
                    onChange={handleFolderChange}
                    webkitdirectory="true"
                    directory=""
                    multiple
                    className="hidden"
                    disabled={isUploading}
                  />
                  <FolderOpen size={36} className="text-zinc-500 mb-2.5" />
                  <span className="text-xs font-semibold text-zinc-300 flex flex-wrap justify-center px-1">
                    {selectedFolderFiles.length > 0 
                      ? `Selected ${selectedFolderFiles.length} assets` 
                      : 'Choose source directory'}
                  </span>
                  <span className="text-[9px] text-zinc-500 font-mono mt-1.5 max-w-[24ch]">
                    Browse a local project folder directly. Node_modules are skipped.
                  </span>
                </div>
              )}
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-950/20 border border-red-900/30 text-xs text-red-400 font-mono flex items-start gap-1.5 leading-relaxed">
                <Warning size={14} className="shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {isUploading && (
              <div className="space-y-2 font-mono">
                <div className="flex items-center justify-between text-[10px] text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <CircleNotch size={12} className="animate-spin text-brand-neon" />
                    {uploadProgress}
                  </span>
                </div>
                <div className="w-full bg-[#111115] h-[3px] rounded-full overflow-hidden">
                  <div className="bg-brand-neon h-full w-[45%] animate-pulse"></div>
                </div>
              </div>
            )}

            {/* Custom moving arrow pill submit button */}
            <button
              type="submit"
              disabled={isUploading}
              className="w-full btn-pill-primary py-3.5 flex items-center justify-center font-bold text-xs uppercase tracking-widest cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus size={14} weight="bold" />
              Build & Start Host
              <span className="transform transition-transform duration-300 group-hover:translate-x-1 ml-0.5">→</span>
            </button>
          </form>

          {/* Live Build Status Tracking Widget */}
          {isAnySiteBuilding && (
            <div className="mt-5 p-4 rounded-2xl bg-[#050508] border border-white/5 space-y-3 relative z-10 animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-neon opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-neon"></span>
                  </span>
                  <span className="text-xs font-bold text-white tracking-tight">
                    Building {buildingSiteName}
                  </span>
                </div>
                <span className="text-[9px] font-bold text-brand-neon font-mono bg-brand-neon/10 border border-brand-neon/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Vite Engine
                </span>
              </div>

              {/* Shimmer progress bar */}
              <div className="space-y-1.5">
                <div className="w-full bg-[#111115] h-1 rounded-full overflow-hidden">
                  <div className="animate-progress-slide h-full w-full rounded-full" />
                </div>
                <div className="flex items-center justify-between text-[9px] text-zinc-500 font-mono uppercase tracking-wider">
                  <span>Bundling Code...</span>
                  <span>Active...</span>
                </div>
              </div>

              {/* Micro Console Screen */}
              <div className="bg-[#0b0b0e] rounded-xl p-3 border border-white/5 font-mono text-[10px] text-zinc-400 flex items-center gap-2">
                <Terminal size={14} className="text-brand-neon shrink-0 animate-pulse" />
                <span className="truncate text-zinc-300 select-all" title={getLatestLogLine()}>
                  {getLatestLogLine()}
                </span>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Terminal Build Logs Section (Bento Bottom Area) */}
      {activeLogSiteId && (
        <div 
          onMouseMove={handleMouseMove}
          className="spotlight-card p-6 md:p-8 flex flex-col relative overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4 relative z-10">
            <div className="flex items-center gap-2.5">
              <Terminal size={20} className="text-brand-neon" />
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Vite Build Output: {activeLogSiteName}</h3>
                <p className="text-[10px] text-zinc-500 mt-1 font-mono uppercase tracking-wider">Npm compilation logs and stdout streams</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {isBuilding && (
                <div className="flex items-center gap-1.5 text-xs text-yellow-500 font-mono">
                  <CircleNotch size={12} className="animate-spin text-brand-neon" />
                  <span>Compiling Assets...</span>
                </div>
              )}
              <button
                onClick={() => { setActiveLogSiteId(null); setBuildLogs(''); }}
                className="text-[10px] font-bold bg-[#111115] border border-white/5 hover:border-white/10 rounded-full px-3 py-1.5 text-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                Hide Console
              </button>
            </div>
          </div>

          {/* Terminal Console Block */}
          <div className="bg-[#050508] rounded-2xl border border-white/5 p-4 font-mono text-[11px] text-zinc-300 h-56 overflow-y-auto terminal-scroll leading-relaxed select-text shadow-inner relative z-10">
            {buildLogs ? (
              <pre className="whitespace-pre-wrap break-all pr-2">
                {buildLogs}
                {/* Scroll Anchor */}
                <div ref={terminalBottomRef} />
              </pre>
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-600 italic text-[11px]">
                Waiting for compilation stream...
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
