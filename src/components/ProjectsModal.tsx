import React, { useRef } from 'react';
import {
  Box,
  Download,
  FileJson,
  FolderOpen,
  Image,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { HouseProject } from '../types/architecture';
import { PROJECT_PRESETS } from '../data/presets';
import { downloadBlob } from '../utils/storage';

interface ProjectsModalProps {
  isOpen: boolean;
  currentProject: HouseProject;
  savedProjects: HouseProject[];
  onClose: () => void;
  onLoadProject: (project: HouseProject) => void;
  onDeleteSaved: (id: string) => void;
  onExportGLB: () => void;
  onExportOBJ: () => void;
  onExport2DPNG: () => void;
  onExport3DPNG: () => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  isOpen,
  currentProject,
  savedProjects,
  onClose,
  onLoadProject,
  onDeleteSaved,
  onExportGLB,
  onExportOBJ,
  onExport2DPNG,
  onExport3DPNG,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleExportJSON = () => {
    const json = JSON.stringify(currentProject, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    downloadBlob(blob, `${currentProject.name.replace(/\s+/g, '_')}.archicraft.json`);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as HouseProject;
        if (parsed && Array.isArray(parsed.floors) && parsed.structure) {
          onLoadProject({ ...parsed, id: `imported_${Date.now()}`, updatedAt: Date.now() });
          onClose();
        }
      } catch {
        // Invalid file
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <span className="eyebrow">Workspace &amp; Exports</span>
            <h2>Projects, Templates &amp; 3D Export</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Export section */}
          <div className="modal-section">
            <h3>Export Current Design</h3>
            <div className="export-grid">
              <button type="button" className="export-tile" onClick={onExportGLB}>
                <Box size={18} />
                <div>
                  <strong>3D Model (.GLB)</strong>
                  <span>Blender / Unity / AR</span>
                </div>
              </button>
              <button type="button" className="export-tile" onClick={onExportOBJ}>
                <Download size={18} />
                <div>
                  <strong>3D Mesh (.OBJ)</strong>
                  <span>CAD / SketchUp</span>
                </div>
              </button>
              <button type="button" className="export-tile" onClick={onExport3DPNG}>
                <Image size={18} />
                <div>
                  <strong>3D Render (.PNG)</strong>
                  <span>Current camera view</span>
                </div>
              </button>
              <button type="button" className="export-tile" onClick={onExport2DPNG}>
                <Image size={18} />
                <div>
                  <strong>2D Blueprint (.PNG)</strong>
                  <span>Active floor plan</span>
                </div>
              </button>
              <button type="button" className="export-tile" onClick={handleExportJSON}>
                <FileJson size={18} />
                <div>
                  <strong>Project File (.JSON)</strong>
                  <span>Backup or share</span>
                </div>
              </button>
              <button
                type="button"
                className="export-tile"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={18} />
                <div>
                  <strong>Import (.JSON)</strong>
                  <span>Load project file</span>
                </div>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={handleImportJSON}
              />
            </div>
          </div>

          {/* Starter Templates */}
          <div className="modal-section">
            <h3>Architectural Starter Templates</h3>
            <div className="preset-grid">
              {PROJECT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="preset-card"
                  onClick={() => {
                    onLoadProject({ ...preset.create(), id: `proj_${Date.now()}` });
                    onClose();
                  }}
                >
                  <div className="preset-top">
                    <strong>{preset.title}</strong>
                    <span className="tag-pill">{preset.plotTag}</span>
                  </div>
                  <p>{preset.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Saved Projects */}
          <div className="modal-section">
            <h3>Saved On Device ({savedProjects.length})</h3>
            {savedProjects.length === 0 ? (
              <p className="empty-hint">
                Click Save in the top bar anytime to keep multiple custom house designs here.
              </p>
            ) : (
              <div className="saved-list">
                {savedProjects.map((sp) => (
                  <div key={sp.id} className="saved-row">
                    <button
                      type="button"
                      className="saved-row-main"
                      onClick={() => {
                        onLoadProject(sp);
                        onClose();
                      }}
                    >
                      <FolderOpen size={15} />
                      <div>
                        <strong>{sp.name}</strong>
                        <span>
                          {sp.structure.plotWidth}×{sp.structure.plotDepth} ft · {sp.floors.length}{' '}
                          floor{sp.floors.length > 1 ? 's' : ''} ·{' '}
                          {new Date(sp.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => onDeleteSaved(sp.id)}
                      title="Delete saved project"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
