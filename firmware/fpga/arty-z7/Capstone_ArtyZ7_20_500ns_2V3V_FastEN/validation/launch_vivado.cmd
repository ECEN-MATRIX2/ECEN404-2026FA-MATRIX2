@echo off
setlocal
set _RDI_NEEDS_PYTHON=True
call "C:\AMDDesignTools\2025.2\Vivado\bin\setupEnv.bat"
set "XILINX_VIVADO=C:\AMDDesignTools\2025.2\Vivado"
set RDI_PROG=vivado
set RDI_USE_JDK21=True
call "C:\AMDDesignTools\2025.2\Vivado\bin\loader.bat" -exec vivado %*
exit /b %errorlevel%
