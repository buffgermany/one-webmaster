import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  Folder, 
  FolderOpen, 
  FileCode, 
  FloppyDisk, 
  CircleNotch, 
  Terminal, 
  Warning, 
  CheckCircle,
  FileText
} from '@phosphor-icons/react';

export default function CodeEditor({ site, onBack, onMouseMove }) {
  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingSites] = useState(true);
  const [expandedFolders, setExpandedFolders] = useState({});

  // Active file being edited
  const [activeFilePath, setActiveFilePath] = useState('');
  const [activeFileContent, setActiveFileContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [loadingContent, setLoadingContent] = useState(false);
  
  // Editor Action State
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveStatus, setSaveStatus] = useState(''); // 'success' or 'error'

  // Inline terminal compilation state (for Vite sites)
  const [buildLogs, setBuildLogs] = useState('');
  const [isBuilding, setIsBuilding] = useState(false);
  const [showTerminal, setShowTerminal] = useState(false);

  useEffect(() => {
    fetchFileTree();
  }, [site.id]);

  // Poll for background build logs inside editor if Vite site is building
  useEffect(() => {
    if (site.type !== 'vite') return;

    const checkBuildLogs = async () => {
      try {
        const response = await fetch(`/api/sites/${site.id}/build-logs`);
        if (response.ok) {
          const data = await response.json();
          setBuildLogs(data.logs);
          setIsBuilding(data.isBuilding);
          if (data.isBuilding) {
            setShowTerminal(true);
          }
        }
      } catch (err) {
        console.error('Error fetching logs inside IDE:', err);
      }
    };

    checkBuildLogs();
    const logInterval = setInterval(checkBuildLogs, 2000);
    return () => clearInterval(logInterval);
  }, [site.id, site.type]);

  const fetchFileTree = async () => {
    try {
      const response = await fetch(`/api/sites/${site.id}/files`);
      if (response.ok) {
        const data = await response.json();
        setFiles(data);
        
        // Auto-expand top level directories
        const initialExpanded = {};
        data.forEach(item => {
          if (entryIsFolder(item)) {
            initialExpanded[item.path] = true;
          }
        });
        setExpandedFolders(initialExpanded);

        // Auto-select index.html if present
        const indexFile = data.find(f => f.name === 'index.html');
        if (indexFile && indexFile.type === 'file') {
          handleSelectFile(indexFile.path);
        }
      }
    } catch (err) {
      console.error('Failed to load site files:', err);
    } finally {
      setLoadingSites(false);
    }
  };

  const handleSelectFile = async (filePath) => {
    if (filePath === activeFilePath) return;

    if (activeFileContent !== originalContent) {
      if (!confirm('You have unsaved changes in the active file. Are you sure you want to switch files? Unsaved edits will be lost.')) {
        return;
      }
    }

    setActiveFilePath(filePath);
    setLoadingContent(true);
    setSaveMessage('');

    try {
      const response = await fetch(`/api/sites/${site.id}/file-content?filePath=${encodeURIComponent(filePath)}`);
      if (response.ok) {
        const data = await response.json();
        setActiveFileContent(data.content);
        setOriginalContent(data.content);
      } else {
        setActiveFileContent('/* Failed to load file contents */');
        setOriginalContent('/* Failed to load file contents */');
      }
    } catch (err) {
      console.error('Error loading file:', err);
    } finally {
      setLoadingContent(false);
    }
  };

  const handleSaveFile = async () => {
    if (!activeFilePath) return;

    setIsSaving(true);
    setSaveMessage('Saving code changes to server...');
    setSaveStatus('');

    try {
      const response = await fetch(`/api/sites/${site.id}/save-file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: activeFilePath, content: activeFileContent })
      });

      if (response.ok) {
        setOriginalContent(activeFileContent);
        setSaveStatus('success');
        if (site.type === 'vite') {
          setSaveMessage('Code saved successfully! Sparking background compilation pipeline...');
          setShowTerminal(true);
        } else {
          setSaveMessage('Code saved successfully! Site updated instantly.');
        }
      } else {
        const errData = await response.json();
        setSaveStatus('error');
        setSaveMessage(errData.error || 'Failed to save changes.');
      }
    } catch (err) {
      setSaveStatus('error');
      setSaveMessage('Network connection failed. Could not write file.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleFolder = (folderPath) => {
    setExpandedFolders(prev => ({
      ...prev,
      [folderPath]: !prev[folderPath]
    }));
  };

  const entryIsFolder = (entry) => entry.type === 'directory';

  // Helper to determine icon based on file extension
  const getFileIcon = (fileName) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'html': return <FileCode size={15} className="text-orange-400" />;
      case 'css': return <FileCode size={15} className="text-blue-400" />;
      case 'js':
      case 'jsx': return <FileCode size={15} className="text-yellow-400" />;
      case 'ts':
      case 'tsx': return <FileCode size={15} className="text-cyan-400" />;
      case 'json': return <FileCode size={15} className="text-purple-400" />;
      default: return <FileText size={15} className="text-zinc-400" />;
    }
  };

  // Render tree node recursive
  const renderTreeNode = (nodes) => {
    return nodes.map(node => {
      const isFolder = entryIsFolder(node);
      const isExpanded = !!expandedFolders[node.path];
      const isActiveFile = activeFilePath === node.path;

      if (isFolder) {
        return (
          <div key={node.path} className="space-y-1">
            <div 
              onClick={() => toggleFolder(node.path)}
              className="flex items-center gap-2.5 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 rounded-lg px-2.5 py-2 cursor-pointer transition-all select-none"
            >
              {isExpanded ? (
                <FolderOpen size={16} className="text-brand-neon shrink-0" />
              ) : (
                <Folder size={16} className="text-zinc-500 shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
            </div>

            {isExpanded && node.children && (
              <div className="pl-3.5 border-l border-white/5 space-y-1 ml-3.5 py-0.5">
                {renderTreeNode(node.children)}
              </div>
            )}
          </div>
        );
      } else {
        return (
          <div
            key={node.path}
            onClick={() => handleSelectFile(node.path)}
            className={`flex items-center gap-2.5 text-xs rounded-lg px-3 py-2 cursor-pointer transition-all select-none font-medium ${
              isActiveFile 
                ? 'bg-brand-neon/10 text-brand-neon font-bold border border-brand-neon/20 shadow-[0_0_15px_rgba(212,255,0,0.02)]' 
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
            }`}
          >
            {getFileIcon(node.name)}
            <span className="truncate">{node.name}</span>
          </div>
        );
      }
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-[550px] space-y-6 animate-fade-in">
      
      {/* Title & Navigation Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/5 pb-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="flex items-center justify-center h-9 w-9 rounded-full border border-white/10 hover:border-white/20 text-zinc-400 hover:text-white bg-zinc-900/60 hover:bg-zinc-800 transition-all cursor-pointer active:scale-90"
          >
            <ArrowLeft size={16} weight="bold" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-extrabold text-white tracking-tight">{site.name}</h2>
              <span className="text-[9px] font-mono font-bold bg-brand-neon/10 border border-brand-neon/20 text-brand-neon px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                {site.type} Site
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-mono mt-1 uppercase tracking-wider">
              Files: /data/sites/{site.id}/
            </p>
          </div>
        </div>

        {/* Compile status alerts */}
        <div className="flex items-center gap-3">
          {site.type === 'vite' && (
            <button
              onClick={() => setShowTerminal(!showTerminal)}
              className={`flex items-center gap-2 text-xs px-4 py-2 rounded-full border transition-all cursor-pointer uppercase font-bold tracking-wider active:scale-95 ${
                showTerminal 
                  ? 'bg-brand-neon/10 border-brand-neon/20 text-brand-neon shadow-[0_0_15px_rgba(212,255,0,0.05)]' 
                  : 'bg-zinc-900 border-white/5 text-zinc-400 hover:text-white hover:border-white/10'
              }`}
            >
              <Terminal size={14} />
              {isBuilding ? 'Compiling Live...' : 'View Console'}
            </button>
          )}

          {activeFilePath && (
            <button
              onClick={handleSaveFile}
              disabled={isSaving || activeFileContent === originalContent}
              className={`flex items-center gap-2 text-xs font-bold uppercase tracking-widest rounded-full px-5 py-2.5 transition-all cursor-pointer select-none ${
                activeFileContent === originalContent
                  ? 'bg-[#111115] border border-white/5 text-zinc-600 cursor-not-allowed'
                  : 'bg-brand-neon hover:bg-brand-neon text-[#050508] font-bold shadow-[0_4px_25px_rgba(212,255,0,0.25)] transform active:scale-95'
              }`}
            >
              {isSaving ? <CircleNotch size={14} className="animate-spin" /> : <FloppyDisk size={14} weight="bold" />}
              Save & Compile
            </button>
          )}
        </div>
      </div>

      {/* Editor Grid Area */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 flex-1 items-stretch">
        
        {/* File Explorer (Col 4/12) */}
        <div 
          onMouseMove={onMouseMove}
          className="md:col-span-4 spotlight-card p-5 rounded-2xl flex flex-col max-h-[580px] overflow-y-auto"
        >
          <span className="text-[10px] font-bold text-zinc-500 font-mono uppercase tracking-widest border-b border-white/5 pb-3.5 mb-4 relative z-10">
            Source Explorer
          </span>

          {loadingFiles ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 relative z-10">
              <CircleNotch size={20} className="text-brand-neon animate-spin" />
            </div>
          ) : files.length === 0 ? (
            <div className="text-center py-10 text-xs text-zinc-500 italic relative z-10">
              No editable files found.
            </div>
          ) : (
            <div className="space-y-1.5 relative z-10">
              {renderTreeNode(files)}
            </div>
          )}
        </div>

        {/* Code Input (Col 8/12) */}
        <div 
          onMouseMove={onMouseMove}
          className="md:col-span-8 spotlight-card rounded-2xl flex flex-col overflow-hidden min-h-[450px]"
        >
          
          {/* Editor Header Bar */}
          <div className="bg-[#111115]/80 border-b border-white/5 px-5 py-3 flex items-center justify-between relative z-10">
            <span className="text-xs font-mono text-zinc-400 truncate tracking-wide">
              {activeFilePath ? `editing: ${activeFilePath}` : 'Select a file to edit'}
            </span>
            
            {activeFilePath && activeFileContent !== originalContent && (
              <span className="text-[9px] bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider animate-pulse font-bold">
                Unsaved Edits
              </span>
            )}
          </div>

          {/* Core editor text area */}
          <div className="flex-1 flex relative z-10 min-h-[300px]">
            {loadingContent ? (
              <div className="absolute inset-0 bg-[#050508]/85 backdrop-blur-xs flex flex-col items-center justify-center z-20">
                <CircleNotch size={24} className="text-brand-neon animate-spin" />
                <span className="text-xs font-mono text-zinc-500 mt-3 uppercase tracking-widest">Streaming file data...</span>
              </div>
            ) : !activeFilePath ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-zinc-900/10">
                <FileCode size={32} className="text-zinc-700 mb-3" />
                <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">No Buffer Open</h3>
                <p className="text-xs text-zinc-500 mt-2 max-w-[28ch] leading-relaxed">
                  Select an HTML, CSS, or JS asset in the sidebar to begin editing source files on the fly.
                </p>
              </div>
            ) : (
              <div className="flex-1 flex bg-[#050508]/20 h-full">
                {/* Simulated Line numbers */}
                <div className="bg-[#050508] border-r border-white/5 px-2.5 py-4 font-mono text-[11px] text-zinc-600 text-right select-none w-11 leading-6">
                  {Array.from({ length: Math.max(1, activeFileContent.split('\n').length) }).map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>

                <textarea
                  value={activeFileContent}
                  onChange={(e) => setActiveFileContent(e.target.value)}
                  className="flex-1 bg-transparent p-4 font-mono text-[12px] leading-6 text-brand-neon/90 outline-none resize-none overflow-y-auto leading-relaxed h-full focus:ring-0"
                  spellCheck="false"
                  style={{ tabSize: 2 }}
                />
              </div>
            )}
          </div>

          {/* Feedback log messages */}
          {saveMessage && (
            <div className={`p-4 border-t font-mono text-xs flex items-start gap-2.5 relative z-10 ${
              saveStatus === 'success'
                ? 'bg-[#d4ff00]/5 border-brand-neon/10 text-brand-neon'
                : saveStatus === 'error'
                ? 'bg-red-950/20 border-red-500/10 text-red-400'
                : 'bg-[#111115]/80 border-white/5 text-zinc-400'
            }`}>
              {saveStatus === 'success' && <CheckCircle size={16} className="shrink-0 mt-0.5" />}
              {saveStatus === 'error' && <Warning size={16} className="shrink-0 mt-0.5" />}
              {!saveStatus && <CircleNotch size={16} className="shrink-0 mt-0.5 animate-spin text-zinc-500" />}
              <span className="leading-relaxed">{saveMessage}</span>
            </div>
          )}
        </div>
      </div>

      {/* Embedded Build logs Console */}
      {site.type === 'vite' && showTerminal && (
        <div 
          onMouseMove={onMouseMove}
          className="spotlight-card p-5 rounded-2xl flex flex-col"
        >
          <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-3 relative z-10">
            <div className="flex items-center gap-2 text-xs font-mono text-white uppercase tracking-wider font-bold">
              <Terminal size={14} className="text-brand-neon animate-pulse" />
              <span>Vite Compilation Output</span>
            </div>
            <div className="flex items-center gap-3">
              {isBuilding && (
                <span className="text-[10px] font-mono text-yellow-500 flex items-center gap-1.5 font-bold uppercase tracking-wider animate-pulse">
                  <CircleNotch size={10} className="animate-spin text-brand-neon" /> Compiling changes...
                </span>
              )}
              <button
                onClick={() => setShowTerminal(false)}
                className="text-[10px] font-bold bg-[#111115] border border-white/5 rounded-full px-2.5 py-1 text-zinc-500 hover:text-white transition-all cursor-pointer"
              >
                Hide Console
              </button>
            </div>
          </div>
          
          <div className="bg-[#050508] rounded-xl border border-white/5 p-3.5 font-mono text-[11px] text-zinc-400 h-36 overflow-y-auto terminal-scroll leading-relaxed relative z-10 shadow-inner">
            {buildLogs ? (
              <pre className="whitespace-pre-wrap">{buildLogs}</pre>
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-600 italic select-none">
                No logs recorded yet. Saving edits triggers compilation telemetry.
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
