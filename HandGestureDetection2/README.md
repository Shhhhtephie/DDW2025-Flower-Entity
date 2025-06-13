# Virtual Human Flowerman - Backend

A Python-based gesture detection system using YOLO (You Only Look Once) and OpenCV to detect hand gestures in real-time. The system communicates with a React frontend through WebSocket to create an interactive virtual human experience.

## Features

- Real-time gesture detection using YOLO
- WebSocket server for frontend communication
- Camera feed processing with OpenCV
- Object-to-gesture mapping system
- Configurable detection confidence thresholds

## Prerequisites

- Python 3.8 or higher
- Webcam or camera device
- CUDA-capable GPU (recommended for better performance)

## Installation

1. Create and activate a virtual environment (recommended):
```bash
python -m venv .venv
source .venv/bin/activate  # On Windows use: .venv\Scripts\activate
```

2. Install required packages:
```bash
pip install -r requirements.txt
```

## Running the Application

1. Start the gesture detection server:
```bash
python HandGestureDetection2/detect/train5/WebsocketFlower.py
```

The server will start and listen for WebSocket connections at:
```
ws://localhost:65432
```

## Project Structure

```
backend/
├── HandGestureDetection2/
│   └── detect/
│       └── train5/
│           └── WebsocketFlower.py  # Main server script
├── best.pt                # YOLO model weights
└── requirements.txt      # Python dependencies
```

## Gesture Detection System

The system can detect various objects and map them to gestures:
- "person" → "hello"
- "cell phone" → "reach"
- "bottle" → "reach"
- "cup" → "looking_through"

### Configuration

Key parameters in the detection system:
- Detection confidence threshold: 0.5
- Frame processing rate: 100Hz
- WebSocket port: 65432
- YOLO model configuration: conf=0.3, persist=True

## Development

### Adding New Gestures

1. Train YOLO model to recognize new objects
2. Update the gesture_mapping dictionary in WebsocketFlower.py:
```python
gesture_mapping = {
    "new_object": "new_gesture",
    # ... existing mappings
}
```

### Modifying Detection Parameters

- Adjust confidence thresholds in detect_gestures()
- Modify frame processing rate in main_server()
- Update WebSocket configuration in start_everything()

## Troubleshooting

1. Camera Issues:
   - Check if camera is properly connected
   - Verify camera index in cv2.VideoCapture(0)
   - Ensure no other application is using the camera

2. Model Detection Issues:
   - Verify model path is correct
   - Check CUDA availability for GPU acceleration
   - Adjust confidence thresholds

3. WebSocket Connection Issues:
   - Verify port 65432 is available
   - Check for firewall restrictions
   - Ensure frontend is connecting to correct WebSocket URL

## Dependencies

Main Python packages required:
- ultralytics>=8.0.0
- opencv-python>=4.8.0
- websockets>=11.0.3
- asyncio>=3.4.3

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a new Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details. 