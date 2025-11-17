import React, { useRef, useState, useCallback } from 'react';

interface MediaInputProps {
  onImageLoad: (image: HTMLImageElement) => void;
  onVideoLoad?: (video: HTMLVideoElement) => void;
  onError?: (error: string) => void;
}

const dropZoneStyle: React.CSSProperties = {
  border: '2px dashed #ccc',
  borderRadius: '8px',
  padding: '40px',
  textAlign: 'center',
  backgroundColor: '#f9f9f9',
  transition: 'all 0.3s ease',
};

const dropZoneDraggingStyle: React.CSSProperties = {
  ...dropZoneStyle,
  borderColor: '#4CAF50',
  backgroundColor: '#e8f5e9',
};

const inputActionsStyle: React.CSSProperties = {
  display: 'flex',
  gap: '10px',
  justifyContent: 'center',
  marginBottom: '10px',
};

const btnStyle: React.CSSProperties = {
  padding: '10px 20px',
  border: 'none',
  borderRadius: '4px',
  cursor: 'pointer',
  fontSize: '14px',
  transition: 'background-color 0.2s',
};

const btnPrimaryStyle: React.CSSProperties = {
  ...btnStyle,
  backgroundColor: '#2196F3',
  color: 'white',
};

const btnSecondaryStyle: React.CSSProperties = {
  ...btnStyle,
  backgroundColor: '#4CAF50',
  color: 'white',
};

export const MediaInput: React.FC<MediaInputProps> = ({
  onImageLoad,
  onVideoLoad,
  onError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileSelect = useCallback(
    (file: File) => {
      const reader = new FileReader();
      const fileType = file.type;

      if (fileType.startsWith('image/')) {
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            onImageLoad(img);
          };
          img.onerror = () => {
            onError?.('Failed to load image');
          };
          img.src = e.target?.result as string;
        };
        reader.readAsDataURL(file);
      } else if (fileType.startsWith('video/')) {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
          video.currentTime = 0;
          onVideoLoad?.(video);
        };
        video.onerror = () => {
          onError?.('Failed to load video');
        };
        video.src = URL.createObjectURL(file);
      } else {
        onError?.('Unsupported file type. Please select an image or video.');
      }
    },
    [onImageLoad, onVideoLoad, onError]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleWebcamCapture = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();

      video.onloadedmetadata = () => {
        // Capture a frame
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0);
          const img = new Image();
          img.onload = () => {
            onImageLoad(img);
            stream.getTracks().forEach(track => track.stop());
          };
          img.src = canvas.toDataURL();
        }
      };
    } catch (error) {
      onError?.('Failed to access webcam');
      console.error('Webcam error:', error);
    }
  };

  return (
    <div style={{ width: '100%', marginBottom: '20px' }}>
      <div
        style={isDragging ? dropZoneDraggingStyle : dropZoneStyle}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileInputChange}
          style={{ display: 'none' }}
        />
        
        <div style={inputActionsStyle}>
          <button
            onClick={() => fileInputRef.current?.click()}
            style={btnPrimaryStyle}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#0b7dda';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#2196F3';
            }}
          >
            Upload Image/Video
          </button>
          <button
            onClick={handleWebcamCapture}
            style={btnSecondaryStyle}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#45a049';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#4CAF50';
            }}
          >
            Capture from Webcam
          </button>
        </div>

        <p style={{ color: '#666', fontSize: '14px', margin: 0 }}>
          Drag and drop an image or video here, or click to browse
        </p>
      </div>
    </div>
  );
};
