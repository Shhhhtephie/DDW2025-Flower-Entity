# Hand Gesture Detection CLI Setup Guide

## Quick Start

### Windows Users
1. **Double-click** `run_gesture_detection.bat` for an interactive menu
2. **Or use command line**: `python gesture_cli.py webcam`

### Linux/Mac Users  
1. **Run**: `bash run_gesture_detection.sh` for an interactive menu
2. **Or use command line**: `python3 gesture_cli.py webcam`

## Installation

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Verify Model File
Ensure `weights/best.pt` exists in the current directory.

### 3. Test Installation
```bash
python gesture_cli.py test
```

## Usage Modes

### 🎥 Live Webcam Detection
```bash
python gesture_cli.py webcam
```
- Shows live camera feed with gesture detection
- Press 'q' to quit, 's' to save frame, 'r' to toggle detection zone
- Detects gestures only inside the green detection zone

### 📷 Process Single Image
```bash
python gesture_cli.py image path/to/image.jpg
python gesture_cli.py image path/to/image.jpg -o result.jpg  # Save result
```

### 🎬 Process Video File
```bash
python gesture_cli.py video path/to/video.mp4
python gesture_cli.py video path/to/video.mp4 -o output.mp4  # Save processed video
```

### 🌐 WebSocket Server Mode
```bash
python gesture_cli.py server
```
- Starts server at `ws://localhost:65434`
- Sends real-time gesture data as JSON
- Compatible with React frontend

### 🔧 Test System
```bash
python gesture_cli.py test
```
- Tests camera connectivity
- Verifies model loading
- Shows available gesture classes

## Advanced Options

### Confidence Threshold
```bash
python gesture_cli.py webcam -c 0.7  # Higher confidence (fewer false positives)
python gesture_cli.py webcam -c 0.3  # Lower confidence (more detections)
```

### Different Camera
```bash
python gesture_cli.py webcam --camera 1  # Use camera index 1
```

### Custom Server Settings
```bash
python gesture_cli.py server --host 0.0.0.0 --port 8080
```

### Custom Model
```bash
python gesture_cli.py webcam --model path/to/custom_model.pt
```

## Supported Gestures

1. **Hand-Raised** - Open palm raised up
2. **Hand-Spread** - Fingers spread wide  
3. **Heart** - Heart shape with hands
4. **Middle** - Middle finger extended
5. **Peace** - V-sign with two fingers
6. **Thumb-Up** - Thumb pointing up
7. **Thumb-Down** - Thumb pointing down

## Visual Interface

### Detection Zone
- **Green rectangle**: Active detection area
- **Red overlay**: Areas where gestures are ignored
- Only gestures inside the green zone count as valid

### Bounding Boxes
- 🟢 **Green**: Valid detections (in zone + high confidence)
- 🟡 **Yellow**: In-zone but low confidence  
- 🔴 **Red**: Outside detection zone (ignored)

## Keyboard Controls

### Webcam Mode
- **'q'**: Quit application
- **'s'**: Save current frame as image
- **'r'**: Toggle detection zone display

### Server Mode
- **'q'**: Quit server (in preview window)
- **Ctrl+C**: Stop server

## WebSocket Message Format

```json
{
  "action": "Thumb-Up",
  "confidence": 0.87,
  "bbox": [100, 200, 300, 400],
  "timestamp": 1701234567.89
}
```

## Troubleshooting

### Common Issues

**Camera not detected:**
```bash
python gesture_cli.py test
```
Try different camera indices: `--camera 1`, `--camera 2`

**Model not found:**
- Ensure `weights/best.pt` exists
- Check file permissions
- Verify file is not corrupted

**Poor detection:**
- Ensure good lighting
- Position hand fully inside green detection zone
- Adjust confidence with `-c` parameter

**Performance issues:**
- Close other applications using camera
- Reduce camera resolution (edit `gesture_cli.py`)
- Use GPU acceleration if available

### Windows Specific

**Port already in use:**
```cmd
taskkill /F /IM python.exe
```

**Firewall blocking:**
- Allow Python through Windows Defender Firewall

### Linux/Mac Specific

**Permission denied:**
```bash
chmod +x run_gesture_detection.sh
```

**Camera permission (Mac):**
- Grant camera access in System Preferences > Security & Privacy

## Dependencies

- Python 3.8+
- ultralytics (YOLO v8)
- opencv-python
- websockets
- numpy
- torch
- torchvision

## File Structure

```
detect/train5/
├── gesture_cli.py              # Main CLI script
├── run_gesture_detection.bat   # Windows runner
├── run_gesture_detection.sh    # Linux/Mac runner  
├── requirements.txt            # Python dependencies
├── weights/
│   └── best.pt                # YOLO model weights
└── SETUP.md                   # This guide
``` 