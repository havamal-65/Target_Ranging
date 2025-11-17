import React, { useRef, useEffect, useState } from 'react';
import type { Point, Quadrilateral } from '../types';
import { distance } from '../utils/math';

interface QuadrilateralSelectorProps {
  image: HTMLImageElement;
  onSelectionChange: (selection: Quadrilateral | null) => void;
  enabled?: boolean;
}

const POINT_RADIUS = 8;
const HIT_THRESHOLD = 15;
const DEFAULT_COLOR = 'rgba(255, 200, 0, 0.3)';
const BORDER_COLOR = '#FFD700';
const BORDER_WIDTH = 3;

export const QuadrilateralSelector: React.FC<QuadrilateralSelectorProps> = ({
  image,
  onSelectionChange,
  enabled = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [isComplete, setIsComplete] = useState(false);

  // Initialize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;

    canvas.width = image.width;
    canvas.height = image.height;

    // Draw image
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
    }
  }, [image]);

  // Draw selection
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Redraw image
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);

    if (points.length === 0) return;

    // Draw polygon
    if (points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      if (points.length === 4) {
        ctx.closePath();
      }

      // Fill
      ctx.fillStyle = DEFAULT_COLOR;
      ctx.fill();

      // Border
      ctx.strokeStyle = BORDER_COLOR;
      ctx.lineWidth = BORDER_WIDTH;
      ctx.stroke();
    }

    // Draw points
    points.forEach((point) => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, POINT_RADIUS, 0, 2 * Math.PI);
      ctx.fillStyle = BORDER_COLOR;
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }, [points, image]);

  // Notify parent of selection changes
  useEffect(() => {
    if (points.length === 4 && isComplete) {
      const quad: Quadrilateral = {
        points: [points[0], points[1], points[2], points[3]],
      };
      onSelectionChange(quad);
    } else {
      onSelectionChange(null);
    }
  }, [points, isComplete, onSelectionChange]);

  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const findPointNear = (clickPoint: Point): number | null => {
    for (let i = 0; i < points.length; i++) {
      const d = distance(clickPoint, points[i]);
      if (d < HIT_THRESHOLD) {
        return i;
      }
    }
    return null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!enabled || isComplete) return;

    const clickPoint = getCanvasPoint(e);
    const nearIndex = findPointNear(clickPoint);

    if (nearIndex !== null) {
      // Clicked on existing point - start dragging or complete if it's the first point
      if (nearIndex === 0 && points.length === 4) {
        setIsComplete(true);
      }
      setDraggingIndex(nearIndex);
      return;
    }

    // Add new point if not complete
    if (points.length < 4) {
      setPoints([...points, clickPoint]);
      if (points.length === 3) {
        // Fourth point added
        setIsComplete(true);
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!enabled || draggingIndex === null) return;

    const movePoint = getCanvasPoint(e);
    const newPoints = [...points];
    newPoints[draggingIndex] = movePoint;
    setPoints(newPoints);
  };

  const handleMouseUp = () => {
    setDraggingIndex(null);
  };

  const handleReset = () => {
    setPoints([]);
    setIsComplete(false);
    setDraggingIndex(null);
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          maxWidth: '100%',
          height: 'auto',
          cursor: enabled ? (isComplete ? 'default' : 'crosshair') : 'default',
        }}
      />
      {enabled && (
        <div style={{ marginTop: '10px', textAlign: 'center' }}>
          {points.length > 0 && (
            <button
              onClick={handleReset}
              style={{
                padding: '8px 16px',
                backgroundColor: '#f44336',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#da190b';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#f44336';
              }}
            >
              Reset Selection
            </button>
          )}
          {points.length < 4 && (
            <p style={{ color: '#666', fontSize: '14px', margin: '5px 0' }}>
              Click to place point {points.length + 1} of 4
            </p>
          )}
          {points.length === 4 && !isComplete && (
            <p style={{ color: '#666', fontSize: '14px', margin: '5px 0' }}>
              Click the first point again to complete, or drag points to adjust
            </p>
          )}
        </div>
      )}
    </div>
  );
};
