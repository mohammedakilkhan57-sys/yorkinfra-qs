#!/bin/sh
cp -n .env.example .env.local || true
npm install
npm test
npm run dev
