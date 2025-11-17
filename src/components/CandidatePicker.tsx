import React, { useMemo } from 'react';
import type { ObjectDetectionResult } from '../types';
import { getStandardsService } from '../services/StandardsService';

interface CandidatePickerProps {
  candidates: ObjectDetectionResult[];
  onSelect: (c: ObjectDetectionResult) => void;
  onManual: (classId: string, presetKey?: string) => void;
}

export const CandidatePicker: React.FC<CandidatePickerProps> = ({
  candidates,
  onSelect,
  onManual,
}) => {
  const standards = getStandardsService();

  const manualOptions = useMemo(() => {
    const db = [
      'person',
      'car',
      'bicycle',
      'motorcycle',
      'stop sign',
      'fire hydrant',
      'license plate',
      'traffic light',
      'curb',
    ];
    return db.filter((x) => standards.hasClass(x));
  }, [standards]);

  return (
    <div style={{ background: '#f7f7f7', borderRadius: 6, padding: 12, marginTop: 8 }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>Choose object</div>
      {candidates.length > 0 ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {candidates.map((c, idx) => (
            <button
              key={`${c.class}-${idx}`}
              onClick={() => onSelect(c)}
              style={{
                padding: '8px 12px',
                borderRadius: 4,
                border: '1px solid #ddd',
                background: '#fff',
                cursor: 'pointer',
              }}
              title={`confidence ${(c.confidence * 100).toFixed(1)}%`}
            >
              {c.class} • {(c.confidence * 100).toFixed(0)}%
            </button>
          ))}
        </div>
      ) : (
        <div style={{ color: '#666', marginBottom: 8 }}>No detections overlapped your box.</div>
      )}

      <div style={{ marginTop: 10 }}>
        <span style={{ marginRight: 6 }}>Manual override:</span>
        <select
          onChange={(e) => {
            const value = e.target.value;
            if (!value) return;
            // If the class has presets, we default to its first preset; detailed preset chooser is handled in App
            onManual(value);
          }}
          defaultValue=""
          style={{ padding: '6px 10px' }}
        >
          <option value="" disabled>
            Select a class…
          </option>
          {manualOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};


