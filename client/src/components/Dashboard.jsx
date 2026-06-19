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
  ArrowSquareOut,
  Lock,
  LockOpen,
  Eye,
  EyeSlash,
  Gear,
  Cpu
} from '@phosphor-icons/react';

export default function Dashboard({ view = 'websites', setView, onOpenEditor }) {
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

  // Access Control states
  const [expandedSettingsSiteId, setExpandedSettingsSiteId] = useState(null);
  const [isPasswordGateEnabled, setIsPasswordGateEnabled] = useState(false);
  const [tempPassword, setTempPassword] = useState('');
  const [showSitePassword, setShowSitePassword] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [saveSettingsMessage, setSaveSettingsMessage] = useState('');
  const [saveSettingsStatus, setSaveSettingsStatus] = useState('');

  // Drag and drop states
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);

  // Selected site for live build log terminal
  const [activeLogSiteId, setActiveLogSiteId] = useState(null);
  const [activeLogSiteName, setActiveLogSiteName] = useState('');
  const [buildLogs, setBuildLogs] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);

  // File Inputs
  const zipInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const terminalBottomRef = useRef(null);

  // Global Drag and Drop event handlers
  useEffect(() => {
    const handleDragEnter = (e) => {
      e.preventDefault();
      dragCounter.current += 1;
      if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        setIsDragging(true);
      }
    };

    const handleDragLeave = (e) => {
      e.preventDefault();
      dragCounter.current -= 1;
      if (dragCounter.current === 0) {
        setIsDragging(false);
      }
    };

    const handleDragOver = (e) => {
      e.preventDefault();
    };

    const handleDrop = (e) => {
      e.preventDefault();
      dragCounter.current = 0;
      setIsDragging(false);

      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        const file = files[0];
        if (file.name.toLowerCase().endsWith('.zip')) {
          setUploadType('zip');
          setSelectedZipFile(file);
          setSelectedFolderFiles([]);
          setUploadError('');
          
          if (!newSiteName) {
            const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
            const formatted = baseName
              .replace(/[-_]/g, ' ')
              .replace(/\b\w/g, c => c.toUpperCase());
            setNewSiteName(formatted);
          }

          if (setView) {
            setView('deploy');
          }

          // Smooth scroll to Quick Deploy form after view state transitions
          setTimeout(() => {
            const formElement = document.getElementById('quick-deploy-form');
            if (formElement) {
              formElement.scrollIntoView({ behavior: 'smooth' });
            }
          }, 100);
        } else {
          setUploadError('Drag-and-Drop currently supports single .zip packages for secure server-side extraction.');
        }
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
    };
  }, [newSiteName, setView]);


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

  const handleToggleSettings = (site) => {
    if (expandedSettingsSiteId === site.id) {
      setExpandedSettingsSiteId(null);
    } else {
      setExpandedSettingsSiteId(site.id);
      setIsPasswordGateEnabled(!!site.passwordProtected);
      setTempPassword(site.sitePassword || '');
      setShowSitePassword(false);
      setSaveSettingsMessage('');
      setSaveSettingsStatus('');
    }
  };

  const handleSaveAccessControl = async (siteId) => {
    setIsSavingSettings(true);
    setSaveSettingsMessage('Encrypting gateway config...');
    setSaveSettingsStatus('');

    if (isPasswordGateEnabled && !tempPassword.trim()) {
      setSaveSettingsMessage('Passphrase cannot be empty.');
      setSaveSettingsStatus('error');
      setIsSavingSettings(false);
      return;
    }

    try {
      const response = await fetch(`/api/sites/${siteId}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passwordProtected: isPasswordGateEnabled,
          sitePassword: tempPassword
        })
      });

      if (response.ok) {
        setSaveSettingsStatus('success');
        setSaveSettingsMessage('Security gate updated successfully!');
        
        setSites(prevSites => prevSites.map(s => {
          if (s.id === siteId) {
            return {
              ...s,
              passwordProtected: isPasswordGateEnabled,
              sitePassword: tempPassword
            };
          }
          return s;
        }));

        setTimeout(() => {
          setExpandedSettingsSiteId(null);
        }, 1500);
      } else {
        const err = await response.json();
        setSaveSettingsStatus('error');
        setSaveSettingsMessage(err.error || 'Failed to apply security lock.');
      }
    } catch (err) {
      setSaveSettingsStatus('error');
      setSaveSettingsMessage('Network offline. Failed to apply settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const getStatusIndicator = (site) => {
    if (site.type === 'vite' && site.buildStatus === 'Building') {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 font-mono text-[9px] font-extrabold uppercase tracking-wider animate-pulse">
          <CircleNotch size={10} className="animate-spin text-yellow-400 animate-spin" />
          <span>Building</span>
        </div>
      );
    }
    if (site.type === 'vite' && site.buildStatus === 'Error') {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 font-mono text-[9px] font-extrabold uppercase tracking-wider shadow-[0_0_10px_rgba(239,68,68,0.1)]">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse"></span>
          <span>Build Error</span>
        </div>
      );
    }
    if (site.status === 'Started') {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-neon/10 border border-brand-neon/20 text-brand-neon font-mono text-[9px] font-extrabold uppercase tracking-wider shadow-[0_0_12px_rgba(212,255,0,0.15)]">
          <span className="h-1.5 w-1.5 rounded-full bg-brand-neon animate-pulse-fast"></span>
          <span>Online</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 border border-white/5 text-zinc-500 font-mono text-[9px] font-extrabold uppercase tracking-wider">
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-600"></span>
        <span>Offline</span>
      </div>
    );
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
    <div className="space-y-10 flex-1 flex flex-col relative z-10 animate-fade-in">
      
      {/* Section 1: Hosted Sites (Only shown when view === 'websites') */}
      {view === 'websites' && (
        <div className="spotlight-card p-6 md:p-8 flex flex-col w-full relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-white/5 pb-5 mb-6">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                <Globe size={22} className="text-brand-neon" />
                Hosted Websites
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                View and manage your active web deployments, static packages, and Vite project builds.
              </p>
            </div>
            <span className="text-xs font-mono bg-zinc-900 border border-white/5 rounded-full px-3 py-1.5 text-zinc-400 mt-2 sm:mt-0 self-start">
              Active: {sites.filter(s => s.status === 'Started').length}/{sites.length}
            </span>
          </div>

          {loadingSites ? (
            <div className="flex flex-col items-center justify-center py-20">
              <CircleNotch size={32} className="text-brand-neon animate-spin" />
              <span className="text-xs text-zinc-400 mt-4">Loading hosted websites...</span>
            </div>
          ) : sites.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 border border-dashed border-zinc-800 rounded-xl bg-zinc-950/20 p-6">
              <FolderOpen size={44} className="text-zinc-700 mb-4" />
              <h3 className="text-sm font-bold text-zinc-300 uppercase tracking-wider">No Hosted Sites Found</h3>
              <p className="text-xs text-zinc-500 mt-2 max-w-[34ch] leading-relaxed">
                Use the Quick Deploy navigation tab above to deploy your first static HTML folder or Vite project directory.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-5 relative z-10">
              {sites.map((site, index) => {
                const isExpanded = expandedSettingsSiteId === site.id;
                return (
                  <div 
                    key={site.id}
                    className="spotlight-card p-5 md:p-6 flex flex-col transition-all duration-300 relative overflow-hidden group w-full"
                  >
                    {/* Header Row: Identity (Left) & Metadata Columns (Right) */}
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 z-10 w-full">
                      {/* Identity Area */}
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h4 className="text-base font-bold text-white tracking-tight group-hover:text-brand-neon transition-colors duration-300">
                            {site.name}
                          </h4>
                          <span className={`text-[9px] font-mono font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${
                            site.type === 'vite' 
                              ? 'bg-brand-neon/10 border border-brand-neon/20 text-brand-neon' 
                              : 'bg-zinc-800 border border-white/5 text-zinc-400'
                          }`}>
                            {site.type}
                          </span>
                          {site.passwordProtected && (
                            <span className="flex items-center justify-center shrink-0 bg-brand-neon/10 border border-brand-neon/20 rounded-full h-5 w-5 text-brand-neon" title="Password Protection Enabled">
                              <Lock size={10} weight="bold" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-xs text-zinc-500 font-mono mt-1 flex-wrap">
                          <span>ID: {site.id}</span>
                          <span className="text-zinc-700 hidden sm:inline">•</span>
                          {site.status === 'Started' ? (
                            <a
                              href={`/sites/${site.id}/`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-brand-neon/80 hover:text-brand-neon hover:underline flex items-center gap-1 transition-all"
                            >
                              /sites/{site.id}/ <ArrowSquareOut size={11} />
                            </a>
                          ) : (
                            <span className="text-zinc-600">/sites/{site.id}/</span>
                          )}
                        </div>
                      </div>

                      {/* Smart Information Columns */}
                      <div className="flex items-center gap-8 sm:gap-12 flex-wrap lg:flex-nowrap shrink-0 lg:ml-auto">
                        {/* Status Column */}
                        <div className="flex flex-col gap-1 min-w-[105px]">
                          <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Status</span>
                          <div>{getStatusIndicator(site)}</div>
                        </div>

                        {/* Security Gate Column */}
                        <div className="flex flex-col gap-1 min-w-[125px]">
                          <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Security Gate</span>
                          <div className="flex items-center">
                            {site.passwordProtected ? (
                              <span className="flex items-center gap-1 text-yellow-400 bg-yellow-400/5 px-2 py-0.5 rounded border border-yellow-400/10 font-mono text-[9px] uppercase tracking-wider font-extrabold">
                                <Lock size={9} weight="bold" /> Protected
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded border border-white/5 font-mono text-[9px] uppercase tracking-wider font-extrabold">
                                <LockOpen size={9} /> Public Open
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Deployed Date Column */}
                        <div className="flex flex-col gap-1 min-w-[110px]">
                          <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Deployed Date</span>
                          <span className="text-xs text-zinc-400 font-mono">
                            {new Date(site.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Operational Console Controls Toolbar */}
                    <div className="flex items-center justify-between gap-4 flex-wrap w-full border-t border-white/5 pt-4 mt-5 z-10">
                      {/* Left: Action Pill Switch Buttons */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* View Live Link */}
                        {site.status === 'Started' ? (
                          <a
                            href={`/sites/${site.id}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-neon/10 hover:bg-brand-neon/20 border border-brand-neon/20 text-brand-neon transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                          >
                            <Globe size={13} weight="bold" />
                            View Live
                          </a>
                        ) : (
                          <div
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 border border-white/5 text-zinc-600 cursor-not-allowed"
                            title="Site Offline"
                          >
                            <Globe size={13} />
                            View Live
                          </div>
                        )}

                        {/* Edit Source Editor */}
                        <button
                          type="button"
                          onClick={() => onOpenEditor(site)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/5 hover:border-white/10 text-zinc-300 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                        >
                          <FolderOpen size={13} />
                          Edit Source
                        </button>

                        {/* Rebuild project (Vite projects only) */}
                        {site.type === 'vite' && (
                          <button
                            type="button"
                            onClick={() => handleTriggerBuild(site.id, site.name)}
                            disabled={site.buildStatus === 'Building'}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                              site.buildStatus === 'Building'
                                ? 'bg-zinc-900 border-white/5 text-yellow-500'
                                : 'bg-zinc-900 hover:bg-zinc-800 border-white/5 hover:border-brand-neon/20 text-zinc-400 hover:text-brand-neon'
                            }`}
                          >
                            {site.buildStatus === 'Building' ? (
                              <CircleNotch size={13} className="animate-spin text-yellow-500 animate-spin" />
                            ) : (
                              <Terminal size={13} />
                            )}
                            Rebuild Site
                          </button>
                        )}

                        {/* Access settings Gear toggle */}
                        <button
                          type="button"
                          onClick={() => handleToggleSettings(site)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                            isExpanded
                              ? 'bg-brand-neon/15 border-brand-neon/30 text-brand-neon shadow-[0_0_12px_rgba(212,255,0,0.1)] font-bold'
                              : 'bg-zinc-900 hover:bg-zinc-800 border-white/5 hover:border-white/10 text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Gear size={13} />
                          Security Gate
                        </button>

                        {/* Start/Stop Power Switch */}
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(site, site.status)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer ${
                            site.status === 'Started'
                              ? 'bg-brand-neon/5 border-brand-neon/20 text-brand-neon hover:bg-brand-neon/10'
                              : 'bg-zinc-900 hover:bg-zinc-800 border-white/5 text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {site.status === 'Started' ? (
                            <>
                              <Stop size={13} weight="fill" />
                              Stop Host
                            </>
                          ) : (
                            <>
                              <Play size={13} weight="fill" />
                              Start Host
                            </>
                          )}
                        </button>
                      </div>

                      {/* Right: Danger Action */}
                      <div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSite(site.id, site.name)}
                          disabled={site.buildStatus === 'Building'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-red-950/20 border border-white/5 hover:border-red-500/20 text-zinc-500 hover:text-red-400 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                        >
                          <Trash size={13} />
                          Delete Site
                        </button>
                      </div>
                    </div>

                    {/* Settings Lock Drawer */}
                    {isExpanded && (
                      <div className="border-t border-white/5 pt-5 mt-5 space-y-4 animate-fade-in relative z-20 w-full text-left">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                            <Lock size={14} className="text-brand-neon" />
                            Password Protection Settings
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedSettingsSiteId(null)}
                            className="text-xs text-zinc-500 hover:text-white transition-colors"
                          >
                            Close
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end bg-zinc-950/40 border border-white/5 p-4 rounded-xl">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                                Access Restriction
                              </label>
                              <span className={`text-[9px] font-mono px-2 py-0.5 rounded-full uppercase tracking-wider font-bold ${
                                isPasswordGateEnabled 
                                  ? 'bg-brand-neon/10 text-brand-neon border border-brand-neon/20' 
                                  : 'bg-zinc-800 text-zinc-500 border border-white/5'
                              }`}>
                                {isPasswordGateEnabled ? 'Protected' : 'Public Access'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsPasswordGateEnabled(!isPasswordGateEnabled)}
                              className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-all duration-300 ${
                                isPasswordGateEnabled
                                  ? 'bg-brand-neon/10 border-brand-neon/30 text-brand-neon font-semibold'
                                  : 'bg-zinc-900 border-white/5 text-zinc-400 hover:border-white/10'
                              }`}
                            >
                              {isPasswordGateEnabled ? (
                                <>
                                  <Lock size={12} weight="bold" /> Restricted with Passphrase
                                </>
                              ) : (
                                <>
                                  <LockOpen size={12} /> Open to Public
                                </>
                              )}
                            </button>
                          </div>

                          <div className="space-y-2">
                            <label className="block text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">
                              Website Passphrase
                            </label>
                            <div className="relative">
                              <input
                                type={showSitePassword ? 'text' : 'password'}
                                value={tempPassword}
                                onChange={(e) => setTempPassword(e.target.value)}
                                disabled={!isPasswordGateEnabled}
                                placeholder={isPasswordGateEnabled ? 'Enter passphrase' : 'N/A - Protection Disabled'}
                                className="w-full bg-[#111115]/80 border border-white/5 focus:border-brand-neon/30 text-xs text-white rounded-lg pl-3 pr-8 py-2 outline-none font-mono disabled:opacity-40 animate-fade-in"
                              />
                              {isPasswordGateEnabled && (
                                <button
                                  type="button"
                                  onClick={() => setShowSitePassword(!showSitePassword)}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                                >
                                  {showSitePassword ? <EyeSlash size={14} /> : <Eye size={14} />}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="md:col-span-2 flex items-center justify-between gap-4 mt-2">
                            {saveSettingsMessage && (
                              <span className={`text-xs font-medium ${
                                saveSettingsStatus === 'success' ? 'text-brand-neon' : 'text-red-400'
                              }`}>
                                {saveSettingsMessage}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSaveAccessControl(site.id)}
                              disabled={isSavingSettings}
                              className="btn-pill-primary ml-auto text-xs py-2 px-4 flex items-center gap-1.5 font-bold rounded-lg"
                            >
                              {isSavingSettings ? (
                                <CircleNotch size={11} className="animate-spin" />
                              ) : (
                                'Save Settings'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Section 2: Quick Deploy (Only shown when view === 'deploy') */}
      {view === 'deploy' && (
        <div className="space-y-8 animate-fade-in w-full">
          <form id="quick-deploy-form" onSubmit={uploadType === 'zip' ? handleUploadZip : handleUploadFolder} className="space-y-6 w-full relative z-10">
            
            {/* Top Card (Editorial Banner Info) */}
            <div className="spotlight-card p-6 md:p-8 flex flex-col w-full relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 border-b border-white/5 pb-6 mb-6">
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-brand-neon/10 border border-brand-neon/20 text-brand-neon shrink-0">
                    <CloudArrowUp size={28} weight="thin" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-extrabold font-['Syne'] text-white tracking-tight leading-tight">
                      Instant Web Deployments
                    </h1>
                    <p className="text-xs text-zinc-500 leading-relaxed mt-1">
                      Deploy static HTML sites or full-featured Vite project packages in seconds over our global secure architecture.
                    </p>
                  </div>
                </div>
                <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-widest sm:text-right shrink-0 mt-2 sm:mt-0">
                  Deployment System • BUFF ONE WEBMASTER
                </div>
              </div>

              {/* Feature Highlights Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-brand-neon/10 border border-brand-neon/20 text-brand-neon">
                    <Globe size={13} weight="bold" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-0.5">Global SSL Certificate</h4>
                    <p className="text-[11px] text-zinc-500 leading-normal">Fully encrypted SSL keys automatically provisioned for previews.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-brand-neon/10 border border-brand-neon/20 text-brand-neon">
                    <Lock size={13} weight="bold" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-0.5">Protected Gateways</h4>
                    <p className="text-[11px] text-zinc-500 leading-normal">Restrict client site access with custom passphrases instantly.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-brand-neon/10 border border-brand-neon/20 text-brand-neon">
                    <Cpu size={13} weight="bold" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-0.5">Zero-Config Engine</h4>
                    <p className="text-[11px] text-zinc-500 leading-normal">Automatic dependency resolution and compilation for Vite projects.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-brand-neon/10 border border-brand-neon/20 text-brand-neon">
                    <Terminal size={13} weight="bold" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-0.5">In-Browser Source IDE</h4>
                    <p className="text-[11px] text-zinc-500 leading-normal">Inspect build systems, edit source code, and hot-reload on the fly.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Card (Uploader Form) */}
            <div className="spotlight-card p-6 md:p-8 flex flex-col w-full relative z-10">
              <div className="border-b border-white/5 pb-5 mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold font-['Syne'] text-white tracking-tight">
                    Configure & Publish Website
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Specify your website destination, choose the package type, and drop your bundle.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 bg-white/[0.03] border border-white/[0.05] rounded-full px-3 py-1 text-[9px] font-bold text-zinc-400 tracking-[0.15em] uppercase w-fit mt-2 sm:mt-0">
                  Launch Controller
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                      Website Name
                    </label>
                    <input
                      type="text"
                      value={newSiteName}
                      onChange={(e) => setNewSiteName(e.target.value)}
                      disabled={isUploading}
                      placeholder="e.g. Acme Landing Page"
                      className="w-full bg-[#08080c]/50 border border-white/5 focus:border-brand-neon/30 focus:bg-[#08080c]/80 text-sm text-white rounded-lg px-4 py-3 outline-none transition-all placeholder:text-zinc-600 font-sans"
                      required
                    />
                    {newSiteName && (
                      <div className="text-[11px] font-mono text-zinc-400 bg-zinc-950/60 border border-white/5 px-3 py-2 rounded-lg flex items-center justify-between tracking-wide animate-fade-in">
                        <span className="text-zinc-500 uppercase tracking-wider text-[9px]">Staging Route</span>
                        <span className="text-brand-neon truncate max-w-[28ch] font-bold">
                          /sites/{newSiteName.toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')}/
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                      Package Type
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
                        ZIP Archive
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
                        Local Folder
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="flex flex-col">
                    <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-1.5">
                      Bundle Content
                    </label>
                    {uploadType === 'zip' ? (
                      <div 
                        onClick={() => !isUploading && zipInputRef.current?.click()}
                        className="min-h-[140px] border border-dashed border-zinc-800 hover:border-brand-neon/40 bg-zinc-950/40 hover:bg-zinc-900/10 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 group"
                      >
                        <input
                          type="file"
                          ref={zipInputRef}
                          onChange={handleZipChange}
                          accept=".zip"
                          className="hidden"
                          disabled={isUploading}
                        />
                        <FileZip size={32} className="text-zinc-600 group-hover:text-brand-neon transition-colors duration-300 mb-2" />
                        <span className="text-xs font-semibold text-zinc-300">
                          {selectedZipFile ? selectedZipFile.name : 'Select or drop static ZIP file'}
                        </span>
                        <span className="text-[11px] text-zinc-500 mt-1 max-w-[28ch]">
                          ZIP package or complete Vite project directory.
                        </span>
                      </div>
                    ) : (
                      <div 
                        onClick={() => !isUploading && folderInputRef.current?.click()}
                        className="min-h-[140px] border border-dashed border-zinc-800 hover:border-brand-neon/40 bg-zinc-950/40 hover:bg-zinc-900/10 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 group"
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
                        <FolderOpen size={32} className="text-zinc-600 group-hover:text-brand-neon transition-colors duration-300 mb-2" />
                        <span className="text-xs font-semibold text-zinc-300 flex flex-wrap justify-center px-1">
                          {selectedFolderFiles.length > 0 
                            ? `Selected ${selectedFolderFiles.length} files` 
                            : 'Select project folder'}
                        </span>
                        <span className="text-[11px] text-zinc-500 mt-1 max-w-[28ch]">
                          Browse or drop local folder directory.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-6 border-t border-white/5 mt-6">
                {uploadError && (
                  <div className="p-3 rounded-lg bg-red-950/20 border border-red-900/30 text-xs text-red-400 font-mono flex items-start gap-1.5 leading-relaxed animate-fade-in">
                    <Warning size={14} className="shrink-0 mt-0.5" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {isUploading && (
                  <div className="space-y-2 font-mono">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <CircleNotch size={12} className="animate-spin text-brand-neon" />
                        {uploadProgress}
                      </span>
                    </div>
                    <div className="w-full bg-zinc-900 h-[3px] rounded-full overflow-hidden">
                      <div className="bg-brand-neon h-full w-[45%] animate-pulse"></div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="w-full sm:w-auto px-8 bg-brand-neon text-[#050508] hover:bg-[#d4ff00] transition-all duration-300 font-bold text-xs tracking-wider uppercase py-3.5 flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-[0_4px_20px_rgba(204,255,0,0.15)] hover:shadow-[0_6px_25px_rgba(204,255,0,0.25)] active:translate-y-[1px] cursor-pointer"
                  >
                    <CloudArrowUp size={16} weight="bold" className="mr-2" />
                    Deploy Website
                  </button>
                </div>
              </div>

            </div>
          </form>

          {/* Live Build Status Tracking Widget */}
          {isAnySiteBuilding && (
            <div className="spotlight-card p-6 md:p-8 flex flex-col w-full relative z-10 animate-fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-neon opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-neon"></span>
                  </span>
                  <span className="text-xs font-bold text-white">
                    Building {buildingSiteName}...
                  </span>
                </div>
                <span className="text-[10px] font-bold text-brand-neon font-mono bg-brand-neon/10 border border-brand-neon/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Vite Engine
                </span>
              </div>

              {/* Shimmer progress bar */}
              <div className="space-y-1.5 mt-3">
                <div className="w-full bg-zinc-900 h-1 rounded-full overflow-hidden">
                  <div className="animate-progress-slide h-full w-full rounded-full" />
                </div>
              </div>

              {/* Micro Console Screen */}
              <div className="bg-[#050508] rounded-lg p-3 border border-white/5 font-mono text-[10px] text-zinc-400 flex items-center gap-2 mt-3">
                <Terminal size={14} className="text-brand-neon shrink-0 animate-pulse" />
                <span className="truncate text-zinc-300 select-all" title={getLatestLogLine()}>
                  {getLatestLogLine()}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Terminal Build Logs Section */}
      {activeLogSiteId && (
        <div className="spotlight-card p-6 md:p-8 flex flex-col relative overflow-hidden w-full">
          <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4 relative z-10">
            <div className="flex items-center gap-2.5">
              <Terminal size={20} className="text-brand-neon" />
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Deployment Logs: {activeLogSiteName}</h3>
                <p className="text-[10px] text-zinc-500 mt-1 font-mono uppercase tracking-wider">Stdout build output streams</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {isBuilding && (
                <div className="flex items-center gap-1.5 text-xs text-yellow-500 font-mono">
                  <CircleNotch size={12} className="animate-spin text-brand-neon" />
                  <span>Compiling...</span>
                </div>
              )}
              <button
                onClick={() => { setActiveLogSiteId(null); setBuildLogs(''); }}
                className="text-xs bg-zinc-900 border border-white/5 hover:border-white/10 rounded-full px-3 py-1.5 text-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                Hide Console
              </button>
            </div>
          </div>

          {/* Terminal Console Block */}
          <div className="bg-[#050508] rounded-xl border border-white/5 p-4 font-mono text-[11px] text-zinc-300 h-56 overflow-y-auto terminal-scroll leading-relaxed select-text shadow-inner relative z-10">
            {buildLogs ? (
              <pre className="whitespace-pre-wrap break-all pr-2">
                {buildLogs}
                {/* Scroll Anchor */}
                <div ref={terminalBottomRef} />
              </pre>
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-600 italic text-[11px]">
                Waiting for deployment logs...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Minimalist Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b]/90 backdrop-blur-md p-8 pointer-events-none transition-all duration-300 animate-fade-in">
          <div className="max-w-md w-full border border-dashed border-zinc-700/60 bg-[#121216]/90 p-10 rounded-2xl flex flex-col items-center justify-center text-center shadow-2xl space-y-6">
            <div className="h-16 w-16 rounded-full bg-brand-neon/10 border border-brand-neon/20 flex items-center justify-center text-brand-neon">
              <CloudArrowUp size={32} weight="bold" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">Release to Deploy Website</h2>
              <p className="text-sm text-zinc-400">
                Drop your ZIP archive here to instantly upload and deploy your new website.
              </p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
