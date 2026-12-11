#!/bin/bash

printf "sha384-%s\n" "$(openssl dgst -sha384 -binary lib/fgta5js-dist/fgta5js-v1.9.6.min.js | openssl base64 -A)"