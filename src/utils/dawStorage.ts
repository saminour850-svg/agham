import { DawProject } from '../types/daw';
import { createDemoProject } from '../data/demoProject';

const PROJECT_STORAGE_KEY = 'nagham_daw_studio_v2';

export function loadSavedProject(): DawProject {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (!raw) {
      return createDemoProject();
    }
    const parsed = JSON.parse(raw) as Partial<DawProject>;
    if (!parsed || !Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
      return createDemoProject();
    }
    const demo = createDemoProject();
    return {
      ...demo,
      ...parsed,
      bpm: Math.max(40, Math.min(240, Number(parsed.bpm) || demo.bpm)),
      bars: Math.max(1, Math.min(16, Number(parsed.bars) || 4)),
      beatsPerBar: Math.max(2, Math.min(8, Number(parsed.beatsPerBar) || 4)),
      beatUnit: parsed.beatUnit === 8 ? 8 : 4,
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : 0.85,
      snap: [0.25, 0.5, 1].includes(Number(parsed.snap))
        ? (Number(parsed.snap) as 0.25 | 0.5 | 1)
        : 0.25,
      tracks: parsed.tracks,
    };
  } catch {
    return createDemoProject();
  }
}

export function saveProjectToLocalStorage(project: DawProject): boolean {
  try {
    localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(project));
    return true;
  } catch {
    // Likely quota exceeded because of large embedded audio dataUrl; retry stripping heavy dataUrls
    try {
      const light: DawProject = {
        ...project,
        tracks: project.tracks.map((t) => ({
          ...t,
          audioClips: t.audioClips.map((c) => ({
            ...c,
            dataUrl: undefined,
          })),
        })),
      };
      localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(light));
      return false;
    } catch {
      return false;
    }
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read audio file'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
