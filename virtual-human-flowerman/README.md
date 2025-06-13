# Virtual Human Flowerman - Frontend

An interactive React application that displays a virtual human character responding to real-time gestures through video playback. The application uses WebSocket to communicate with a Python backend for gesture detection.

## Features

- Real-time gesture response system
- Smooth video transitions with crossfading
- State-machine driven interaction flow
- Automatic video preloading
- Responsive design
- Automatic WebSocket reconnection

## Prerequisites

- Node.js (LTS version recommended)
- npm (comes with Node.js)

## Installation


1. Install dependencies:
```bash
npm install
```

## Running the Application

1. Start the development server:
```bash
npm run dev
```

2. Open your browser and navigate to:
```
http://localhost:5173
```

Note: Make sure the backend server is running before interacting with the application.

## Project Structure

```
├── src/
│   ├── App.jsx           # Main application component
│   ├── App.css           # Styles for the application
│   ├── main.jsx         # Application entry point
│   └── useGestureWebSocket.js  # WebSocket hook
├── public/              # Video assets directory
│   ├── IDLE1.mp4
│   ├── IDLE2.mp4
│   └── ...
└── package.json        # Project dependencies and scripts
```

## Available Scripts

- `npm run dev` - Starts the development server
- `npm run build` - Builds the app for production
- `npm run preview` - Preview the production build
- `npm run lint` - Run ESLint for code quality

## Gesture Response System

The application responds to the following gestures:
- Hand-Raised
- Hand-Spread
- Heart
- Middle
- Peace
- Thumb-Up
- Thumb-Down

## Video States

The application manages several video states:
- IDLE (random selection of 3 idle animations)
- LOOKING_THROUGH (response to initial gesture)
- LISTENING2 (intermediate state)
- LOOKING_THROUGH_BACK (return to idle)
- HELLO (greeting response)

## WebSocket Connection

The application connects to the backend WebSocket server at:
```
ws://localhost:65434
```

## Development

To add new video states or gestures:

1. Add new video files to the `public` directory
2. Update the `videoSources` object in `App.jsx`
3. Add new state configurations to `sceneConfig` in `App.jsx`

## Troubleshooting

1. If videos don't load, check:
   - Video files exist in the public directory
   - Video file names match the sources in `videoSources`
   - Browser console for any errors

2. If gestures aren't being detected:
   - Verify backend server is running
   - Check WebSocket connection in browser console
   - Ensure gesture names match between frontend and backend

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a new Pull Request 