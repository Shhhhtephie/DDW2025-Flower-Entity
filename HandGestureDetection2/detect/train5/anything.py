import cv2
 
# Open the default camera (try 0 or change the index if needed)
cap = cv2.VideoCapture(0, cv2.CAP_AVFOUNDATION)  # Use macOS backend
 
if not cap.isOpened():
    print("Cannot open camera")
    exit()
 
while True:
    ret, frame = cap.read()
    if not ret:
        print("Can't receive frame. Exiting...")
        break
 
    cv2.imshow('Live Camera Feed', frame)
 
    # Press 'q' to quit
    if cv2.waitKey(1) & 0xFF == ord('q'):
        break
 
cap.release()
cv2.destroyAllWindows()