# NIU motor controller v4.15 bench firmware

STM32F405 motor controller firmware, PC GUI, and the verified STM32 binary.
This revision boots stopped and requires explicit enable. A qualified standing
start commands 5% initial duty before current feedback takes over. Rolling
engagement retains speed matching. Gate-driver fault protection remains active.
This bench revision did not resolve the recurring gate-driver startup fault.

WIRING_AND_SOC.txt describes the Integration board wiring and battery sensing.
APP_CONTRACT.txt records the v4.4 ESP protocol. Use this revision's source and
wiring notes for current motor thresholds and boot behavior.

Build using PlatformIO with the included platformio.ini. To run the offline
launch checks, run python verification/test_launch_profile.py with a C++17
compiler on PATH, or set CXX to the compiler executable. The GUI parser tests
run with python -m unittest discover -s tests -p "test_gui*.py".
