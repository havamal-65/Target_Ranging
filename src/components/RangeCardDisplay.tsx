import React, { useRef, useEffect, useState } from 'react';
import type { RangeCard } from '../types';

interface RangeCardDisplayProps {
  rangeCard: RangeCard;
  image: HTMLImageElement | null;
  onExport?: (format: 'json' | 'text' | 'image') => void;
}

const RangeCardDisplay: React.FC<RangeCardDisplayProps> = ({ rangeCard, image, onExport }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activeTab, setActiveTab] = useState<'table' | 'image'>('table');

  // Draw annotated image with bounding boxes and labels
  useEffect(() => {
    if (!canvasRef.current || !image) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size to match image
    canvas.width = image.width;
    canvas.height = image.height;

    // Draw image
    ctx.drawImage(image, 0, 0);

    // Draw each detection
    rangeCard.entries.forEach((entry, idx) => {
      const { boundingBox, objectType, distance, azimuth } = entry;

      // Draw bounding box
      ctx.strokeStyle = distance !== null ? '#00ff00' : '#ffaa00';
      ctx.lineWidth = 3;
      ctx.strokeRect(boundingBox.x, boundingBox.y, boundingBox.width, boundingBox.height);

      // Prepare label text
      const distanceText = distance
        ? `${distance.toFixed(1)}m (${(distance * 3.28084).toFixed(0)}ft)`
        : 'Unknown';
      const azimuthText = azimuth > 0 ? `+${azimuth}°` : `${azimuth}°`;
      const label = `${idx + 1}. ${objectType}\n${distanceText}\n${azimuthText}`;

      // Draw label background
      const lines = label.split('\n');
      const lineHeight = 16;
      const padding = 4;
      const textWidth = Math.max(...lines.map(line => ctx.measureText(line).width));

      const labelX = boundingBox.x;
      const labelY = boundingBox.y - lines.length * lineHeight - padding * 2;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(
        labelX,
        labelY,
        textWidth + padding * 2,
        lines.length * lineHeight + padding * 2
      );

      // Draw label text
      ctx.fillStyle = '#ffffff';
      ctx.font = '14px monospace';
      lines.forEach((line, lineIdx) => {
        ctx.fillText(line, labelX + padding, labelY + padding + (lineIdx + 1) * lineHeight);
      });

      // Draw center point
      ctx.fillStyle = '#ff0000';
      ctx.beginPath();
      ctx.arc(entry.center.x, entry.center.y, 5, 0, 2 * Math.PI);
      ctx.fill();
    });
  }, [rangeCard, image]);

  const formatDistance = (distance: number | null) => {
    if (distance === null) return 'Unknown';
    const meters = distance.toFixed(1);
    const feet = (distance * 3.28084).toFixed(0);
    const miles = distance > 1000 ? ` (${(distance / 1609.34).toFixed(2)}mi)` : '';
    return `${meters}m / ${feet}ft${miles}`;
  };

  const formatAzimuth = (azimuth: number) => {
    const sign = azimuth >= 0 ? '+' : '';
    return `${sign}${azimuth}°`;
  };

  const handleExport = (format: 'json' | 'text' | 'image') => {
    if (onExport) {
      onExport(format);
    }
  };

  const handleDownloadImage = () => {
    if (!canvasRef.current) return;

    const link = document.createElement('a');
    link.download = `range-card-${new Date().getTime()}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const validEntries = rangeCard.entries.filter(e => e.distance !== null);
  const unknownEntries = rangeCard.entries.filter(e => e.distance === null);

  return (
    <div style={{
      marginTop: '20px',
      padding: '20px',
      backgroundColor: '#f5f5f5',
      borderRadius: '8px',
      border: '2px solid #333'
    }}>
      <div style={{ marginBottom: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Range Card</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => setActiveTab('table')}
            style={{
              padding: '8px 16px',
              backgroundColor: activeTab === 'table' ? '#007bff' : '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Table View
          </button>
          <button
            onClick={() => setActiveTab('image')}
            style={{
              padding: '8px 16px',
              backgroundColor: activeTab === 'image' ? '#007bff' : '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Image View
          </button>
        </div>
      </div>

      {/* Metadata */}
      <div style={{
        marginBottom: '15px',
        padding: '10px',
        backgroundColor: '#fff',
        borderRadius: '4px',
        fontFamily: 'monospace',
        fontSize: '14px'
      }}>
        <div><strong>Generated:</strong> {new Date(rangeCard.timestamp).toLocaleString()}</div>
        <div><strong>Total Objects:</strong> {rangeCard.totalObjects} ({validEntries.length} with known distance, {unknownEntries.length} unknown)</div>
        <div><strong>Field of View:</strong> {rangeCard.metadata.fov}°</div>
        <div><strong>Image Size:</strong> {rangeCard.imageWidth} × {rangeCard.imageHeight}px</div>
      </div>

      {/* Export Buttons */}
      <div style={{ marginBottom: '15px', display: 'flex', gap: '10px' }}>
        <button
          onClick={() => handleExport('json')}
          style={{
            padding: '8px 16px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Export JSON
        </button>
        <button
          onClick={() => handleExport('text')}
          style={{
            padding: '8px 16px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Export Text
        </button>
        <button
          onClick={handleDownloadImage}
          style={{
            padding: '8px 16px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        >
          Download Annotated Image
        </button>
      </div>

      {/* Content */}
      {activeTab === 'table' ? (
        <>
          {/* Valid distances table */}
          {validEntries.length > 0 && (
            <>
              <h3 style={{ marginTop: '20px', marginBottom: '10px' }}>Objects with Known Distance</h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  backgroundColor: '#fff',
                  fontFamily: 'monospace',
                  fontSize: '13px'
                }}>
                  <thead>
                    <tr style={{ backgroundColor: '#333', color: 'white' }}>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>ID</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Object</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Distance</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Azimuth</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Elevation</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Confidence</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Method</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validEntries.map((entry, idx) => (
                      <tr key={entry.id} style={{ backgroundColor: idx % 2 === 0 ? '#f9f9f9' : '#fff' }}>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{idx + 1}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{entry.objectType}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{formatDistance(entry.distance)}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{formatAzimuth(entry.azimuth)}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{entry.elevation.toUpperCase()}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{(entry.confidence * 100).toFixed(0)}%</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{entry.estimationMethod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Unknown distances table */}
          {unknownEntries.length > 0 && (
            <>
              <h3 style={{ marginTop: '20px', marginBottom: '10px', color: '#856404' }}>Objects with Unknown Distance</h3>
              <p style={{ fontSize: '14px', color: '#856404', fontStyle: 'italic' }}>
                These objects were detected but have no standard dimensions in the database.
              </p>
              <div style={{ overflowX: 'auto' }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  backgroundColor: '#fff3cd',
                  fontFamily: 'monospace',
                  fontSize: '13px'
                }}>
                  <thead>
                    <tr style={{ backgroundColor: '#856404', color: 'white' }}>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>ID</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Object</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Azimuth</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Elevation</th>
                      <th style={{ padding: '10px', textAlign: 'left', border: '1px solid #ddd' }}>Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unknownEntries.map((entry, idx) => (
                      <tr key={entry.id} style={{ backgroundColor: idx % 2 === 0 ? '#fff3cd' : '#ffe69c' }}>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{validEntries.length + idx + 1}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{entry.objectType}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{formatAzimuth(entry.azimuth)}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{entry.elevation.toUpperCase()}</td>
                        <td style={{ padding: '8px', border: '1px solid #ddd' }}>{(entry.confidence * 100).toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      ) : (
        <div style={{ backgroundColor: '#fff', padding: '10px', borderRadius: '4px' }}>
          <canvas
            ref={canvasRef}
            style={{
              maxWidth: '100%',
              height: 'auto',
              display: 'block',
              margin: '0 auto'
            }}
          />
          <div style={{ marginTop: '10px', fontSize: '14px', textAlign: 'center', color: '#666' }}>
            <strong>Legend:</strong> Green boxes = known distance | Orange boxes = unknown distance | Red dots = object centers
          </div>
        </div>
      )}
    </div>
  );
};

export default RangeCardDisplay;
