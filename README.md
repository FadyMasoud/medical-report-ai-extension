# 🏥 Medical Report AI — Chrome Extension

> افهم تقريرك الطبي في ثوانٍ بالعربي البسيط

A Chrome Extension that analyzes medical reports (images, PDFs, or text) using AI and explains results in simple Arabic.

---

## ✨ Features

- 📷 Upload images (JPG/PNG) — analyzed by Claude Vision AI
- 📄 Upload PDFs — text extracted automatically
- ✍️ Paste text directly
- 🤖 AI-powered analysis in simple Arabic
- ⚠️ Flags abnormal values and urgent findings
- ❓ Suggests questions to ask your doctor
- 🔒 Freemium model: 2 free reports → $3 lifetime Pro

## 🚀 Installation

Install from the [Chrome Web Store](#) *(coming soon)*

Or load unpacked:
1. Download / clone this repo
2. Open `chrome://extensions`
3. Enable **Developer Mode**
4. Click **Load unpacked** → select this folder

## 💼 Pricing

| Plan | Reports | Price |
|------|---------|-------|
| Free | 2 (one-time) | $0 |
| Pro | Unlimited | $3 lifetime |

Purchase Pro at [medicalreportai.gumroad.com/l/kxlarr](https://medicalreportai.gumroad.com/l/kxlarr)

## 🏗️ Tech Stack

- Chrome Extension Manifest V3
- Claude Haiku 4.5 (via OpenRouter API) — text + vision
- Gumroad API — license verification
- PDF.js — PDF text extraction
- Pure HTML/CSS/JS — no frameworks

## ⚠️ Medical Disclaimer

This extension is for **educational awareness only** and is **not** a substitute for professional medical advice. Always consult a qualified doctor before making any health decisions.

## 📋 Documentation

See [SRS.html](SRS.html) for full Software Requirements Specification.

## 📄 License

All rights reserved © 2026 Fady Kased.  
The license key is personal and non-transferable.
