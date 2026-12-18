import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { FileUploadValidatorService } from './file-upload-validator.service';

describe('FileUploadValidatorService', () => {
  let service: FileUploadValidatorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FileUploadValidatorService],
    }).compile();

    service = module.get<FileUploadValidatorService>(FileUploadValidatorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Helper Functions
  // ───────────────────────────────────────────────────────────────────────────

  /**
   * Create a buffer with specific magic number.
   */
  function createBufferWithMagic(magic: number[], size: number = 1024): Buffer {
    const buffer = Buffer.alloc(size);
    magic.forEach((byte, index) => {
      buffer[index] = byte;
    });
    return buffer;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Valid Uploads
  // ───────────────────────────────────────────────────────────────────────────

  describe('Valid Uploads', () => {
    it('should allow valid JPEG upload', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 5000);
      await expect(
        service.validateUpload(buffer, 'photo.jpg')
      ).resolves.not.toThrow();
    });

    it('should allow valid PNG upload', async () => {
      const buffer = createBufferWithMagic([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 3000);
      await expect(
        service.validateUpload(buffer, 'image.png')
      ).resolves.not.toThrow();
    });

    it('should allow valid PDF upload', async () => {
      const buffer = createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 10000); // %PDF
      await expect(
        service.validateUpload(buffer, 'document.pdf')
      ).resolves.not.toThrow();
    });

    it('should allow valid ZIP upload', async () => {
      const buffer = createBufferWithMagic([0x50, 0x4b, 0x03, 0x04], 8000);
      await expect(
        service.validateUpload(buffer, 'archive.zip')
      ).resolves.not.toThrow();
    });

    it('should allow files up to max size', async () => {
      const buffer = Buffer.alloc(10 * 1024 * 1024); // Exactly 10MB
      await expect(
        service.validateUpload(buffer, 'large-file.txt')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // File Size Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('File Size Validation', () => {
    it('should reject files exceeding default max size (10MB)', async () => {
      const buffer = Buffer.alloc(11 * 1024 * 1024); // 11MB
      await expect(
        service.validateUpload(buffer, 'too-large.pdf')
      ).rejects.toThrow('File size exceeds limit');
    });

    it('should respect custom max size', async () => {
      const buffer = Buffer.alloc(6 * 1024 * 1024); // 6MB
      await expect(
        service.validateUpload(buffer, 'file.pdf', { maxSizeBytes: 5 * 1024 * 1024 })
      ).rejects.toThrow('File size exceeds limit');
    });

    it('should allow files under custom max size', async () => {
      const buffer = Buffer.alloc(4 * 1024 * 1024); // 4MB
      await expect(
        service.validateUpload(buffer, 'file.txt', { maxSizeBytes: 5 * 1024 * 1024 })
      ).resolves.not.toThrow();
    });

    it('should include actual and max sizes in error message', async () => {
      const buffer = Buffer.alloc(11 * 1024 * 1024); // 11MB
      await expect(
        service.validateUpload(buffer, 'file.pdf')
      ).rejects.toThrow(/11\.00 MB > 10\.00 MB/);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Extension Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Extension Validation', () => {
    it('should reject files without extension', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'noextension')
      ).rejects.toThrow('File must have an extension');
    });

    it('should reject empty filename', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, '')
      ).rejects.toThrow('Filename is required');
    });

    it('should allow files with allowed extensions', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'document.pdf', {
          allowedExtensions: ['.pdf', '.docx'],
          verifyMagicNumber: false // Focus on extension validation only
        })
      ).resolves.not.toThrow();
    });

    it('should reject files with non-allowed extensions', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'script.sh', {
          allowedExtensions: ['.pdf', '.docx']
        })
      ).rejects.toThrow('File extension ".sh" is not allowed');
    });

    it('should be case-insensitive for extensions', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 100);
      await expect(
        service.validateUpload(buffer, 'photo.JPG')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Dangerous Extensions
  // ───────────────────────────────────────────────────────────────────────────

  describe('Dangerous Extensions', () => {
    it('should block executable files', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'malware.exe')
      ).rejects.toThrow('File extension ".exe" is not allowed for security reasons');
    });

    it('should block script files', async () => {
      const dangerousFiles = [
        'script.bat',
        'script.cmd',
        'script.vbs',
        'script.ps1',
        'script.sh',
      ];

      for (const filename of dangerousFiles) {
        const buffer = Buffer.alloc(100);
        await expect(
          service.validateUpload(buffer, filename)
        ).rejects.toThrow('is not allowed for security reasons');
      }
    });

    it('should allow dangerous extensions when explicitly disabled', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'script.sh', {
          blockDangerousExtensions: false
        })
      ).resolves.not.toThrow();
    });

    it('should list dangerous extensions', () => {
      const dangerous = service.getDangerousExtensions();
      expect(dangerous).toContain('.exe');
      expect(dangerous).toContain('.bat');
      expect(dangerous).toContain('.ps1');
      expect(dangerous).toContain('.sh');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // MIME Type Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('MIME Type Validation', () => {
    it('should allow files with allowed MIME types', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 100); // JPEG
      await expect(
        service.validateUpload(buffer, 'photo.jpg', {
          allowedMimeTypes: ['image/jpeg', 'image/png']
        })
      ).resolves.not.toThrow();
    });

    it('should reject files with non-allowed MIME types', async () => {
      const buffer = createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 100); // PDF
      await expect(
        service.validateUpload(buffer, 'document.pdf', {
          allowedMimeTypes: ['image/jpeg', 'image/png']
        })
      ).rejects.toThrow('File type "application/pdf" is not allowed');
    });

    it('should be case-insensitive for MIME types', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 100);
      await expect(
        service.validateUpload(buffer, 'photo.jpg', {
          allowedMimeTypes: ['IMAGE/JPEG']
        })
      ).resolves.not.toThrow();
    });

    it('should list allowed file types', () => {
      const types = service.getAllowedFileTypes();
      expect(types.length).toBeGreaterThan(0);
      expect(types).toContainEqual({
        mime: 'image/jpeg',
        extensions: ['.jpg', '.jpeg']
      });
      expect(types).toContainEqual({
        mime: 'application/pdf',
        extensions: ['.pdf']
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Magic Number Verification
  // ───────────────────────────────────────────────────────────────────────────

  describe('Magic Number Verification', () => {
    it('should detect JPEG magic number', async () => {
      const jpegBuffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 100);
      await expect(
        service.validateUpload(jpegBuffer, 'photo.jpg')
      ).resolves.not.toThrow();
    });

    it('should detect PNG magic number', async () => {
      const pngBuffer = createBufferWithMagic([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 100);
      await expect(
        service.validateUpload(pngBuffer, 'image.png')
      ).resolves.not.toThrow();
    });

    it('should detect GIF magic number (GIF87a)', async () => {
      const gifBuffer = createBufferWithMagic([0x47, 0x49, 0x46, 0x38, 0x37, 0x61], 100);
      await expect(
        service.validateUpload(gifBuffer, 'animation.gif')
      ).resolves.not.toThrow();
    });

    it('should detect PDF magic number', async () => {
      const pdfBuffer = createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 100); // %PDF
      await expect(
        service.validateUpload(pdfBuffer, 'document.pdf')
      ).resolves.not.toThrow();
    });

    it('should reject file with mismatched magic number', async () => {
      // PDF magic number with .jpg extension
      const fakeJpeg = createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 100);
      await expect(
        service.validateUpload(fakeJpeg, 'fake.jpg')
      ).rejects.toThrow('File content does not match extension');
    });

    it('should allow skipping magic number verification', async () => {
      // PDF magic number with .jpg extension (but verification disabled)
      const fakeJpeg = createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 100);
      await expect(
        service.validateUpload(fakeJpeg, 'fake.jpg', {
          verifyMagicNumber: false
        })
      ).resolves.not.toThrow();
    });

    it('should allow text files without magic numbers', async () => {
      const textBuffer = Buffer.from('Hello, World!');
      await expect(
        service.validateUpload(textBuffer, 'notes.txt')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Batch Validation
  // ───────────────────────────────────────────────────────────────────────────

  describe('Batch Validation', () => {
    it('should validate multiple files', async () => {
      const files = [
        { buffer: createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 1000), filename: 'photo.jpg' },
        { buffer: createBufferWithMagic([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 2000), filename: 'image.png' },
        { buffer: createBufferWithMagic([0x25, 0x50, 0x44, 0x46], 3000), filename: 'doc.pdf' },
      ];

      const results = await service.validateUploads(files);

      expect(results).toHaveLength(3);
      expect(results[0].valid).toBe(true);
      expect(results[0].mimeType).toBe('image/jpeg');
      expect(results[1].valid).toBe(true);
      expect(results[1].mimeType).toBe('image/png');
      expect(results[2].valid).toBe(true);
      expect(results[2].mimeType).toBe('application/pdf');
    });

    it('should report invalid files in batch', async () => {
      const files = [
        { buffer: Buffer.alloc(100), filename: 'valid.txt' },
        { buffer: Buffer.alloc(100), filename: 'malware.exe' }, // Dangerous
        { buffer: Buffer.alloc(15 * 1024 * 1024), filename: 'toolarge.pdf' }, // Too large
      ];

      const results = await service.validateUploads(files);

      expect(results).toHaveLength(3);
      expect(results[0].valid).toBe(true);
      expect(results[1].valid).toBe(false);
      expect(results[1].errors).toContain('File extension ".exe" is not allowed for security reasons');
      expect(results[2].valid).toBe(false);
      expect(results[2].errors?.[0]).toContain('File size exceeds limit');
    });

    it('should include file metadata in results', async () => {
      const files = [
        { buffer: Buffer.alloc(1500), filename: 'test.txt' },
      ];

      const results = await service.validateUploads(files);

      expect(results[0].filename).toBe('test.txt');
      expect(results[0].size).toBe(1500);
      expect(results[0].extension).toBe('.txt');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('should handle very small files', async () => {
      const buffer = Buffer.alloc(1); // 1 byte
      await expect(
        service.validateUpload(buffer, 'tiny.txt')
      ).resolves.not.toThrow();
    });

    it('should handle files with multiple dots in filename', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'my.file.name.txt')
      ).resolves.not.toThrow();
    });

    it('should handle files with uppercase extensions', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 100);
      await expect(
        service.validateUpload(buffer, 'PHOTO.JPG')
      ).resolves.not.toThrow();
    });

    it('should handle files with special characters in name', async () => {
      const buffer = Buffer.alloc(100);
      await expect(
        service.validateUpload(buffer, 'файл-name_123.txt')
      ).resolves.not.toThrow();
    });

    it('should handle DOCX (ZIP-based) files', async () => {
      const buffer = createBufferWithMagic([0x50, 0x4b, 0x03, 0x04], 5000);
      await expect(
        service.validateUpload(buffer, 'document.docx')
      ).resolves.not.toThrow();
    });

    it('should handle different JPEG magic numbers', async () => {
      // JPEG can start with FF D8 FF E0, E1, or E2
      const jpegE1 = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe1], 100);
      await expect(
        service.validateUpload(jpegE1, 'photo.jpg')
      ).resolves.not.toThrow();
    });

    it('should handle CSV files', async () => {
      const csvBuffer = Buffer.from('name,email\nJohn,john@example.com');
      await expect(
        service.validateUpload(csvBuffer, 'data.csv')
      ).resolves.not.toThrow();
    });

    it('should handle JSON files', async () => {
      const jsonBuffer = Buffer.from('{"key": "value"}');
      await expect(
        service.validateUpload(jsonBuffer, 'config.json')
      ).resolves.not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Security Best Practices
  // ───────────────────────────────────────────────────────────────────────────

  describe('Security Best Practices', () => {
    it('should block common malware extensions', async () => {
      const malwareExtensions = ['.exe', '.dll', '.bat', '.cmd', '.vbs', '.ps1'];
      const buffer = Buffer.alloc(100);

      for (const ext of malwareExtensions) {
        await expect(
          service.validateUpload(buffer, `malware${ext}`)
        ).rejects.toThrow('is not allowed for security reasons');
      }
    });

    it('should detect extension spoofing via magic number', async () => {
      // Executable pretending to be an image
      const fakeImage = createBufferWithMagic([0x4d, 0x5a], 100); // MZ (DOS/Windows executable)
      await expect(
        service.validateUpload(fakeImage, 'fake.jpg')
      ).rejects.toThrow('File content does not match extension');
    });

    it('should enforce size limits to prevent DoS', async () => {
      const hugeFile = Buffer.alloc(100 * 1024 * 1024); // 100MB
      await expect(
        service.validateUpload(hugeFile, 'huge.pdf')
      ).rejects.toThrow('File size exceeds limit');
    });

    it('should combine multiple security checks', async () => {
      const buffer = createBufferWithMagic([0xff, 0xd8, 0xff, 0xe0], 2000);
      await expect(
        service.validateUpload(buffer, 'photo.jpg', {
          maxSizeBytes: 5 * 1024, // 5KB
          allowedMimeTypes: ['image/jpeg', 'image/png'],
          allowedExtensions: ['.jpg', '.jpeg', '.png'],
          blockDangerousExtensions: true,
          verifyMagicNumber: true,
        })
      ).resolves.not.toThrow();
    });
  });
});
