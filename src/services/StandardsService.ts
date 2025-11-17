import db from '../data/objectDatabase.json';

export interface PresetEntry {
  key: string;
  label: string;
  dims: { height?: number; width?: number; length?: number; depth?: number };
}

export class StandardsService {
  private database: Record<string, any>;

  constructor() {
    this.database = db as unknown as Record<string, any>;
  }

  hasClass(classId: string): boolean {
    return Boolean(this.database[classId]);
  }

  getPresetKeys(classId: string): string[] {
    const entry = this.database[classId];
    if (!entry) return [];
    // If entry directly has numeric fields, treat as single preset "default"
    const hasDirect =
      typeof entry === 'object' &&
      (entry.height || entry.width || entry.length || entry.depth);
    if (hasDirect) return ['default'];
    return Object.keys(entry);
  }

  getPresets(classId: string): PresetEntry[] {
    const entry = this.database[classId];
    if (!entry) return [];
    const keys = this.getPresetKeys(classId);
    return keys.map((k) => {
      const dims =
        k === 'default' && (entry.height || entry.width || entry.length || entry.depth)
          ? { height: entry.height, width: entry.width, length: entry.length, depth: entry.depth }
          : entry[k];
      return {
        key: k,
        label: this.formatPresetLabel(classId, k),
        dims,
      };
    });
  }

  getDims(classId: string, presetKey?: string) {
    const entry = this.database[classId];
    if (!entry) return null;
    if (!presetKey) {
      // Return default-like dims
      if (entry.default) return entry.default;
      if (entry.height || entry.width || entry.length || entry.depth) {
        return { height: entry.height, width: entry.width, length: entry.length, depth: entry.depth };
      }
      // fallback to first
      const keys = Object.keys(entry);
      return entry[keys[0]];
    }
    return entry[presetKey] || null;
  }

  private formatPresetLabel(classId: string, key: string): string {
    if (key === 'default') return 'default';
    if (classId === 'license plate' && key === 'us_standard') return 'US standard';
    if (classId === 'traffic light') {
      if (key === 'module200') return 'module 200 mm';
      if (key === 'module300') return 'module 300 mm';
    }
    return key.replace(/_/g, ' ');
  }
}

let instance: StandardsService | null = null;
export function getStandardsService(): StandardsService {
  if (!instance) instance = new StandardsService();
  return instance;
}


