import { Injectable, BadRequestException } from '@nestjs/common';
import { extname } from 'path';

/**
 * File type definition with MIME type and magic number.
 */
interface FileType {
  mime: string;
  extensions: string[];
  magicNumbers?: Buffer[];
}

/**
 * Upload validation result.
 */
export interface UploadValidationResult {
  valid: boolean;
  filename: string;
  size: number;
  mimeType?: string;
  extension: string;
  errors?: string[];
}

/**
 * Service for validating file uploads to prevent malicious files.
 *
 * Features:
 * - File size limits (default: 10MB)
 * - MIME type validation
 * - File extension validation
 * - Magic number verification (file signature)
 * - Content type allowlist/blocklist
 *
 * Usage:
 * ```typescript
 * await this.fileValidator.validateUpload(buffer, filename, {
 *   maxSizeBytes: 5 * 1024 * 1024, // 5MB
 *   allowedMimeTypes: ['image/jpeg', 'image/png']
 * });
 * ```
 */
@Injectable()
export class FileUploadValidatorService {
  /**
   * Default maximum file size: 10MB
   */
  private readonly DEFAULT_MAX_SIZE_BYTES = 10 * 1024 * 1024;

  /**
   * Known file types with magic numbers for verification.
   */
  private readonly FILE_TYPES: Record<string, FileType> = {
    // Images
    JPEG: {
      mime: 'image/jpeg',
      extensions: ['.jpg', '.jpeg'],
      magicNumbers: [
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        Buffer.from([0xff, 0xd8, 0xff, 0xe1]),
        Buffer.from([0xff, 0xd8, 0xff, 0xe2]),
      ],
    },
    PNG: {
      mime: 'image/png',
      extensions: ['.png'],
      magicNumbers: [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    },
    GIF: {
      mime: 'image/gif',
      extensions: ['.gif'],
      magicNumbers: [
        Buffer.from([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]), // GIF87a
        Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]), // GIF89a
      ],
    },
    WEBP: {
      mime: 'image/webp',
      extensions: ['.webp'],
      magicNumbers: [Buffer.from([0x52, 0x49, 0x46, 0x46])], // RIFF (check offset 8 for WEBP)
    },

    // Documents
    PDF: {
      mime: 'application/pdf',
      extensions: ['.pdf'],
      magicNumbers: [Buffer.from([0x25, 0x50, 0x44, 0x46])], // %PDF
    },
    DOCX: {
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      extensions: ['.docx'],
      magicNumbers: [Buffer.from([0x50, 0x4b, 0x03, 0x04])], // ZIP (DOCX is ZIP-based)
    },
    XLSX: {
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      extensions: ['.xlsx'],
      magicNumbers: [Buffer.from([0x50, 0x4b, 0x03, 0x04])], // ZIP
    },
    PPTX: {
      mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      extensions: ['.pptx'],
      magicNumbers: [Buffer.from([0x50, 0x4b, 0x03, 0x04])], // ZIP
    },

    // Text
    TXT: {
      mime: 'text/plain',
      extensions: ['.txt'],
      // No reliable magic number for plain text
    },
    CSV: {
      mime: 'text/csv',
      extensions: ['.csv'],
      // No reliable magic number
    },
    JSON: {
      mime: 'application/json',
      extensions: ['.json'],
      // No magic number
    },
    XML: {
      mime: 'application/xml',
      extensions: ['.xml'],
      // No magic number
    },

    // Archives
    ZIP: {
      mime: 'application/zip',
      extensions: ['.zip'],
      magicNumbers: [Buffer.from([0x50, 0x4b, 0x03, 0x04])],
    },
    GZIP: {
      mime: 'application/gzip',
      extensions: ['.gz'],
      magicNumbers: [Buffer.from([0x1f, 0x8b])],
    },
  };

  /**
   * Dangerous file extensions that should always be blocked.
   */
  private readonly DANGEROUS_EXTENSIONS = new Set([
    '.exe',
    '.dll',
    '.bat',
    '.cmd',
    '.com',
    '.scr',
    '.vbs',
    '.js',
    '.jse',
    '.wsf',
    '.wsh',
    '.msi',
    '.jar',
    '.sh',
    '.bash',
    '.ps1',
    '.app',
  ]);

  /**
   * Validate a file upload.
   *
   * @param buffer - File content buffer
   * @param filename - Original filename
   * @param options - Validation options
   * @throws BadRequestException if file is invalid
   */
  async validateUpload(
    buffer: Buffer,
    filename: string,
    options?: {
      maxSizeBytes?: number;
      allowedMimeTypes?: string[];
      allowedExtensions?: string[];
      blockDangerousExtensions?: boolean;
      verifyMagicNumber?: boolean;
    },
  ): Promise<void> {
    const maxSize = options?.maxSizeBytes || this.DEFAULT_MAX_SIZE_BYTES;
    const blockDangerous = options?.blockDangerousExtensions !== false; // Default: true

    // Check file size
    if (buffer.length > maxSize) {
      throw new BadRequestException(
        `File size exceeds limit (${this.formatBytes(buffer.length)} > ${this.formatBytes(maxSize)})`
      );
    }

    // Check filename is provided
    if (!filename || filename.trim().length === 0) {
      throw new BadRequestException('Filename is required');
    }

    // Extract extension
    const extension = extname(filename).toLowerCase();
    if (!extension) {
      throw new BadRequestException('File must have an extension');
    }

    // Block dangerous extensions
    if (blockDangerous && this.DANGEROUS_EXTENSIONS.has(extension)) {
      throw new BadRequestException(
        `File extension "${extension}" is not allowed for security reasons`
      );
    }

    // Check allowed extensions
    if (options?.allowedExtensions && options.allowedExtensions.length > 0) {
      const allowed = options.allowedExtensions.map((ext) => ext.toLowerCase());
      if (!allowed.includes(extension)) {
        throw new BadRequestException(
          `File extension "${extension}" is not allowed. Allowed: ${allowed.join(', ')}`
        );
      }
    }

    // Check allowed MIME types
    if (options?.allowedMimeTypes && options.allowedMimeTypes.length > 0) {
      const detectedType = this.detectFileType(buffer, extension);
      if (!detectedType) {
        throw new BadRequestException('Unable to determine file type');
      }

      const allowed = options.allowedMimeTypes.map((mime) => mime.toLowerCase());
      if (!allowed.includes(detectedType.mime.toLowerCase())) {
        throw new BadRequestException(
          `File type "${detectedType.mime}" is not allowed. Allowed: ${allowed.join(', ')}`
        );
      }
    }

    // Verify magic number (if enabled)
    if (options?.verifyMagicNumber !== false) {
      const detectedType = this.detectFileType(buffer, extension);
      if (detectedType && detectedType.magicNumbers && detectedType.magicNumbers.length > 0) {
        const magicMatch = this.verifyMagicNumber(buffer, detectedType.magicNumbers);
        if (!magicMatch) {
          throw new BadRequestException(
            `File content does not match extension "${extension}". Possible file type mismatch or spoofing.`
          );
        }
      }
    }
  }

  /**
   * Validate multiple uploads in batch.
   *
   * @returns Array of validation results
   */
  async validateUploads(
    files: Array<{ buffer: Buffer; filename: string }>,
    options?: {
      maxSizeBytes?: number;
      allowedMimeTypes?: string[];
      allowedExtensions?: string[];
      blockDangerousExtensions?: boolean;
      verifyMagicNumber?: boolean;
    },
  ): Promise<UploadValidationResult[]> {
    const results: UploadValidationResult[] = [];

    for (const file of files) {
      const extension = extname(file.filename).toLowerCase();
      const result: UploadValidationResult = {
        valid: true,
        filename: file.filename,
        size: file.buffer.length,
        extension,
        errors: [],
      };

      try {
        await this.validateUpload(file.buffer, file.filename, options);
        const detectedType = this.detectFileType(file.buffer, extension);
        if (detectedType) {
          result.mimeType = detectedType.mime;
        }
      } catch (error) {
        result.valid = false;
        result.errors?.push(
          error instanceof Error ? error.message : 'Unknown error'
        );
      }

      results.push(result);
    }

    return results;
  }

  /**
   * Detect file type from buffer and extension.
   */
  private detectFileType(buffer: Buffer, extension: string): FileType | null {
    // Try to find by extension first
    for (const fileType of Object.values(this.FILE_TYPES)) {
      if (fileType.extensions.includes(extension)) {
        return fileType;
      }
    }

    // Try to detect by magic number
    for (const fileType of Object.values(this.FILE_TYPES)) {
      if (fileType.magicNumbers && this.verifyMagicNumber(buffer, fileType.magicNumbers)) {
        return fileType;
      }
    }

    return null;
  }

  /**
   * Verify if buffer starts with any of the given magic numbers.
   */
  private verifyMagicNumber(buffer: Buffer, magicNumbers: Buffer[]): boolean {
    for (const magic of magicNumbers) {
      if (buffer.length >= magic.length) {
        const header = buffer.subarray(0, magic.length);
        if (header.equals(magic)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Format bytes to human-readable string.
   */
  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  /**
   * Get list of allowed file types with details.
   */
  getAllowedFileTypes(): Array<{ mime: string; extensions: string[] }> {
    return Object.values(this.FILE_TYPES).map((ft) => ({
      mime: ft.mime,
      extensions: ft.extensions,
    }));
  }

  /**
   * Get list of dangerous file extensions.
   */
  getDangerousExtensions(): string[] {
    return Array.from(this.DANGEROUS_EXTENSIONS);
  }
}
