import * as cocoSsd from '@tensorflow-models/coco-ssd';
import '@tensorflow/tfjs';
import type { ObjectDetectionResult, Quadrilateral } from '../types';

/**
 * Object recognition service using COCO-SSD model
 */
export class ObjectRecognitionService {
  private model: cocoSsd.ObjectDetection | null = null;
  private isModelLoaded = false;

  /**
   * Load the COCO-SSD model
   */
  async loadModel(): Promise<void> {
    if (this.isModelLoaded && this.model) {
      return;
    }

    try {
      this.model = await cocoSsd.load({
        base: 'mobilenet_v2',
      });
      this.isModelLoaded = true;
    } catch (error) {
      console.error('Error loading COCO-SSD model:', error);
      throw new Error('Failed to load object recognition model');
    }
  }

  /**
   * Detect objects in an image
   * @param image HTMLImageElement or HTMLCanvasElement
   * @param selection Optional quadrilateral selection to filter detections
   * @param confidenceThreshold Minimum confidence score (0-1)
   */
  async detectObjects(
    image: HTMLImageElement | HTMLCanvasElement,
    selection?: Quadrilateral,
    confidenceThreshold: number = 0.3
  ): Promise<ObjectDetectionResult[]> {
    if (!this.model || !this.isModelLoaded) {
      await this.loadModel();
    }

    if (!this.model) {
      throw new Error('Model not loaded');
    }

    try {
      const predictions = await this.model.detect(image);

      // If a selection is provided, run detection on a high-res crop of that region for better accuracy
      const useCrop = Boolean(selection);
      if (useCrop) {
        const cropInfo = this.createCropCanvas(image, selection!);
        const cropPreds = await this.model.detect(cropInfo.canvas);
        let cropResults: ObjectDetectionResult[] = cropPreds
          .filter(pred => pred.score >= confidenceThreshold)
          .map(pred => ({
            class: pred.class,
            confidence: pred.score,
            bbox: {
              // Map back to original image coordinates
              x: pred.bbox[0] / cropInfo.scale + cropInfo.cropX,
              y: pred.bbox[1] / cropInfo.scale + cropInfo.cropY,
              width: pred.bbox[2] / cropInfo.scale,
              height: pred.bbox[3] / cropInfo.scale,
            },
          }));

        // Keep only those that overlap the selection bounding rect; fallback to best overall on full image
        const filtered = this.filterBySelection(cropResults, selection!);
        if (filtered.length > 0) {
          return filtered;
        }
        // Fallback: use full-image predictions
      }

      // Full-image path
      let results: ObjectDetectionResult[] = predictions
        .filter(pred => pred.score >= confidenceThreshold)
        .map(pred => ({
          class: pred.class,
          confidence: pred.score,
          bbox: {
            x: pred.bbox[0],
            y: pred.bbox[1],
            width: pred.bbox[2],
            height: pred.bbox[3],
          },
        }));

      if (selection) {
        const filtered = this.filterBySelection(results, selection);
        results = filtered.length > 0 ? filtered : results;
      }
      return results;
    } catch (error) {
      console.error('Error detecting objects:', error);
      throw new Error('Failed to detect objects');
    }
  }

  /**
   * Return top-K candidates overlapping the selection, sorted by confidence.
   */
  async getCandidatesForSelection(
    image: HTMLImageElement | HTMLCanvasElement,
    selection: Quadrilateral,
    k: number = 3,
    confidenceThreshold: number = 0.3
  ): Promise<ObjectDetectionResult[]> {
    const results = await this.detectObjects(image, selection, confidenceThreshold);
    const overlappers = this.filterBySelection(results, selection);
    const sorted = overlappers.sort((a, b) => b.confidence - a.confidence);
    return sorted.slice(0, k);
  }

  /**
   * Filter detections by selection region (using bounding-rect intersection for robustness)
   */
  private filterBySelection(
    detections: ObjectDetectionResult[],
    selection: Quadrilateral
  ): ObjectDetectionResult[] {
    // Compute selection bounding rectangle
    const xs = selection.points.map(p => p.x);
    const ys = selection.points.map(p => p.y);
    const selMinX = Math.min(...xs);
    const selMaxX = Math.max(...xs);
    const selMinY = Math.min(...ys);
    const selMaxY = Math.max(...ys);

    const intersects = (det: ObjectDetectionResult): boolean => {
      const aLeft = det.bbox.x;
      const aRight = det.bbox.x + det.bbox.width;
      const aTop = det.bbox.y;
      const aBottom = det.bbox.y + det.bbox.height;

      const bLeft = selMinX;
      const bRight = selMaxX;
      const bTop = selMinY;
      const bBottom = selMaxY;

      const noOverlap =
        aRight < bLeft ||
        aLeft > bRight ||
        aBottom < bTop ||
        aTop > bBottom;

      return !noOverlap;
    };

    // Minimum size threshold to reduce tiny false positives
    const minSize = 16; // px

    return detections
      .filter(intersects)
      .filter((d) => d.bbox.width >= minSize && d.bbox.height >= minSize);
  }

  /**
   * Create an offscreen canvas cropped to the selection bounding box, scaled up to target size.
   * Returns the canvas, crop origin, and scale factor used (to map back coordinates).
   */
  private createCropCanvas(
    source: HTMLImageElement | HTMLCanvasElement,
    selection: Quadrilateral,
    targetMax: number = 640
  ): { canvas: HTMLCanvasElement; cropX: number; cropY: number; scale: number } {
    const xs = selection.points.map(p => p.x);
    const ys = selection.points.map(p => p.y);
    const minX = Math.max(0, Math.min(...xs));
    const maxX = Math.max(...xs);
    const minY = Math.max(0, Math.min(...ys));
    const maxY = Math.max(...ys);
    const cropW = Math.max(1, maxX - minX);
    const cropH = Math.max(1, maxY - minY);

    // Scale crop to targetMax while keeping aspect ratio
    const scale = Math.min(targetMax / cropW, targetMax / cropH, 2); // limit upscale to 2x to avoid artifacts
    const outW = Math.round(cropW * scale);
    const outH = Math.round(cropH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context for crop canvas');
    }
    ctx.drawImage(
      source as HTMLImageElement,
      minX, minY, cropW, cropH,
      0, 0, outW, outH
    );
    return { canvas, cropX: minX, cropY: minY, scale };
  }

  /**
   * Get the most confident detection from a list
   */
  getBestDetection(detections: ObjectDetectionResult[]): ObjectDetectionResult | null {
    if (detections.length === 0) {
      return null;
    }

    return detections.reduce((best, current) =>
      current.confidence > best.confidence ? current : best
    );
  }
}

// Singleton instance
let recognitionInstance: ObjectRecognitionService | null = null;

/**
 * Get or create recognition service instance
 */
export function getRecognitionService(): ObjectRecognitionService {
  if (!recognitionInstance) {
    recognitionInstance = new ObjectRecognitionService();
  }
  return recognitionInstance;
}

