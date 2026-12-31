/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidoocr

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.util.Log
import com.googlecode.tesseract.android.TessBaseAPI
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.io.MemoryUsageSetting
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.text.PDFTextStripper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.InputStream

/**
 * On-device OCR for imported documents (programa «Lo mejor de la
 * bounty», pieza 05 de la colección: Field Atlas, Apache-2.0 — the
 * engine wiring, the asset-to-files data preparation with hash
 * verification and the image downscale follow its ImageTextReader;
 * design and pins in docs/OCR_DESIGN.md).
 *
 * Two entries, exactly the seam's interface (src/services/ocr.ts):
 *  - recognize(uri, tessdataLang): the printed text of one image.
 *  - recognizePdfPages(uri, pages, tessdataLang): the text of a
 *    PDF's scanned pages. `pages` are 0-based indices; an empty
 *    list means "find the pages whose text layer is empty or
 *    nearly empty yourself" — the TS side cannot enumerate them
 *    (nido-pdf-text returns whole-document text), so detection
 *    lives here: PDFBox reads each page's text layer and only the
 *    scanned pages are rendered (PdfRenderer, platform) and
 *    OCR'd, at most [MAX_OCR_PAGES] of them.
 *
 * The engine's language data (tessdata_fast, pinned revision)
 * ships INSIDE the app as this module's assets, is copied to the
 * app's no-backup files on first use and is SHA-256-verified
 * against the hashes recorded in docs/OCR_DESIGN.md before
 * Tesseract ever initialises. Nothing here uses the network.
 *
 * A third entry, takePhoto(outputUri), opens the phone's own camera app
 * so a paper can be photographed and read ("Explain this paper",
 * src/papers). NIDO asks for the CAMERA permission first and passes a
 * content:// URI inside its own cache; the photo never reaches the
 * gallery and the TS side deletes it once it has been read.
 *
 * Error codes: OCR_UNAVAILABLE (no data / engine could not
 * start), PASSWORD_REQUIRED, OCR_FAILED, NO_CAMERA, CAMERA_FAILED.
 */
class NidoOcrModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is null" }

  /** The photo in flight: the camera app is open and hasn't answered yet. */
  private var pendingPhoto: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("NidoOcr")

    AsyncFunction("takePhoto") { outputUri: String, promise: Promise ->
      if (pendingPhoto != null) {
        promise.reject("CAMERA_FAILED", "The camera is already open", null)
        return@AsyncFunction
      }
      val output = Uri.parse(outputUri)
      val access = Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION
      val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
        putExtra(MediaStore.EXTRA_OUTPUT, output)
        // The clip is what carries the access to that one file.
        clipData = ClipData.newRawUri("", output)
        addFlags(access)
      }
      pendingPhoto = promise
      try {
        appContext.throwingActivity.startActivityForResult(intent, TAKE_PHOTO_CODE)
      } catch (e: ActivityNotFoundException) {
        pendingPhoto = null
        promise.reject("NO_CAMERA", "This phone has no camera app", e)
      } catch (e: Exception) {
        pendingPhoto = null
        promise.reject("CAMERA_FAILED", "Couldn't open the camera: ${e.message}", e)
      }
    }

    OnActivityResult { _, (requestCode, resultCode, _) ->
      if (requestCode != TAKE_PHOTO_CODE) return@OnActivityResult
      val promise = pendingPhoto ?: return@OnActivityResult
      pendingPhoto = null
      promise.resolve(resultCode == Activity.RESULT_OK)
    }

    AsyncFunction("recognize") { uri: String, tessdataLang: String, promise: Promise ->
      try {
        promise.resolve(recognizeImage(uri, tessdataLang))
      } catch (e: OcrUnavailableException) {
        promise.reject("OCR_UNAVAILABLE", e.message, e)
      } catch (e: Exception) {
        promise.reject("OCR_FAILED", "Couldn't recognize text: ${e.message}", e)
      }
    }

    // Auditoría completa (0.1.62–0.1.72), F-1: the TS side asks first
    // which pages are scanned, so a text-only PDF never runs the engine
    // and is never told that "recognition found no text on its scanned
    // pages" when it had none.
    AsyncFunction("findScannedPdfPages") { uri: String, promise: Promise ->
      try {
        promise.resolve(findScanned(uri))
      } catch (e: InvalidPasswordException) {
        promise.reject("PASSWORD_REQUIRED", "PDF requires a password", e)
      } catch (e: Exception) {
        promise.reject("OCR_FAILED", "Couldn't inspect the PDF's pages: ${e.message}", e)
      }
    }

    AsyncFunction("recognizePdfPages") { uri: String, pages: List<Int>, tessdataLang: String, promise: Promise ->
      try {
        promise.resolve(recognizePdf(uri, pages, tessdataLang))
      } catch (e: OcrUnavailableException) {
        promise.reject("OCR_UNAVAILABLE", e.message, e)
      } catch (e: InvalidPasswordException) {
        promise.reject("PASSWORD_REQUIRED", "PDF requires a password", e)
      } catch (e: Exception) {
        promise.reject("OCR_FAILED", "Couldn't recognize the PDF's pages: ${e.message}", e)
      }
    }
  }

  private class OcrUnavailableException(message: String) : Exception(message)

  // ----------------------------------------------------------------
  // Language data: assets -> noBackupFilesDir, hash-verified.
  // ----------------------------------------------------------------

  private val preparedLangs = mutableSetOf<String>()
  private val dataLock = Any()

  /** Directory Tesseract is initialised against (contains tessdata/). */
  private fun tessRoot(lang: String): File {
    val expected = TRAINEDDATA_SHA256[lang]
      ?: throw OcrUnavailableException("No OCR language data for '$lang'")
    val root = File(context.noBackupFilesDir, "ocr")
    val dir = File(root, "tessdata")
    val file = File(dir, "$lang.traineddata")
    synchronized(dataLock) {
      if (lang !in preparedLangs) {
        if (!file.isFile || sha256(file.readBytes()) != expected) {
          check(dir.mkdirs() || dir.isDirectory) { "Cannot create the OCR data directory" }
          val bytes = context.assets.open("tessdata/$lang.traineddata").use { it.readBytes() }
          if (sha256(bytes) != expected) {
            throw OcrUnavailableException("The bundled OCR data for '$lang' failed its integrity check")
          }
          file.writeBytes(bytes)
        }
        preparedLangs += lang
      }
    }
    return root
  }

  /**
   * `lang` is one tessdata code ("spa") or several joined by "+"
   * ("spa+eng+por", the app language first, as the TS side sends it
   * from 0.1.75 so a document in another house language is read with
   * its own data). Every part must be a known, bundled code and each
   * file is hash-verified before Tesseract starts; anything else is
   * refused, never passed to the engine.
   */
  private fun newEngine(lang: String): TessBaseAPI {
    val parts = lang.split('+')
    if (parts.isEmpty() || parts.size > TRAINEDDATA_SHA256.size || parts.toSet().size != parts.size) {
      throw OcrUnavailableException("No OCR language data for '$lang'")
    }
    // Every part verified first; they all share one root directory.
    val root = parts.map { tessRoot(it) }.first()
    val tess = TessBaseAPI()
    try {
      if (!tess.init(root.absolutePath, lang)) {
        throw OcrUnavailableException("Text recognition could not start for '$lang'")
      }
      return tess
    } catch (e: OcrUnavailableException) {
      tess.recycle()
      throw e
    } catch (e: Exception) {
      tess.recycle()
      throw OcrUnavailableException("Text recognition could not start: ${e.message}")
    }
  }

  // ----------------------------------------------------------------
  // One image.
  // ----------------------------------------------------------------

  private fun recognizeImage(uri: String, lang: String): String {
    val bitmap = decode(uri)
    try {
      return withReader(lang) { it(bitmap) }
    } finally {
      bitmap.recycle()
    }
  }

  /**
   * Reads with PP-OCRv6 (PaperReader), which sees bad photos far better. If it
   * can't open or runs out of memory, on that image or from the start, Tesseract
   * reads it as before.
   */
  private fun <T> withReader(lang: String, work: ((Bitmap) -> String) -> T): T {
    var reader = try {
      PaperReader(context)
    } catch (e: Throwable) {
      Log.w(TAG, "PP-OCRv6 not available, reading with Tesseract: ${e.message}")
      null
    }
    var tess: TessBaseAPI? = null
    try {
      return work { bitmap ->
        val text = reader?.let {
          try {
            it.read(bitmap)
          } catch (e: Throwable) {
            Log.w(TAG, "PP-OCRv6 stopped, going on with Tesseract: ${e.message}")
            it.close()
            reader = null
            null
          }
        }
        text ?: (tess ?: newEngine(lang).also { tess = it }).let {
          it.setImage(bitmap)
          it.utF8Text.orEmpty().also { _ -> it.clear() }
        }
      }
    } finally {
      reader?.close()
      tess?.recycle()
    }
  }

  /** Decodes an image downscaled like Field Atlas does (Tesseract needs a software bitmap). */
  private fun decode(uri: String): Bitmap {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return decodeBeforePie(uri)
    val source = when {
      uri.startsWith("content://") -> ImageDecoder.createSource(context.contentResolver, Uri.parse(uri))
      uri.startsWith("file://") -> ImageDecoder.createSource(File(Uri.parse(uri).path ?: uri.removePrefix("file://")))
      else -> ImageDecoder.createSource(File(uri))
    }
    return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
      val (w, h) = dimensions(info.size.width, info.size.height)
      decoder.setTargetSize(w, h)
      decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    }
  }

  /**
   * The same before Android 9, which has no ImageDecoder: on Android 7 and 8
   * no photo could be read. BitmapFactory doesn't turn the photo the way the
   * camera marked it, so that is done here.
   */
  private fun decodeBeforePie(uri: String): Bitmap {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    openStream(uri).use { BitmapFactory.decodeStream(it, null, options) }
    if (options.outWidth <= 0 || options.outHeight <= 0) throw java.io.IOException("Not an image")
    val (w, h) = dimensions(options.outWidth, options.outHeight)
    options.inSampleSize = NidoOcrCore.sampleSize(options.outWidth, options.outHeight, w, h)
    options.inJustDecodeBounds = false
    val read = openStream(uri).use { BitmapFactory.decodeStream(it, null, options) } ?: throw java.io.IOException("Not an image")
    val (degrees, mirrored) = NidoOcrCore.orientation(
      // A photo without marks, or with broken ones, is read as it comes.
      runCatching { openStream(uri).use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, 0) } }.getOrDefault(0),
    )
    if (read.width == w && read.height == h && degrees == 0 && !mirrored) return read
    val matrix = Matrix().apply {
      postScale(w.toFloat() / read.width * (if (mirrored) -1 else 1), h.toFloat() / read.height)
      postRotate(degrees.toFloat())
    }
    val upright = Bitmap.createBitmap(read, 0, 0, read.width, read.height, matrix, true)
    if (upright !== read) read.recycle()
    return upright
  }

  // ----------------------------------------------------------------
  // A PDF's scanned pages.
  // ----------------------------------------------------------------

  private fun recognizePdf(uri: String, pages: List<Int>, lang: String): String {
    try {
      PDFBoxResourceLoader.init(context)
    } catch (_: Exception) {
      // recognizePdf reports OCR_FAILED if the engine can't start.
    }
    val memory = MemoryUsageSetting.setupTempFileOnly().setTempDir(context.cacheDir)
    val pageCount = openStream(uri).use { stream ->
      PDDocument.load(stream, "", memory).use { it.numberOfPages }
    }
    if (pageCount <= 0) return ""

    val targets = if (pages.isNotEmpty()) {
      pages.filter { it in 0 until pageCount }.distinct().sorted().take(MAX_OCR_PAGES)
    } else {
      scannedPages(uri, pageCount, memory, MAX_OCR_PAGES)
    }
    if (targets.isEmpty()) return ""

    return withReader(lang) { read -> renderAndRecognize(uri, targets, read) }
  }

  /**
   * 0-based indices of every scanned page (empty text layer), without a cap: the
   * TS side reads [MAX_OCR_PAGES] of them and says how many there were. With the
   * cap here it always counted 30 at most, and a scan of 45 pages came in short
   * without a word (2026-12-31).
   */
  private fun findScanned(uri: String): List<Int> {
    try {
      PDFBoxResourceLoader.init(context)
    } catch (_: Exception) {
      // The load below reports the failure.
    }
    val memory = MemoryUsageSetting.setupTempFileOnly().setTempDir(context.cacheDir)
    val pageCount = openStream(uri).use { stream ->
      PDDocument.load(stream, "", memory).use { it.numberOfPages }
    }
    if (pageCount <= 0) return emptyList()
    return scannedPages(uri, pageCount, memory, pageCount)
  }

  /** Pages whose text layer is empty or nearly empty (a header over a scan), in order, up to [limit]. */
  private fun scannedPages(uri: String, pageCount: Int, memory: MemoryUsageSetting, limit: Int): List<Int> {
    val found = mutableListOf<Int>()
    openStream(uri).use { stream ->
      PDDocument.load(stream, "", memory).use { document ->
        val stripper = PDFTextStripper()
        for (page in 1..pageCount) {
          stripper.startPage = page
          stripper.endPage = page
          val text = stripper.getText(document)
          if (NidoOcrCore.isScannedText(text)) {
            found += page - 1
            if (found.size >= limit) break
          }
        }
      }
    }
    return found
  }

  private fun renderAndRecognize(uri: String, targets: List<Int>, read: (Bitmap) -> String): String {
    val out = StringBuilder()
    openDescriptor(uri).use { fd ->
      PdfRenderer(fd).use { renderer ->
        for (pageIndex in targets) {
          if (pageIndex >= renderer.pageCount) break
          renderer.openPage(pageIndex).use { page ->
            val bitmap = render(page)
            try {
              val text = read(bitmap)
              if (text.isNotBlank()) {
                if (out.isNotEmpty()) out.append("\n\n")
                out.append(text.trim())
              }
            } finally {
              bitmap.recycle()
            }
          }
        }
      }
    }
    return out.toString()
  }

  /** Renders one page at print resolution (300 dpi), capped so a huge page can't exhaust memory. */
  private fun render(page: PdfRenderer.Page): Bitmap {
    val (w, h) = NidoOcrCore.renderSize(page.width, page.height)
    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    bitmap.eraseColor(Color.WHITE)
    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
    return bitmap
  }

  // ----------------------------------------------------------------
  // Opening URIs the way modules/nido-pdf-text does.
  // ----------------------------------------------------------------

  private fun openStream(uri: String): InputStream = when {
    uri.startsWith("content://") ->
      context.contentResolver.openInputStream(Uri.parse(uri))
        ?: throw java.io.IOException("Cannot open content URI")
    uri.startsWith("file://") -> File(Uri.parse(uri).path ?: uri.removePrefix("file://")).inputStream()
    else -> File(uri).inputStream()
  }

  private fun openDescriptor(uri: String): ParcelFileDescriptor = when {
    uri.startsWith("content://") ->
      context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")
        ?: throw java.io.IOException("Cannot open content URI")
    uri.startsWith("file://") ->
      ParcelFileDescriptor.open(File(Uri.parse(uri).path ?: uri.removePrefix("file://")), ParcelFileDescriptor.MODE_READ_ONLY)
    else -> ParcelFileDescriptor.open(File(uri), ParcelFileDescriptor.MODE_READ_ONLY)
  }

  companion object {
    private const val TAG = "NidoOcr"
    private const val TAKE_PHOTO_CODE = 4381

    /** Scanned PDF pages that go through OCR (attachmentPolicy.ts: Field Atlas's cap; OCR is slow). */
    const val MAX_OCR_PAGES = 30

    /** A page with less text than this counts as scanned (a page number or a short header over an image). */
    const val EMPTY_PAGE_MAX_CHARS = NidoOcrCore.EMPTY_PAGE_MAX_CHARS

    /** Print resolution for rendered pages. */
    const val RENDER_DPI = NidoOcrCore.RENDER_DPI

    /** Rendered-page pixel budget. */
    const val MAX_RENDER_PIXELS = NidoOcrCore.MAX_RENDER_PIXELS

    /** Image pixel budget, from Field Atlas's ImageTextReader.dimensions. */
    fun dimensions(width: Int, height: Int): Pair<Int, Int> = NidoOcrCore.dimensions(width, height)

    /** SHA-256 of each bundled traineddata, recorded in docs/OCR_DESIGN.md (pinned tessdata_fast revision). */
    val TRAINEDDATA_SHA256: Map<String, String> = NidoOcrCore.TRAINEDDATA_SHA256

    private fun sha256(bytes: ByteArray): String = NidoOcrCore.sha256Hex(bytes)
  }
}
