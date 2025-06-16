#!/usr/bin/env python3
"""
Hand Gesture Detection CLI
A comprehensive command line interface for hand gesture detection using YOLO v8.

Usage:
    python gesture_cli.py webcam               # Live webcam detection
    python gesture_cli.py image <path>         # Detect gestures in image
    python gesture_cli.py video <path>         # Process video file
    python gesture_cli.py server               # Start WebSocket server
    python gesture_cli.py test                 # Test camera and model
"""

import argparse
import asyncio
import cv2
import json
import os
import sys
import time
from pathlib import Path
from ultralytics import YOLO
import websockets

# Add current directory to path for imports
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

class GestureDetector:
    def __init__(self, model_path="weights/best.pt", confidence=0.45):
        """Initialize the gesture detector."""
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"Model file not found: {model_path}")
        
        print(f"Loading YOLO model from {model_path}...")
        self.model = YOLO(model_path)
        self.confidence = confidence
        
        print(f"Model loaded successfully!")
        print(f"Available classes: {self.model.names}")
        print(f"Number of classes: {len(self.model.names)}")
        print(f"Confidence threshold: {confidence}")
        print("-" * 50)
        
        # Detection zone configuration
        self.detection_zone = {
            'x_start': 0.2,  # 20% from left edge
            'y_start': 0.15, # 15% from top edge  
            'x_end': 0.8,    # 80% from left edge
            'y_end': 0.85    # 85% from top edge
        }
    
    def get_camera(self, camera_id=0):
        """Get camera with optimized settings."""
        cap = cv2.VideoCapture(camera_id)
        if not cap.isOpened():
            # Try different camera indices
            for idx in range(3):
                cap = cv2.VideoCapture(idx)
                if cap.isOpened():
                    print(f"Using camera index {idx}")
                    break
                cap.release()
            else:
                raise RuntimeError("Could not open any camera!")
        
        # Optimize camera settings
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        cap.set(cv2.CAP_PROP_FPS, 30)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        
        return cap
    
    def is_detection_in_zone(self, bbox, frame_width, frame_height):
        """Check if detection is within the detection zone."""
        zone_x1 = int(self.detection_zone['x_start'] * frame_width)
        zone_y1 = int(self.detection_zone['y_start'] * frame_height)
        zone_x2 = int(self.detection_zone['x_end'] * frame_width)
        zone_y2 = int(self.detection_zone['y_end'] * frame_height)
        
        det_center_x = (bbox[0] + bbox[2]) / 2
        det_center_y = (bbox[1] + bbox[3]) / 2
        
        return (zone_x1 <= det_center_x <= zone_x2 and 
                zone_y1 <= det_center_y <= zone_y2)
    
    def draw_detection_zone(self, frame):
        """Draw detection zone with overlay."""
        height, width = frame.shape[:2]
        
        zone_x1 = int(self.detection_zone['x_start'] * width)
        zone_y1 = int(self.detection_zone['y_start'] * height)
        zone_x2 = int(self.detection_zone['x_end'] * width)
        zone_y2 = int(self.detection_zone['y_end'] * height)
        
        # Create overlay for areas outside detection zone
        overlay = frame.copy()
        
        # Draw red rectangles for areas outside detection zone
        cv2.rectangle(overlay, (0, 0), (width, zone_y1), (0, 0, 255), -1)
        cv2.rectangle(overlay, (0, zone_y2), (width, height), (0, 0, 255), -1)
        cv2.rectangle(overlay, (0, zone_y1), (zone_x1, zone_y2), (0, 0, 255), -1)
        cv2.rectangle(overlay, (zone_x2, zone_y1), (width, zone_y2), (0, 0, 255), -1)
        
        # Apply transparency
        alpha = 0.3
        cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)
        
        # Draw detection zone border
        cv2.rectangle(frame, (zone_x1, zone_y1), (zone_x2, zone_y2), (0, 255, 0), 3)
        
        # Add zone label
        label = "DETECTION ZONE"
        label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)[0]
        label_x = zone_x1
        label_y = zone_y1 - 15
        
        cv2.rectangle(frame, (label_x - 5, label_y - label_size[1] - 5), 
                      (label_x + label_size[0] + 5, label_y + 5), (0, 0, 0), -1)
        cv2.putText(frame, label, (label_x, label_y), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        
        return frame
    
    def detect_and_annotate(self, frame, draw_zone=True, show_all_detections=True):
        """Detect gestures and annotate frame."""
        if draw_zone:
            frame = self.draw_detection_zone(frame)
        
        frame_height, frame_width = frame.shape[:2]
        results = self.model.track(frame, conf=0.25, persist=True)
        
        detections = []
        
        for result in results:
            if result.boxes is not None:
                boxes = result.boxes
                
                for box in boxes:
                    confidence = float(box.conf[0])
                    cls_id = int(box.cls[0])
                    action = self.model.names[cls_id]
                    bbox = box.xyxy[0].tolist()
                    
                    in_zone = self.is_detection_in_zone(bbox, frame_width, frame_height)
                    
                    # Store detection info
                    detection_info = {
                        'action': action,
                        'confidence': confidence,
                        'bbox': bbox,
                        'in_zone': in_zone,
                        'valid': in_zone and confidence >= self.confidence
                    }
                    detections.append(detection_info)
                    
                    # Draw detection box
                    x1, y1, x2, y2 = map(int, bbox)
                    
                    if show_all_detections or detection_info['valid']:
                        if detection_info['valid']:
                            color = (0, 255, 0)  # Green for valid
                            thickness = 3
                            label = f"{action} {confidence:.2f} ✓"
                        elif in_zone:
                            color = (0, 255, 255)  # Yellow for low confidence
                            thickness = 2
                            label = f"{action} {confidence:.2f} (low conf)"
                        else:
                            color = (0, 0, 255)  # Red for outside zone
                            thickness = 2
                            label = f"{action} {confidence:.2f} (outside zone)"
                        
                        cv2.rectangle(frame, (x1, y1), (x2, y2), color, thickness)
                        
                        # Draw label background
                        label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)[0]
                        cv2.rectangle(frame, (x1, y1 - label_size[1] - 10), 
                                    (x1 + label_size[0], y1), color, -1)
                        cv2.putText(frame, label, (x1, y1 - 5), 
                                  cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
        return frame, detections

def webcam_mode(detector, camera_id=0, save_output=None):
    """Live webcam detection mode."""
    print("Starting webcam detection...")
    print("Press 'q' to quit, 's' to save current frame, 'r' to toggle zone")
    
    cap = detector.get_camera(camera_id)
    frame_count = 0
    show_zone = True
    
    # Video writer for saving
    video_writer = None
    if save_output:
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        video_writer = cv2.VideoWriter(save_output, fourcc, 20.0, (640, 480))
    
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                print("Failed to read frame")
                break
            
            frame_count += 1
            
            # Process every 3rd frame for performance
            if frame_count % 3 == 0:
                frame, detections = detector.detect_and_annotate(frame, draw_zone=show_zone)
                
                # Print valid detections
                valid_detections = [d for d in detections if d['valid']]
                if valid_detections:
                    for det in valid_detections:
                        print(f"Detected: {det['action']} (confidence: {det['confidence']:.2f})")
            
            # Add frame info
            cv2.putText(frame, f"Frame: {frame_count}", (10, 30), 
                       cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
            
            cv2.imshow('Gesture Detection', frame)
            
            if video_writer:
                video_writer.write(frame)
            
            key = cv2.waitKey(1) & 0xFF
            if key == ord('q'):
                break
            elif key == ord('s'):
                timestamp = int(time.time())
                filename = f"gesture_frame_{timestamp}.jpg"
                cv2.imwrite(filename, frame)
                print(f"Saved frame: {filename}")
            elif key == ord('r'):
                show_zone = not show_zone
                print(f"Detection zone display: {'ON' if show_zone else 'OFF'}")
    
    finally:
        cap.release()
        if video_writer:
            video_writer.release()
        cv2.destroyAllWindows()

def image_mode(detector, image_path, output_path=None):
    """Process single image."""
    if not os.path.exists(image_path):
        print(f"Error: Image file not found: {image_path}")
        return
    
    print(f"Processing image: {image_path}")
    
    frame = cv2.imread(image_path)
    if frame is None:
        print("Error: Could not load image")
        return
    
    frame, detections = detector.detect_and_annotate(frame)
    
    # Print results
    print(f"\nDetection Results:")
    print(f"Total detections: {len(detections)}")
    
    valid_detections = [d for d in detections if d['valid']]
    print(f"Valid detections: {len(valid_detections)}")
    
    for det in valid_detections:
        print(f"  - {det['action']}: {det['confidence']:.2f}")
    
    # Save or display result
    if output_path:
        cv2.imwrite(output_path, frame)
        print(f"Result saved to: {output_path}")
    else:
        cv2.imshow('Gesture Detection Result', frame)
        print("Press any key to close...")
        cv2.waitKey(0)
        cv2.destroyAllWindows()

def video_mode(detector, video_path, output_path=None):
    """Process video file."""
    if not os.path.exists(video_path):
        print(f"Error: Video file not found: {video_path}")
        return
    
    print(f"Processing video: {video_path}")
    
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        print("Error: Could not open video")
        return
    
    # Get video properties
    fps = int(cap.get(cv2.CAP_PROP_FPS))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    
    print(f"Video properties: {width}x{height}, {fps} FPS, {total_frames} frames")
    
    # Video writer for output
    video_writer = None
    if output_path:
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        video_writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
    
    frame_count = 0
    gesture_counts = {}
    
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            
            frame_count += 1
            
            # Process frame
            frame, detections = detector.detect_and_annotate(frame)
            
            # Count gestures
            for det in detections:
                if det['valid']:
                    gesture = det['action']
                    gesture_counts[gesture] = gesture_counts.get(gesture, 0) + 1
            
            # Add progress info
            progress = (frame_count / total_frames) * 100
            cv2.putText(frame, f"Progress: {progress:.1f}% ({frame_count}/{total_frames})", 
                       (10, height - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
            
            if video_writer:
                video_writer.write(frame)
            
            # Show progress
            if frame_count % 30 == 0:
                print(f"Processed {frame_count}/{total_frames} frames ({progress:.1f}%)")
    
    finally:
        cap.release()
        if video_writer:
            video_writer.release()
        
        print(f"\nVideo processing complete!")
        print(f"Gesture summary:")
        for gesture, count in gesture_counts.items():
            print(f"  - {gesture}: {count} detections")
        
        if output_path:
            print(f"Output saved to: {output_path}")

async def server_mode(detector, host="localhost", port=65434):
    """WebSocket server mode."""
    print(f"Starting WebSocket server on ws://{host}:{port}")
    
    async def handle_client(websocket, path=None):
        print("Client connected")
        
        try:
            cap = detector.get_camera()
            frame_count = 0
            last_sent_action = None
            last_sent_ts = 0.0
            
            while True:
                ret, frame = cap.read()
                if not ret:
                    break
                
                frame_count += 1
                
                # Process every 3rd frame
                if frame_count % 3 != 0:
                    continue
                
                frame, detections = detector.detect_and_annotate(frame, show_all_detections=False)
                
                # Send valid detections
                valid_detections = [d for d in detections if d['valid']]
                
                current_time = time.time()
                
                if valid_detections:
                    # Send the highest confidence detection
                    best_detection = max(valid_detections, key=lambda x: x['confidence'])
                    action = best_detection['action']
                    
                    # Debounce identical actions
                    if action != last_sent_action or (current_time - last_sent_ts) > 0.2:
                        message = {
                            'action': action,
                            'confidence': best_detection['confidence'],
                            'bbox': best_detection['bbox'],
                            'timestamp': current_time
                        }
                        
                        await websocket.send(json.dumps(message))
                        last_sent_action = action
                        last_sent_ts = current_time
                        print(f"Sent: {action} ({best_detection['confidence']:.2f})")
                
                elif (current_time - last_sent_ts) > 1.0:  # Send idle after 1 second
                    message = {
                        'action': 'idle',
                        'confidence': 1.0,
                        'bbox': None,
                        'timestamp': current_time
                    }
                    await websocket.send(json.dumps(message))
                    last_sent_action = 'idle'
                    last_sent_ts = current_time
                
                # Optional: Show preview window
                cv2.imshow('Server Preview', frame)
                if cv2.waitKey(1) & 0xFF == ord('q'):
                    break
        
        except websockets.exceptions.ConnectionClosed:
            print("Client disconnected")
        finally:
            cap.release()
    
    # Start server
    start_server = websockets.serve(handle_client, host, port)
    print("Server started! Press Ctrl+C to stop.")
    
    try:
        await start_server
        await asyncio.Future()  # Run forever
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        cv2.destroyAllWindows()

def test_mode(detector):
    """Test camera and model."""
    print("Testing camera and model...")
    
    # Test model
    print(f"Model classes: {list(detector.model.names.values())}")
    
    # Test camera
    try:
        cap = detector.get_camera()
        print("Camera test successful!")
        
        # Capture a few test frames
        for i in range(5):
            ret, frame = cap.read()
            if ret:
                print(f"Test frame {i+1}: {frame.shape}")
            else:
                print(f"Test frame {i+1}: Failed to capture")
        
        cap.release()
        print("Camera test completed!")
        
    except Exception as e:
        print(f"Camera test failed: {e}")

def main():
    parser = argparse.ArgumentParser(description="Hand Gesture Detection CLI")
    parser.add_argument("mode", choices=["webcam", "image", "video", "server", "test"],
                       help="Detection mode")
    parser.add_argument("input", nargs="?", help="Input file path (for image/video modes)")
    parser.add_argument("-o", "--output", help="Output file path")
    parser.add_argument("-c", "--confidence", type=float, default=0.45,
                       help="Confidence threshold (default: 0.45)")
    parser.add_argument("--camera", type=int, default=0,
                       help="Camera index (default: 0)")
    parser.add_argument("--host", default="localhost",
                       help="Server host (default: localhost)")
    parser.add_argument("--port", type=int, default=65434,
                       help="Server port (default: 65434)")
    parser.add_argument("--model", default="weights/best.pt",
                       help="Model path (default: weights/best.pt)")
    
    args = parser.parse_args()
    
    # Validate input for image/video modes
    if args.mode in ["image", "video"] and not args.input:
        print(f"Error: {args.mode} mode requires input file path")
        return 1
    
    try:
        # Initialize detector
        detector = GestureDetector(args.model, args.confidence)
        
        # Run selected mode
        if args.mode == "webcam":
            webcam_mode(detector, args.camera, args.output)
        elif args.mode == "image":
            image_mode(detector, args.input, args.output)
        elif args.mode == "video":
            video_mode(detector, args.input, args.output)
        elif args.mode == "server":
            asyncio.run(server_mode(detector, args.host, args.port))
        elif args.mode == "test":
            test_mode(detector)
        
        return 0
        
    except Exception as e:
        print(f"Error: {e}")
        return 1

if __name__ == "__main__":
    sys.exit(main()) 