import asyncio
import websockets
import json
from ultralytics import YOLO
import cv2
import os  # for dynamic path resolution

# This function detects gestures using your camera
def detect_gestures(model, frame):
    """
    This part looks at your camera and finds gestures
    Returns the name of the gesture it found
    """
    results = model.track(frame, conf=0.3, persist=True)
    
    for result in results:
        if result.boxes is not None:
            boxes = result.boxes
            for box in boxes:
                confidence = float(box.conf[0])
                if confidence >= 0.5:
                    cls_id = int(box.cls[0])
                    gesture_name = model.names[cls_id]
                    
                    # Map detected objects to gesture names that your React app understands
                    gesture_mapping = {
                        "person": "hello",
                        "cell phone": "reach", 
                        "bottle": "reach",
                        "cup": "looking_through"
                    }
                    
                    # Convert to a gesture your videos understand
                    final_gesture = gesture_mapping.get(gesture_name, gesture_name)
                    
                    print(f"Camera saw: {gesture_name} -> sending gesture: {final_gesture}")
                    return final_gesture
    
    return None  # No gesture found

# This function sends messages to your React app
async def send_to_react(websocket, gesture_name):
    """
    This part sends the gesture name to your React video app
    """
    message_data = {
        "action": gesture_name,
        "confidence": 0.9
    }
    
    message_text = json.dumps(message_data)
    
    try:
        await websocket.send(message_text)
        print(f" Sent '{gesture_name}' to React app")
    except:
        print("Could not send to React app")

# Main function that connects everything
async def main_server(websocket, path=None):
    """
    This is the main part that:
    1. Opens your camera
    2. Looks for gestures 
    3. Sends them to your React app
    
    websocket: connection to React app
    path: connection path (not used but required)
    """
    
    print("Handler called!", websocket, path)
    
    camera = None
    try:
        print(" Loading gesture detection model...")
        # Load model from the script directory
        script_dir = os.path.dirname(__file__)
        model_path = os.path.join(script_dir, "best.pt")
        model = YOLO(model_path)
        print("📹 Opening camera...")
        camera = cv2.VideoCapture(0)
        if not camera.isOpened():
            print(" Camera failed to open!")
            return
        print("✅ Ready! Make gestures in front of the camera...")
        
        while camera.isOpened():
            # Get one frame from camera
            success, frame = camera.read()
            if not success:
                print(" Could not read from camera")
                break
            
            # Look for gestures in this frame
            detected_gesture = detect_gestures(model, frame)
            
            # If we found a gesture, send it to React
            if detected_gesture:
                await send_to_react(websocket, detected_gesture)
            
            # Show the camera view (optional - you can comment this out)
            cv2.imshow('Gesture Detection Camera', frame)
            
            # Press 'q' to quit
            if cv2.waitKey(1) & 0xFF == ord('q'):
                break
                
            # Small pause to not overload the computer
            await asyncio.sleep(0.01)
            
    except websockets.exceptions.ConnectionClosed:
        print(" React app disconnected")
    except Exception as error:
        print(f" Error: {error}")
    finally:
        # Clean up
        print(" Cleaning up camera...")
        if camera is not None:
            camera.release()
        cv2.destroyAllWindows()

# Start the server
async def start_everything():
    print(" Starting gesture detection server...")
    print(" React app can connect to: ws://localhost:65432")
    
    # Bind to all interfaces and disable origin check for development
    async with websockets.serve(main_server, "0.0.0.0", 65432, origins=None):
        print(" Server is running! Waiting for React app to connect...")
        await asyncio.Future()  # Keep running forever

# This runs when you execute the file
if __name__ == "__main__":
    asyncio.run(start_everything())
