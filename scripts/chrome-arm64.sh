#!/bin/sh
# Si Node es x64 en una Mac Apple Silicon, Chrome hereda Rosetta y anda unas
# 100 veces más lento. Esto lo abre en modo nativo. Solo lo usan los tests.
exec /usr/bin/arch -arm64 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "$@"
