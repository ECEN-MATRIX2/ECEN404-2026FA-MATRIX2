@echo off
setlocal
for %%I in ("%~dp0..") do set "TE_ROOT=%%~fI"
set "TE_VIVADO=C:\AMDDesignTools\2025.2\Vivado\bin"
if not exist "%TE_VIVADO%\xvlog.bat" (
  echo Edit TE_VIVADO in this file to match your Vivado installation.
  exit /b 1
)
set "TE_WORK=%TE_ROOT%\sim_work\run_%RANDOM%_%RANDOM%"
mkdir "%TE_WORK%"
pushd "%TE_WORK%"
call "%TE_VIVADO%\xvlog.bat" --sv "%TE_ROOT%\rtl\adc_bench_reader.v" "%TE_ROOT%\rtl\commutation_cell.v" "%TE_ROOT%\rtl\dab_mc_controller.v" "%TE_ROOT%\rtl\te0725_control_core.v" "%TE_ROOT%\sim\ads7042_model.sv" "%TE_ROOT%\sim\commutation_cell_tb.sv" "%TE_ROOT%\sim\te0725_tb.sv" "%TE_ROOT%\sim\te0725_60hz_tb.sv"
if errorlevel 1 goto fail
call :run_test commutation_cell_tb "PASS"
if errorlevel 1 goto fail
call :run_test te0725_tb "TE0725_SIM_PASS:"
if errorlevel 1 goto fail
call :run_test te0725_60hz_tb "TE0725_60HZ_SIM_PASS:"
if errorlevel 1 goto fail
echo TE0725_ALL_SIMULATIONS_PASS
popd
exit /b 0
:run_test
call "%TE_VIVADO%\xelab.bat" %1 -s %1_sim -debug typical -mt off
if errorlevel 1 exit /b 1
call "%TE_VIVADO%\xsim.bat" %1_sim -runall -log %1.log
if errorlevel 1 exit /b 1
findstr /C:%2 %1.log >nul
if errorlevel 1 exit /b 1
exit /b 0
:fail
echo TE0725_SIMULATION_FAILED
popd
exit /b 1
