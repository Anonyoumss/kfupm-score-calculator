<div align="center">

# KFUPM Early Admission Score Calculator

**An Arabic-first, Material 3 Expressive score estimator and analytics dashboard for the KFUPM Early Admission Exam — calibrated on 2027 & 2026 empirical data.**

[![Deploy](https://github.com/Anonyoumss/kfupm-score-calculator/actions/workflows/deploy.yml/badge.svg)](https://github.com/Anonyoumss/kfupm-score-calculator/actions/workflows/deploy.yml)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)

**[Live app](https://anonyoumss.github.io/kfupm-score-calculator/)** · **[Report a bug](https://github.com/Anonyoumss/kfupm-score-calculator/issues/new)**

</div>

---

KFUPM Early Admission Score Calculator estimates a student's expected score out of **1000** (80% Scientific / 20% Skills) using a norm-referenced Z-score curve calibrated against official ETEC exam structure (110 questions across 5 sections) and empirical 2027 & 2026 student survey distributions.

## Features

- **Uncertainty & Exclusion Controls**: Mark any question as *Unsure / Don't Remember* to compute a realistic score range (optimistic vs. pessimistic bounds), or *Not in My Test* to exclude it proportionally.
- **Paired Question Variants**: Handles module-specific 1–2 word question pairs (Version A vs. Version B), disqualifying the unselected variant and tracking which version appears most often.
- **Admin Analytics Dashboard**: View average expected scores, percentage equivalents, mistakes by subject, most missed questions, variant selection stats, and inspect individual user submissions.
- **Material 3 Expressive UI**: Full Arabic RTL layout with warm neutral surfaces, tonal containers, `anime.js` score counter animations, and Privacy Policy / Terms of Service modals.

## Local Development

```bash
# Install dependencies
npm install

# Terminal 1: Start Express API backend (port 3001)
npm run server

# Terminal 2: Start Vite dev server (port 5173)
npm run dev
```
