import { PageTransition } from '../components/PageTransition';
import { FolderOpen, File, Search, ChevronRight, ChevronDown, MoreVertical, Grid, List, Upload, Download, Trash2, Copy, Plus, Filter } from 'lucide-react';
import { useState, useMemo } from 'react';
import { Tooltip, DisabledButton } from '../components/Tooltip';

interface FileItem {
  id: string;
  name: string;
  type: 'folder' | 'file';
  size?: string;
  modified: string;
  extension?: string;
}

const mockFiles: FileItem[] = [
  { id: '1', name: 'Documents', type: 'folder', modified: '2 hours ago' },
  { id: '2', name: 'Downloads', type: 'folder', modified: '1 day ago' },
  { id: '3', name: 'Pictures', type: 'folder', modified: '3 days ago' },
  { id: '4', name: 'Projects', type: 'folder', modified: '1 hour ago' },
  { id: '5', name: 'report.pdf', type: 'file', size: '2.4 MB', modified: '2 hours ago', extension: 'pdf' },
  { id: '6', name: 'presentation.pptx', type: 'file', size: '5.1 MB', modified: '1 day ago', extension: 'pptx' },
  { id: '7', name: 'budget.xlsx', type: 'file', size: '847 KB', modified: '3 days ago', extension: 'xlsx' },
  { id: '8', name: 'notes.txt', type: 'file', size: '12 KB', modified: '5 hours ago', extension: 'txt' },
  { id: '9', name: 'image.png', type: 'file', size: '3.2 MB', modified: '1 week ago', extension: 'png' },
  { id: '10', name: 'archive.zip', type: 'file', size: '45 MB', modified: '2 weeks ago', extension: 'zip' },
  { id: '11', name: 'script.js', type: 'file', size: '8 KB', modified: '1 day ago', extension: 'js' },
  { id: '12', name: 'README.md', type: 'file', size: '4 KB', modified: '3 hours ago', extension: 'md' },
];

export function FilesPage() {
  const [currentPath, setCurrentPath] = useState<string[]>(['Home']);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'modified'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());

  const breadcrumbs = useMemo(() => {
    const crumbs: { name: string; path: string[] }[] = [{ name: 'Home', path: [] }];
    let current: string[] = [];
    for (const segment of currentPath) {
      current = [...current, segment];
      crumbs.push({ name: segment, path: [...current] });
    }
    return crumbs;
  }, [currentPath]);

  const filteredFiles = useMemo(() => {
    let files = mockFiles;
    if (searchQuery) {
      files = files.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    files = [...files].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'name') comparison = a.name.localeCompare(b.name);
      else if (sortBy === 'size') comparison = (a.size || '').localeCompare(b.size || '');
      else if (sortBy === 'modified') comparison = a.modified.localeCompare(b.modified);
      return sortAsc ? comparison : -comparison;
    });
    return files;
  }, [searchQuery, sortBy, sortAsc]);

  const handleNavigate = (path: string[]) => setCurrentPath(path);
  const handleFileClick = (file: FileItem) => {
    if (file.type === 'folder') {
      setCurrentPath([...currentPath, file.name]);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedFiles.size === filteredFiles.length) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(filteredFiles.map(f => f.id)));
    }
  };

  const isSelected = (id: string) => selectedFiles.has(id);
  const anySelected = selectedFiles.size > 0;
  const allSelected = selectedFiles.size === filteredFiles.length && filteredFiles.length > 0;

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <FolderOpen className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Files</h2>
              <p className="text-[11px] text-[#829087]">Browse and manage your files</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Upload files will be available in Phase 4" position="top">
              <DisabledButton aria-label="Upload" title="Upload files will be available in Phase 4">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </DisabledButton>
            </Tooltip>
            <Tooltip content="Create new folder will be available in Phase 4" position="top">
              <DisabledButton aria-label="New folder" title="Create new folder will be available in Phase 4">
                <Plus className="w-5 h-5" aria-hidden="true" />
              </DisabledButton>
            </Tooltip>
            <Tooltip content="More options will be available in Phase 4" position="top">
              <DisabledButton aria-label="More options" title="More options will be available in Phase 4">
                <MoreVertical className="w-5 h-5" aria-hidden="true" />
              </DisabledButton>
            </Tooltip>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto">
            {breadcrumbs.map((crumb, i) => (
              <span key={crumb.path.join('/')} className="flex items-center gap-1.5">
                {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#7d8d82] flex-shrink-0" />}
                <button
                  onClick={() => handleNavigate(crumb.path)}
                  className={`px-2 py-1 rounded text-sm transition-colors whitespace-nowrap ${
                    i === breadcrumbs.length - 1
                      ? 'text-[#2e4037] font-medium'
                      : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6]'
                  }`}
                >
                  {crumb.name}
                </button>
              </span>
            ))}
          </div>

          {/* Search */}
          <div className="relative flex-shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7d8d82]" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files..."
              className="pl-9 pr-9 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-56 focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
            />
          </div>

          {/* View & Sort */}
          <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
            <button onClick={() => setViewMode('grid')} className={`p-2 rounded transition-colors ${viewMode === 'grid' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="Grid view">
              <Grid className="w-4 h-4" aria-hidden="true" />
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2 rounded transition-colors ${viewMode === 'list' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="List view">
              <List className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
            <Filter className="w-4 h-4 text-[#7d8d82] px-2" aria-hidden="true" />
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'name' | 'size' | 'modified')} className="bg-transparent border-none outline-none text-sm text-[#2e4037] cursor-pointer">
              <option value="name">Name</option>
              <option value="size">Size</option>
              <option value="modified">Modified</option>
            </select>
            <button onClick={() => setSortAsc(!sortAsc)} className="p-1.5 rounded transition-colors text-[#7d8d82] hover:text-[#2e4037]" aria-label={sortAsc ? 'Sort descending' : 'Sort ascending'}>
              <ChevronDown className={`w-4 h-4 transition-transform ${sortAsc ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-auto min-h-0">
          {viewMode === 'grid' ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {filteredFiles.map((file) => (
                <FileCardGrid key={file.id} file={file} selected={isSelected(file.id)} onClick={() => handleFileClick(file)} onSelect={() => toggleSelect(file.id)} />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-[#f5f6f2] border-b border-[#d7dfd6]">
                    <th className="w-10 p-3 text-left">
                      <label className="sr-only" htmlFor="select-all-files">{allSelected ? 'Deselect all' : 'Select all'} files</label>
                      <Tooltip content={allSelected ? 'Deselect all' : 'Select all'} position="top">
                        <input 
                          id="select-all-files"
                          type="checkbox" 
                          checked={allSelected} 
                          onChange={toggleSelectAll} 
                          className="w-4 h-4 accent-[#496957]" 
                        />
                      </Tooltip>
                    </th>
                    <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('name'); setSortAsc(!sortAsc); }}>
                      Name <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                    </th>
                    <th className="px-3 py-3 text-right text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-32 cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('size'); setSortAsc(!sortAsc); }}>
                      Size <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                    </th>
                    <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-40 cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('modified'); setSortAsc(!sortAsc); }}>
                      Modified <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                    </th>
                    <th className="w-10 p-3 text-right"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFiles.map((file) => (
                    <FileRow key={file.id} file={file} selected={isSelected(file.id)} onClick={() => handleFileClick(file)} onSelect={() => toggleSelect(file.id)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {filteredFiles.length === 0 && (
            <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
              <FolderOpen className="w-12 h-12 text-[#d7dfd6] mb-3" />
              <p className="text-[#829087]">No files found</p>
              <p className="text-[12px]">Try adjusting your search or filter</p>
            </div>
          )}
        </div>

        {/* Selection Bar */}
        {anySelected && (
          <div className="flex items-center justify-between px-[17px_16px] py-3 bg-[#496957]/5 border-t border-[#496957]/20 flex-shrink-0">
            <span className="text-sm text-[#496957] font-medium">{selectedFiles.size} item(s) selected</span>
            <div className="flex items-center gap-2">
              <Tooltip content="Copy selected items will be available in Phase 4" position="top">
                <DisabledButton title="Copy selected items will be available in Phase 4">
                  <Copy className="w-3.5 h-3.5 inline mr-1" /> Copy
                </DisabledButton>
              </Tooltip>
              <Tooltip content="Download selected items will be available in Phase 4" position="top">
                <DisabledButton title="Download selected items will be available in Phase 4">
                  <Download className="w-3.5 h-3.5 inline mr-1" /> Download
                </DisabledButton>
              </Tooltip>
              <Tooltip content="Delete selected items will be available in Phase 4" position="top">
                <DisabledButton title="Delete selected items will be available in Phase 4">
                  <Trash2 className="w-3.5 h-3.5 inline mr-1" /> Delete
                </DisabledButton>
              </Tooltip>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}

function FileCardGrid({ file, selected, onClick, onSelect }: { file: FileItem; selected: boolean; onClick: () => void; onSelect: () => void }) {
  const Icon = file.type === 'folder' ? FolderOpen : File;
  const isFolder = file.type === 'folder';
  
  return (
    <div
      onClick={onClick}
      className={`group relative p-3 rounded-xl border-2 transition-all cursor-pointer ${
        selected
          ? 'border-[#496957] bg-[#496957]/5'
          : 'border-transparent hover:border-[#496957]/30 hover:bg-[#f5f6f2]'
      }`}
    >
      <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
        <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="absolute top-2 left-2 w-4 h-4 accent-[#496957] z-10" />
      </Tooltip>
      <div className="flex flex-col items-center text-center h-full">
        <div className={`w-16 h-16 rounded-xl flex items-center justify-center mb-3 flex-shrink-0 ${
          isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
        }`}>
          <Icon className="w-8 h-8" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-[#2e4037] truncate w-full px-1">{file.name}</p>
        {!isFolder && file.size && <p className="text-[11px] text-[#7d8d82]">{file.size}</p>}
        <p className="text-[10px] text-[#829087] mt-auto">{file.modified}</p>
      </div>
      {!selected && (
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <Tooltip content="Select" position="top">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors">
              <CheckIcon className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}

function FileRow({ file, selected, onClick, onSelect }: { file: FileItem; selected: boolean; onClick: () => void; onSelect: () => void }) {
  const Icon = file.type === 'folder' ? FolderOpen : File;
  const isFolder = file.type === 'folder';
  const ext = file.extension?.toUpperCase() || '';
  
  return (
    <tr className={`border-b border-[#d7dfd6]/50 hover:bg-[#f5f6f2] transition-colors ${selected ? 'bg-[#496957]/5' : ''}`}>
      <td className="p-3">
        <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
          <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="w-4 h-4 accent-[#496957]" />
        </Tooltip>
      </td>
      <td className="px-3 py-3">
        <div onClick={onClick} className="flex items-center gap-3 cursor-pointer">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
            isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
          }`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-[#2e4037] truncate">{file.name}</p>
            {!isFolder && ext && <span className="text-[10px] text-[#7d8d82] bg-[#d7dfd6] px-1.5 py-0.5 rounded">{ext}</span>}
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-right text-[#7d8d82] text-sm font-mono w-32">{file.size || '—'}</td>
      <td className="px-3 py-3 text-[#7d8d82] text-sm w-40">{file.modified}</td>
      <td className="p-3 text-right">
        <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
          <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Select">
            <CheckIcon className="w-4 h-4" />
          </button>
        </Tooltip>
      </td>
    </tr>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
}