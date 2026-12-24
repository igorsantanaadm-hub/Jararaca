#!/bin/sh
# Compilador do motor de animação: clang com a libc++ (o motor não compila com a biblioteca do g++).
exec clang++ -stdlib=libc++ "$@"
