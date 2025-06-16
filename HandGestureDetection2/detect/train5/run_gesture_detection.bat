@echo off
REM Hand Gesture Detection CLI Runner
REM This batch file provides easy access to the gesture detection system

echo ===============================================
echo Hand Gesture Detection System
echo ===============================================
echo.

REM Check if Python is available
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ and try again
    pause
    exit /b 1
)

REM Check if the model file exists
if not exist "weights\best.pt" (
    echo ERROR: Model file not found at weights\best.pt
    echo Please ensure the model weights are in the correct location
    pause
    exit /b 1
)

:menu
echo.
echo Available Options:
echo 1. Live Webcam Detection
echo 2. Start WebSocket Server 
echo 3. Test Camera and Model
echo 4. Process Image File
echo 5. Process Video File
echo 6. Show Help
echo 7. Exit
echo.
set /p choice="Enter your choice (1-7): "

if "%choice%"=="1" goto webcam
if "%choice%"=="2" goto server
if "%choice%"=="3" goto test
if "%choice%"=="4" goto image
if "%choice%"=="5" goto video
if "%choice%"=="6" goto help
if "%choice%"=="7" goto exit
echo Invalid choice. Please try again.
goto menu

:webcam
echo.
echo Starting live webcam detection...
echo Press 'q' to quit, 's' to save frame, 'r' to toggle detection zone
echo.
python gesture_cli.py webcam
goto menu

:server
echo.
echo Starting WebSocket server...
echo Server will be available at ws://localhost:65434
echo Press Ctrl+C to stop the server
echo.
python gesture_cli.py server
goto menu

:test
echo.
echo Testing camera and model...
echo.
python gesture_cli.py test
echo.
pause
goto menu

:image
echo.
set /p imagepath="Enter path to image file: "
if "%imagepath%"=="" (
    echo No file specified.
    goto menu
)
echo Processing image: %imagepath%
python gesture_cli.py image "%imagepath%"
echo.
pause
goto menu

:video
echo.
set /p videopath="Enter path to video file: "
if "%videopath%"=="" (
    echo No file specified.
    goto menu
)
set /p outputpath="Enter output path (optional, press Enter to skip): "
if "%outputpath%"=="" (
    echo Processing video: %videopath%
    python gesture_cli.py video "%videopath%"
) else (
    echo Processing video: %videopath% -> %outputpath%
    python gesture_cli.py video "%videopath%" -o "%outputpath%"
)
echo.
pause
goto menu

:help
echo.
echo ===============================================
echo Hand Gesture Detection CLI Help
echo ===============================================
echo.
echo This system detects 7 hand gestures:
echo - Hand-Raised    - Peace
echo - Hand-Spread    - Thumb-Up  
echo - Heart          - Thumb-Down
echo - Middle
echo.
echo Detection Zone:
echo - Only gestures inside the green zone are detected
echo - Red overlay shows ignored areas
echo - Green boxes = valid detections
echo - Yellow boxes = low confidence
echo - Red boxes = outside detection zone
echo.
echo Manual Usage:
echo   python gesture_cli.py webcam                    # Live detection
echo   python gesture_cli.py image path\to\image.jpg   # Process image
echo   python gesture_cli.py video path\to\video.mp4   # Process video
echo   python gesture_cli.py server                    # WebSocket server
echo   python gesture_cli.py test                      # Test system
echo.
echo Optional Parameters:
echo   -c 0.5                    # Set confidence threshold
echo   --camera 1                # Use different camera
echo   -o output.jpg             # Save output
echo   --port 8080               # Change server port
echo.
pause
goto menu

:exit
echo.
echo Thank you for using Hand Gesture Detection!
exit /b 0 