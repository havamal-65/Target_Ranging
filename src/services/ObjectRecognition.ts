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
      console.log('Loading COCO-SSD model...');
      this.model = await cocoSsd.load({
        base: 'mobilenet_v2',
      });
      this.isModelLoaded = true;
      console.log('COCO-SSD model loaded successfully');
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
      // Run full image detection
      const fullImagePromise = this.model.detect(image);

      // If a selection is provided, run detection on a high-res crop of that region for better accuracy
      let cropResults: ObjectDetectionResult[] = [];
      const useCrop = Boolean(selection);

      if (useCrop) {
        const cropInfo = this.createCropCanvas(image, selection!);
        // Only run crop detection if the crop is large enough to be useful
        if (cropInfo.canvas.width >= 32 && cropInfo.canvas.height >= 32) {
          const cropPreds = await this.model.detect(cropInfo.canvas);

          cropResults = cropPreds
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
        }
      }

      const predictions = await fullImagePromise;

      // Process full image results
      const fullResults: ObjectDetectionResult[] = predictions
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

      // Combine results
      let allResults = [...cropResults, ...fullResults];

      // Filter by selection if provided
      if (selection) {
        allResults = this.filterBySelection(allResults, selection);
      }

      // Deduplicate based on IoU to avoid double counting the same object
      return this.deduplicateResults(allResults);

    } catch (error) {
      console.error('Error detecting objects:', error);
      throw new Error('Failed to detect objects');
    }
  }

  private deduplicateResults(results: ObjectDetectionResult[]): ObjectDetectionResult[] {
    const unique: ObjectDetectionResult[] = [];

    for (const res of results) {
      let isDuplicate = false;
      for (const existing of unique) {
        if (existing.class === res.class && this.calculateIoU(existing.bbox, res.bbox) > 0.5) {
          isDuplicate = true;
          // Keep the one with higher confidence
          if (res.confidence > existing.confidence) {
            existing.confidence = res.confidence;
            existing.bbox = res.bbox;
          }
          break;
        }
      }
      if (!isDuplicate) {
        unique.push(res);
      }
    }
    return unique;
  }

  private calculateIoU(bbox1: any, bbox2: any): number {
    const x1 = Math.max(bbox1.x, bbox2.x);
    const y1 = Math.max(bbox1.y, bbox2.y);
    const x2 = Math.min(bbox1.x + bbox1.width, bbox2.x + bbox2.width);
    const y2 = Math.min(bbox1.y + bbox1.height, bbox2.y + bbox2.height);

    if (x2 < x1 || y2 < y1) return 0;

    const intersection = (x2 - x1) * (y2 - y1);
    const area1 = bbox1.width * bbox1.height;
    const area2 = bbox2.width * bbox2.height;

    return intersection / (area1 + area2 - intersection);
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
