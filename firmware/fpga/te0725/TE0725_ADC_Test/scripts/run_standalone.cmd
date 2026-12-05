@echo off
setlocal
set "ADC_ROOT=%~dp0.."
set "ADC_VIVADO=C:\AMDDesignTools\2025.2\Vivado\bin"
if not exist "%ADC_VIVADO%\xvlog.bat" (
  echo Edit ADC_VIVADO in this script to match your installation.
  exit /b 1
)
set "ADC_WORK=%ADC_ROOT%\sim_work\run_%RANDOM%_%RANDOM%"
mkdir "%ADC_WORK%"
pushd "%ADC_WORK%"
call "%ADC_VIVADO%\xvlog.bat" --sv "%ADC_ROOT%\rtl\adc_bench_reader.v" "%ADC_ROOT%\rtl\adc_test_core.v" "%ADC_ROOT%\sim\ads7042_model.sv" "%ADC_ROOT%\sim\adc_test_tb.sv"
if errorlevel 1 goto fail
call "%ADC_VIVADO%\xelab.bat" adc_test_tb -s adc_test_sim -debug typical -mt off
if errorlevel 1 goto fail
if not exist "xsim.dir\adc_test_sim\xsimk.exe" goto fail
call "%ADC_VIVADO%\xsim.bat" adc_test_sim -runall
if errorlevel 1 goto fail
findstr /C:"ADC_TEST_SIM_PASS:" xsim.log >nul
if errorlevel 1 goto fail
popd
exit /b 0
:fail
popd
exit /b 1
