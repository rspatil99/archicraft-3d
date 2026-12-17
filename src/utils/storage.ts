import type { HouseProject } from '../types/architecture';

const STORAGE_KEY = 'archicraft_3d_projects_v1';
const ACTIVE_KEY = 'archicraft_3d_active_project_v1';

export function loadSavedProjects(): HouseProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjectToStorage(project: HouseProject): HouseProject[] {
  const existing = loadSavedProjects();
  const updated: HouseProject = { ...project, updatedAt: Date.now() };
  const idx = existing.findIndex((p) => p.id === project.id);
  const next =
    idx >= 0
      ? existing.map((p, i) => (i === idx ? updated : p))
      : [updated, ...existing];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    localStorage.setItem(ACTIVE_KEY, updated.id);
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function deleteProjectFromStorage(id: string): HouseProject[] {
  const next = loadSavedProjects().filter((p) => p.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
