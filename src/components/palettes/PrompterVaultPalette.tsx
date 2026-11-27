import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  FolderPlus,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Zap,
} from 'lucide-react';
import {
  cleanPrompterText,
  decryptPrompterPayload,
  encryptPrompterPayload,
  generateSaltBase64,
  hashPrompterPassword,
  loadPrompterVault,
  PrompterFolder,
  PrompterPromptItem,
  PrompterVault,
  savePrompterVault,
  verifyPrompterPassword,
} from '../../services/prompterVaultService';
import { useSwarmStudio } from '../../contexts/SwarmStudioContext';

export const PrompterVaultPalette: React.FC = () => {
  const { setPrompt } = useSwarmStudio();
  const [vault, setVault] = useState<PrompterVault>(() => loadPrompterVault());
  const [selectedFolderId, setSelectedFolderId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [unlockedPasswords, setUnlockedPasswords] = useState<Record<string, string>>({});
  const [unlockedPrompts, setUnlockedPrompts] = useState<Record<string, PrompterPromptItem[]>>({});
  const [toast, setToast] = useState<string | null>(null);

  // Add/Edit prompt inline form
  const [editingPrompt, setEditingPrompt] = useState<{
    folderId: string;
    promptId?: string;
    title: string;
    content: string;
  } | null>(null);

  // New folder inline form
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderPassword, setNewFolderPassword] = useState('');

  // Unlock folder inline form
  const [unlockTargetFolder, setUnlockTargetFolder] = useState<PrompterFolder | null>(null);
  const [unlockPassInput, setUnlockPassInput] = useState('');

  const importFileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const persistVault = (next: PrompterVault) => {
    const cloned: PrompterVault = {
      ...next,
      UpdatedAt: new Date().toISOString(),
      Folders: next.Folders.map((f) => ({ ...f })),
    };
    setVault(cloned);
    savePrompterVault(cloned);
  };

  const getFolderPrompts = (folder: PrompterFolder): PrompterPromptItem[] => {
    if (!folder.IsPasswordProtected) return folder.Prompts || [];
    return unlockedPrompts[folder.Id] || [];
  };

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: { folder: PrompterFolder; item: PrompterPromptItem }[] = [];
    for (const folder of vault.Folders) {
      if (selectedFolderId !== 'ALL' && folder.Id !== selectedFolderId) continue;
      if (folder.IsPasswordProtected && !unlockedPasswords[folder.Id]) continue;
      for (const item of getFolderPrompts(folder)) {
        if (!q || item.Title.toLowerCase().includes(q) || item.Content.toLowerCase().includes(q)) {
          list.push({ folder, item });
        }
      }
    }
    return list;
  }, [vault, selectedFolderId, searchQuery, unlockedPasswords, unlockedPrompts]);

  const selectedFolderObj = useMemo(
    () => vault.Folders.find((f) => f.Id === selectedFolderId) || null,
    [vault, selectedFolderId]
  );

  const handleInsertPrompt = (content: string) => {
    const cleaned = cleanPrompterText(content);
    setPrompt(cleaned);
    showToast('Inserted into AI Generation prompt');
  };

  const handleCopyPrompt = async (content: string) => {
    try {
      await navigator.clipboard.writeText(cleanPrompterText(content));
      showToast('Copied to clipboard');
    } catch {
      showToast('Clipboard copy failed');
    }
  };

  const handleSavePrompt = async () => {
    if (!editingPrompt) return;
    const title = editingPrompt.title.trim() || 'Untitled Prompt';
    const content = editingPrompt.content.trim();
    if (!content) return;
    const now = new Date().toISOString();
    const folder = vault.Folders.find((f) => f.Id === editingPrompt.folderId) || vault.Folders[0];
    if (!folder) return;

    const currentItems = [...getFolderPrompts(folder)];
    if (editingPrompt.promptId) {
      const idx = currentItems.findIndex((p) => p.Id === editingPrompt.promptId);
      if (idx >= 0) {
        currentItems[idx] = { ...currentItems[idx], Title: title, Content: content, UpdatedAt: now };
      }
    } else {
      currentItems.unshift({
        Id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        Title: title,
        Content: content,
        CreatedAt: now,
        UpdatedAt: now,
      });
    }

    if (folder.IsPasswordProtected) {
      const pw = unlockedPasswords[folder.Id];
      if (!pw || !folder.Salt) {
        showToast('Unlock folder first');
        return;
      }
      const enc = await encryptPrompterPayload(JSON.stringify(currentItems), pw, folder.Salt);
      setUnlockedPrompts((prev) => ({ ...prev, [folder.Id]: currentItems }));
      persistVault({
        ...vault,
        Folders: vault.Folders.map((f) =>
          f.Id === folder.Id
            ? { ...f, EncryptedPrompts: enc, PromptCount: currentItems.length, Prompts: [] }
            : f
        ),
      });
    } else {
      persistVault({
        ...vault,
        Folders: vault.Folders.map((f) =>
          f.Id === folder.Id ? { ...f, Prompts: currentItems, PromptCount: currentItems.length } : f
        ),
      });
    }
    setEditingPrompt(null);
    showToast(editingPrompt.promptId ? 'Prompt updated' : 'Prompt added');
  };

  const handleDeletePrompt = async (folder: PrompterFolder, promptId: string) => {
    const remaining = getFolderPrompts(folder).filter((p) => p.Id !== promptId);
    if (folder.IsPasswordProtected) {
      const pw = unlockedPasswords[folder.Id];
      if (!pw || !folder.Salt) return;
      const enc = await encryptPrompterPayload(JSON.stringify(remaining), pw, folder.Salt);
      setUnlockedPrompts((prev) => ({ ...prev, [folder.Id]: remaining }));
      persistVault({
        ...vault,
        Folders: vault.Folders.map((f) =>
          f.Id === folder.Id
            ? { ...f, EncryptedPrompts: enc, PromptCount: remaining.length, Prompts: [] }
            : f
        ),
      });
    } else {
      persistVault({
        ...vault,
        Folders: vault.Folders.map((f) =>
          f.Id === folder.Id ? { ...f, Prompts: remaining, PromptCount: remaining.length } : f
        ),
      });
    }
    showToast('Prompt deleted');
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    const id = `folder_${Date.now().toString(36)}`;
    const pw = newFolderPassword.trim();
    if (pw) {
      const salt = generateSaltBase64();
      const hash = await hashPrompterPassword(pw, salt);
      const enc = await encryptPrompterPayload('[]', pw, salt);
      const folder: PrompterFolder = {
        Id: id,
        Name: name,
        IsPasswordProtected: true,
        Salt: salt,
        PasswordHash: hash,
        EncryptedPrompts: enc,
        PromptCount: 0,
        Prompts: [],
      };
      persistVault({ ...vault, Folders: [...vault.Folders, folder] });
      setUnlockedPasswords((prev) => ({ ...prev, [id]: pw }));
      setUnlockedPrompts((prev) => ({ ...prev, [id]: [] }));
    } else {
      const folder: PrompterFolder = {
        Id: id,
        Name: name,
        IsPasswordProtected: false,
        PromptCount: 0,
        Prompts: [],
      };
      persistVault({ ...vault, Folders: [...vault.Folders, folder] });
    }
    setSelectedFolderId(id);
    setNewFolderName('');
    setNewFolderPassword('');
    setNewFolderOpen(false);
    showToast(`Created folder "${name}"`);
  };

  const handleUnlockFolder = async () => {
    if (!unlockTargetFolder || !unlockTargetFolder.Salt || !unlockTargetFolder.PasswordHash) return;
    const ok = await verifyPrompterPassword(
      unlockPassInput,
      unlockTargetFolder.Salt,
      unlockTargetFolder.PasswordHash
    );
    if (!ok) {
      showToast('Incorrect password');
      return;
    }
    let decoded: PrompterPromptItem[] = [];
    if (unlockTargetFolder.EncryptedPrompts) {
      const json = await decryptPrompterPayload(
        unlockTargetFolder.EncryptedPrompts,
        unlockPassInput,
        unlockTargetFolder.Salt
      );
      decoded = JSON.parse(json) as PrompterPromptItem[];
    }
    setUnlockedPasswords((prev) => ({ ...prev, [unlockTargetFolder.Id]: unlockPassInput }));
    setUnlockedPrompts((prev) => ({ ...prev, [unlockTargetFolder.Id]: decoded }));
    setUnlockPassInput('');
    setUnlockTargetFolder(null);
    showToast(`Unlocked "${unlockTargetFolder.Name}"`);
  };

  const handleExportVault = () => {
    const blob = new Blob([JSON.stringify(vault, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prompter_vault.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported prompter_vault.json');
  };

  const handleImportVault = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as PrompterVault;
        if (!parsed || !Array.isArray(parsed.Folders)) {
          showToast('Invalid prompter_vault.json');
          return;
        }
        persistVault(parsed);
        setUnlockedPasswords({});
        setUnlockedPrompts({});
        setSelectedFolderId('ALL');
        showToast(`Imported ${parsed.Folders.length} folder(s)`);
      } catch {
        showToast('Failed to parse JSON vault');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const defaultFolderId =
    selectedFolderObj && (!selectedFolderObj.IsPasswordProtected || unlockedPasswords[selectedFolderObj.Id])
      ? selectedFolderObj.Id
      : vault.Folders.find((f) => !f.IsPasswordProtected || unlockedPasswords[f.Id])?.Id || vault.Folders[0]?.Id || '';

  return (
    <div className="psp-palette-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <input
        ref={importFileRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={handleImportVault}
      />

      {/* Top Toolbar: Search + Add Prompt + New Folder + Import/Export */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <Search
            size={10}
            style={{ position: 'absolute', left: 5, top: '50%', transform: 'translateY(-50%)', opacity: 0.6 }}
          />
          <input
            type="text"
            className="psp-input"
            placeholder="Search prompts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: 18, fontSize: 10 }}
          />
        </div>
        <button
          type="button"
          className="psp-btn"
          style={{ padding: '2px 5px', fontSize: 10 }}
          title="Add New Prompt"
          onClick={() =>
            setEditingPrompt({ folderId: defaultFolderId, title: '', content: '' })
          }
        >
          <Plus size={10} />
        </button>
        <button
          type="button"
          className="psp-btn"
          style={{ padding: '2px 5px', fontSize: 10 }}
          title="New Folder (supports AES-256-GCM password lock)"
          onClick={() => setNewFolderOpen((v) => !v)}
        >
          <FolderPlus size={10} />
        </button>
        <button
          type="button"
          className="psp-btn"
          style={{ padding: '2px 5px', fontSize: 10 }}
          title="Import prompter_vault.json (compatible with Prompter Desktop & Chrome Extension)"
          onClick={() => importFileRef.current?.click()}
        >
          <Upload size={10} />
        </button>
        <button
          type="button"
          className="psp-btn"
          style={{ padding: '2px 5px', fontSize: 10 }}
          title="Export prompter_vault.json"
          onClick={handleExportVault}
        >
          <Download size={10} />
        </button>
      </div>

      {/* Folder Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        <select
          className="psp-select"
          style={{ flex: 1, minWidth: 0, fontSize: 10 }}
          value={selectedFolderId}
          onChange={(e) => {
            const nextId = e.target.value;
            setSelectedFolderId(nextId);
            const target = vault.Folders.find((f) => f.Id === nextId);
            if (target?.IsPasswordProtected && !unlockedPasswords[target.Id]) {
              setUnlockTargetFolder(target);
            } else {
              setUnlockTargetFolder(null);
            }
          }}
        >
          <option value="ALL">All Folders ({vault.Folders.length})</option>
          {vault.Folders.map((f) => (
            <option key={f.Id} value={f.Id}>
              {f.IsPasswordProtected ? (unlockedPasswords[f.Id] ? '🔓 ' : '🔒 ') : '📁 '}
              {f.Name} ({f.IsPasswordProtected ? (unlockedPrompts[f.Id]?.length ?? f.PromptCount ?? 0) : f.Prompts.length})
            </option>
          ))}
        </select>
        {selectedFolderObj?.IsPasswordProtected && unlockedPasswords[selectedFolderObj.Id] && (
          <button
            type="button"
            className="psp-btn"
            style={{ padding: '2px 5px', fontSize: 9.5 }}
            title="Lock encrypted folder"
            onClick={() => {
              setUnlockedPasswords((prev) => {
                const next = { ...prev };
                delete next[selectedFolderObj.Id];
                return next;
              });
              setUnlockedPrompts((prev) => {
                const next = { ...prev };
                delete next[selectedFolderObj.Id];
                return next;
              });
              showToast(`Locked "${selectedFolderObj.Name}"`);
            }}
          >
            <Lock size={10} />
          </button>
        )}
      </div>

      {/* Inline New Folder Form */}
      {newFolderOpen && (
        <div className="psp-sunken" style={{ padding: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: 10 }}>New Prompt Folder</div>
          <input
            type="text"
            className="psp-input"
            placeholder="Folder name..."
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            style={{ width: '100%', fontSize: 10 }}
          />
          <input
            type="password"
            className="psp-input"
            placeholder="Optional password (AES-256-GCM)..."
            value={newFolderPassword}
            onChange={(e) => setNewFolderPassword(e.target.value)}
            style={{ width: '100%', fontSize: 10 }}
          />
          <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
            <button type="button" className="psp-btn" onClick={() => setNewFolderOpen(false)}>
              Cancel
            </button>
            <button type="button" className="psp-btn psp-btn-primary" onClick={handleCreateFolder}>
              Create
            </button>
          </div>
        </div>
      )}

      {/* Inline Unlock Encrypted Folder Form */}
      {unlockTargetFolder && (
        <div className="psp-sunken" style={{ padding: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: 10 }}>
            <Lock size={10} style={{ display: 'inline', marginRight: 3 }} />
            Unlock &ldquo;{unlockTargetFolder.Name}&rdquo;
          </div>
          <input
            type="password"
            className="psp-input"
            placeholder="Enter folder password..."
            value={unlockPassInput}
            onChange={(e) => setUnlockPassInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleUnlockFolder()}
            style={{ width: '100%', fontSize: 10 }}
          />
          <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
            <button type="button" className="psp-btn" onClick={() => setUnlockTargetFolder(null)}>
              Cancel
            </button>
            <button type="button" className="psp-btn psp-btn-primary" onClick={handleUnlockFolder}>
              <Unlock size={10} /> Unlock
            </button>
          </div>
        </div>
      )}

      {/* Inline Add / Edit Prompt Form */}
      {editingPrompt && (
        <div className="psp-sunken" style={{ padding: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: 10 }}>
            {editingPrompt.promptId ? 'Edit Prompt' : 'New Prompt'}
          </div>
          <input
            type="text"
            className="psp-input"
            placeholder="Prompt title..."
            value={editingPrompt.title}
            onChange={(e) => setEditingPrompt({ ...editingPrompt, title: e.target.value })}
            style={{ width: '100%', fontSize: 10 }}
          />
          <textarea
            className="psp-input"
            rows={3}
            placeholder="Prompt content..."
            value={editingPrompt.content}
            onChange={(e) => setEditingPrompt({ ...editingPrompt, content: e.target.value })}
            style={{ width: '100%', fontSize: 10, resize: 'vertical', fontFamily: 'inherit' }}
          />
          <div style={{ display: 'flex', gap: 4, justifyContent: 'space-between' }}>
            <button
              type="button"
              className="psp-btn"
              style={{ fontSize: 9.5 }}
              title="Strip leading 'Prompt:', quotes, and markdown code fences"
              onClick={() =>
                setEditingPrompt({ ...editingPrompt, content: cleanPrompterText(editingPrompt.content) })
              }
            >
              <Sparkles size={10} /> Clean
            </button>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="psp-btn" onClick={() => setEditingPrompt(null)}>
                Cancel
              </button>
              <button type="button" className="psp-btn psp-btn-primary" onClick={handleSavePrompt}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt List with 1-Click Insert, Copy, Edit, Delete */}
      <div
        className="psp-inset"
        style={{
          background: 'var(--bg-list)',
          padding: 3,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
          maxHeight: 240,
          overflowY: 'auto',
        }}
      >
        {visibleEntries.length === 0 ? (
          <div style={{ padding: '10px 6px', textAlign: 'center', fontSize: 10, color: 'var(--text-muted)' }}>
            No matching prompts. Click + to add or import prompter_vault.json.
          </div>
        ) : (
          visibleEntries.map(({ folder, item }) => (
            <div
              key={`${folder.Id}_${item.Id}`}
              className="psp-sunken"
              style={{ padding: '4px 5px', display: 'flex', flexDirection: 'column', gap: 3 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: 10,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: 1,
                  }}
                  title={`${item.Title} (${folder.Name})`}
                >
                  {item.Title}
                </span>
                <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="psp-tool-btn"
                    style={{ width: 20, height: 18, color: '#9d5df0' }}
                    title="Insert directly into AI Generation Prompt"
                    onClick={() => handleInsertPrompt(item.Content)}
                  >
                    <Zap size={10} />
                  </button>
                  <button
                    type="button"
                    className="psp-tool-btn"
                    style={{ width: 20, height: 18 }}
                    title="Copy prompt to clipboard"
                    onClick={() => void handleCopyPrompt(item.Content)}
                  >
                    <Copy size={10} />
                  </button>
                  <button
                    type="button"
                    className="psp-tool-btn"
                    style={{ width: 20, height: 18 }}
                    title="Edit prompt"
                    onClick={() =>
                      setEditingPrompt({
                        folderId: folder.Id,
                        promptId: item.Id,
                        title: item.Title,
                        content: item.Content,
                      })
                    }
                  >
                    <Edit3 size={10} />
                  </button>
                  <button
                    type="button"
                    className="psp-tool-btn"
                    style={{ width: 20, height: 18 }}
                    title="Delete prompt"
                    onClick={() => void handleDeletePrompt(folder, item.Id)}
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              </div>
              <div
                style={{
                  fontSize: 9.5,
                  color: 'var(--text-muted)',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  lineHeight: 1.3,
                  cursor: 'pointer',
                }}
                title="Click to insert into AI Generation Prompt"
                onClick={() => handleInsertPrompt(item.Content)}
              >
                {item.Content}
              </div>
            </div>
          ))
        )}
      </div>

      {toast && (
        <div style={{ fontSize: 9.5, color: '#9d5df0', fontWeight: 700, textAlign: 'center' }}>{toast}</div>
      )}
    </div>
  );
};
