#!/bin/bash

# Hand Gesture Detection CLI Runner
# This script provides easy access to the gesture detection system

echo "==============================================="
echo "Hand Gesture Detection System"
echo "==============================================="
echo

# Check if Python is available
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python 3 is not installed or not in PATH"
    echo "Please install Python 3.8+ and try again"
    exit 1
fi

# Check if the model file exists
if [ ! -f "weights/best.pt" ]; then
    echo "ERROR: Model file not found at weights/best.pt"
    echo "Please ensure the model weights are in the correct location"
    exit 1
fi

show_menu() {
    echo
    echo "Available Options:"
    echo "1. Live Webcam Detection"
    echo "2. Start WebSocket Server"
    echo "3. Test Camera and Model" 
    echo "4. Process Image File"
    echo "5. Process Video File"
    echo "6. Show Help"
    echo "7. Exit"
    echo
}

show_help() {
    echo
    echo "==============================================="
    echo "Hand Gesture Detection CLI Help"
    echo "==============================================="
    echo
    echo "This system detects 7 hand gestures:"
    echo "- Hand-Raised    - Peace"
    echo "- Hand-Spread    - Thumb-Up"  
    echo "- Heart          - Thumb-Down"
    echo "- Middle"
    echo
    echo "Detection Zone:"
    echo "- Only gestures inside the green zone are detected"
    echo "- Red overlay shows ignored areas"
    echo "- Green boxes = valid detections"
    echo "- Yellow boxes = low confidence"
    echo "- Red boxes = outside detection zone"
    echo
    echo "Manual Usage:"
    echo "  python3 gesture_cli.py webcam                    # Live detection"
    echo "  python3 gesture_cli.py image path/to/image.jpg   # Process image"
    echo "  python3 gesture_cli.py video path/to/video.mp4   # Process video"
    echo "  python3 gesture_cli.py server                    # WebSocket server"
    echo "  python3 gesture_cli.py test                      # Test system"
    echo
    echo "Optional Parameters:"
    echo "  -c 0.5                    # Set confidence threshold"
    echo "  --camera 1                # Use different camera"
    echo "  -o output.jpg             # Save output"
    echo "  --port 8080               # Change server port"
    echo
}

while true; do
    show_menu
    read -p "Enter your choice (1-7): " choice
    
    case $choice in
        1)
            echo
            echo "Starting live webcam detection..."
            echo "Press 'q' to quit, 's' to save frame, 'r' to toggle detection zone"
            echo
            python3 gesture_cli.py webcam
            ;;
        2)
            echo
            echo "Starting WebSocket server..."
            echo "Server will be available at ws://localhost:65434"
            echo "Press Ctrl+C to stop the server"
            echo
            python3 gesture_cli.py server
            ;;
        3)
            echo
            echo "Testing camera and model..."
            echo
            python3 gesture_cli.py test
            echo
            read -p "Press Enter to continue..."
            ;;
        4)
            echo
            read -p "Enter path to image file: " imagepath
            if [ -z "$imagepath" ]; then
                echo "No file specified."
                continue
            fi
            echo "Processing image: $imagepath"
            python3 gesture_cli.py image "$imagepath"
            echo
            read -p "Press Enter to continue..."
            ;;
        5)
            echo
            read -p "Enter path to video file: " videopath
            if [ -z "$videopath" ]; then
                echo "No file specified."
                continue
            fi
            read -p "Enter output path (optional, press Enter to skip): " outputpath
            if [ -z "$outputpath" ]; then
                echo "Processing video: $videopath"
                python3 gesture_cli.py video "$videopath"
            else
                echo "Processing video: $videopath -> $outputpath"
                python3 gesture_cli.py video "$videopath" -o "$outputpath"
            fi
            echo
            read -p "Press Enter to continue..."
            ;;
        6)
            show_help
            read -p "Press Enter to continue..."
            ;;
        7)
            echo
            echo "Thank you for using Hand Gesture Detection!"
            exit 0
            ;;
        *)
            echo "Invalid choice. Please try again."
            ;;
    esac
done 