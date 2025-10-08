#!/usr/bin/env bash
cd api && ruff check . && black .
cd ../agent && ruff check . && black .
