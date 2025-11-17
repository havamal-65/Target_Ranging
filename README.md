# Target Ranging Application

A web-based application for estimating distances to objects in images using stadiametric ranging (similar to WWII submarine rangefinding methods).

## Features

- **4-Point Selection Tool**: Draw a freeform quadrilateral around objects in images
- **AI Object Recognition**: Automatically detects and classifies objects using TensorFlow.js COCO-SSD
- **Distance Calculation**: Uses stadiametric ranging with known object dimensions
- **Reference Object System**: Set a standardized object (stop sign, fire hydrant, etc.) as a reference to measure any object in the scene
- **Candidate Picker**: Choose from multiple detected objects or manually override
- **Export Results**: Export measurement data as JSON

## How It Works

The application uses stadiametric ranging principles:
1. Identify an object using AI recognition or manual selection
2. Measure its apparent size in pixels from the selection box
3. Use known real-world dimensions from the database
4. Calculate distance using the relationship: `distance = (real_size × image_height) / (apparent_size × 2 × tan(FOV/2))`

With a reference object:
- Set a standardized object (with known dimensions) as a reference
- Use its scale to calculate distance for any other object, even if not in the database

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## Technology Stack

- **React** + **TypeScript** - Frontend framework
- **Vite** - Build tool and dev server
- **TensorFlow.js** - Machine learning in the browser
- **COCO-SSD** - Object detection model

## Object Database

The application includes a database of common objects with their typical dimensions:
- People (adult, child)
- Vehicles (cars, trucks, buses, motorcycles)
- Animals (dogs, cats, birds)
- Standardized fixtures (stop signs, fire hydrants, traffic lights, license plates, curbs)
- Everyday objects (chairs, bottles, laptops, etc.)

## Usage

1. Upload an image or capture from webcam
2. Draw a 4-point box around the object you want to measure
3. Select the detected object class or manually choose from the dropdown
4. (Optional) Set a standardized object as a reference for measuring unknown objects
5. View the calculated distance and export results

## License

MIT

