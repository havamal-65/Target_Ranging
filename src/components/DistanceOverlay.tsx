import React from 'react';
import type { Quadrilateral } from '../types';

interface DistanceOverlayProps {
  selection: Quadrilateral;
  objectId: string | null;
  distance: number | null; // in meters
  imageWidth: number;
  imageHeight: number;
}

export const DistanceOverlay: React.FC<DistanceOverlayProps> = ({
  selection,
  objectId,
  distance,
  imageWidth,
  imageHeight,
}) => {
  // Calculate label position (top-right of selection)
  const getLabelPosition = (): { x: number; y: number } => {
    const xs = selection.points.map(p => p.x);
    const ys = selection.points.map(p => p.y);
    
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    
    // Position above the selection, aligned to the right
    return {
      x: maxX,
      y: minY - 10, // 10px above
    };
  };

  const formatDistance = (meters: number): string => {
    if (meters < 1) {
      return `${(meters * 100).toFixed(0)} cm`;
    } else if (meters < 1000) {
      return `~${meters.toFixed(1)} m`;
    } else {
      return `~${(meters / 1000).toFixed(2)} km`;
    }
  };

  const formatDistanceFeet = (meters: number): string => {
    const feet = meters * 3.28084;
    if (feet < 3) {
      const inches = feet * 12;
      return `~${inches.toFixed(0)} in`;
    } else if (feet < 5280) {
      return `~${feet.toFixed(1)} ft`;
    } else {
      return `~${(feet / 5280).toFixed(2)} mi`;
    }
  };

  if (!objectId && distance === null) {
    return null;
  }

  const labelPos = getLabelPosition();

  return (
    <div
      style={{
        position: 'absolute',
        left: `${(labelPos.x / imageWidth) * 100}%`,
        top: `${(labelPos.y / imageHeight) * 100}%`,
        transform: 'translate(-100%, -100%)',
        pointerEvents: 'none',
        zIndex: 10,
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          color: '#fff',
          padding: '8px 12px',
          borderRadius: '4px',
          fontSize: '14px',
          lineHeight: 1.5,
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
          textShadow: '1px 1px 2px rgba(0, 0, 0, 0.8)',
          whiteSpace: 'nowrap',
        }}
      >
        {objectId && (
          <div style={{ marginBottom: '4px' }}>
            Object: <strong style={{ color: '#FFD700', fontWeight: 'bold' }}>{objectId}</strong>
          </div>
        )}
        {distance !== null && (
          <div style={{ fontSize: '13px' }}>
            Distance: <strong style={{ color: '#4CAF50', fontWeight: 'bold' }}>{formatDistance(distance)}</strong>
            {' '}
            <span style={{ color: '#bbb', fontSize: '11px' }}>({formatDistanceFeet(distance)})</span>
          </div>
        )}
      </div>
    </div>
  );
};
