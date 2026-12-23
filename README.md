# Adaptive Reader

Adaptive Reader is an Android app for reading documents offline. It brings PDFs, Word documents, slides, images, Markdown, and plain text into one reader. Readers can change emphasis, type size, and spacing, use a reading ruler, and resume where they left off.

> [!WARNING]
> The [source ZIP](adaptive-reader-source.zip) is incomplete. It ends inside a PNG file and fails the [published checksum](SHA256SUMS.txt). Use the [code excerpts](CODE_EXAMPLES.md) to review the Java implementation while the full archive is unavailable.

## Reading and text recognition

- **Scans and photos** · Crop or rotate an image before running English OCR on the device. Review the recognized text before reading it.
- **Documents** · Search, bookmark passages, navigate pages and slides, and switch to the original preview when layout matters.
- **Reading settings** · Compare emphasis settings with plain text using short calibration passages. Results stay on the device and can be exported as CSV or JSON.
- **Library** · Organize favorites, save reading positions, and export text or HTML.

The Java shell manages Android file access and printing. A local WebView hosts the reader, with PDF.js for PDFs and Tesseract for text recognition. Core reading works offline. Advertising and purchases are separate online features.

## Source status

The recovered Gradle configuration identifies version **5.2.0** (build 520). Some packaged notes still refer to 5.1. The original inventory listed 354 files. Of these, 282 complete entries passed size and CRC checks before the archive ended at `play-store/graphics/icon-512.png`. The remaining 72 entries are incomplete or missing. The recovered files do not include a Gradle settings file.

The original archive and checksum are preserved for comparison. This recovery check did not build the app or test it on a device.
