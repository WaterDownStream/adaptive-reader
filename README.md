# Adaptive Reader

Adaptive Reader is an Android app for reading documents offline. It brings PDFs, DOCX files, PPTX slides, images, Markdown, and plain text into one reader. Readers can change emphasis, type size, and spacing, use a reading ruler, and resume where they left off.

[Browse recovered code](source/) · [Download the repaired ZIP](adaptive-reader-source.zip) · [Verify the checksum](SHA256SUMS.txt)

> [!IMPORTANT]
> This is a partial recovery of the 5.2.0 source. The ZIP opens correctly, but the original Gradle settings are missing. Treat this as a code reference. A complete Android build is still unverified.

## Reading and text recognition

- **Scans and photos** · Crop or rotate an image before running English OCR on the device. Review the recognized text before reading it.
- **Documents** · Search, bookmark passages, navigate pages and slides, and switch to the original preview when layout matters.
- **Reading settings** · Compare emphasis settings with plain text using short calibration passages. Results stay on the device and can be exported as CSV or JSON.
- **Library** · Organize favorites, save reading positions, and export text or HTML.

The Java shell manages Android file access and printing. A local WebView hosts the reader, with PDF.js for PDFs and Tesseract for text recognition. Core reading works offline. Advertising and purchases are separate online features.

## Explore the implementation

- [Android entry point](source/app/src/main/java/app/adaptive/reader/MainActivity.java) and [file bridge](source/app/src/main/java/app/adaptive/reader/FilesBridge.java)
- [Document processing](source/app/src/main/assets/document-engine.js) and [OCR preprocessing](source/app/src/main/assets/ocr-quality.js)
- [Reader controls](source/app/src/main/assets/reader-tools.js) and [library tools](source/app/src/main/assets/library-tools.js)

## Recovery record

The [original upload](https://github.com/WaterDownStream/adaptive-reader/commit/1d2e059a) ended inside a store graphic. Of 354 listed files, 282 passed size and CRC checks. The remaining 72 were incomplete or missing.

The public recovery contains 268 of those files and a new source guide. It excludes store assets, publisher settings, and outdated release notes. The recovered Gradle file identifies version **5.2.0** (build 520).
