#!/bin/bash

echo "Running the build!"

# Install from the root so every workspace, including packages/scripts, is installed and linked.
npm ci && cd packages/webawesome && npm run build
