# Security Validators

Serviços de validação e sanitização para proteção contra ataques comuns.

## 📋 Visão Geral

Este diretório contém validadores de segurança implementados na Sprint 1:

- **UrlValidatorService** - Proteção SSRF
- **RegexValidatorService** - Proteção ReDoS
- **FileUploadValidatorService** - Validação de uploads
- **WebhookValidatorService** - Whitelist de webhooks

---

## 🔗 UrlValidatorService

Protege contra SSRF (Server-Side Request Forgery) bloqueando URLs maliciosas.

### Uso Básico

```typescript
import { UrlValidatorService } from '@/common/validators/url-validator.service';

@Injectable()
export class MyService {
  constructor(private urlValidator: UrlValidatorService) {}

  async processUrl(url: string) {
    // Validação básica (bloqueia localhost, IPs privados, metadata endpoints)
    await this.urlValidator.validateUrl(url);

    // Validação com opções customizadas
    await this.urlValidator.validateUrl(url, {
      allowedProtocols: ['https:'],
      allowPrivateIPs: false,
      domainWhitelist: ['api.example.com', 'events.example.org']
    });
  }
}
```

### Recursos

- ✅ Bloqueia `localhost`, `127.0.0.1`, `[::1]`
- ✅ Bloqueia IPs privados (RFC 1918): `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`
- ✅ Bloqueia cloud metadata: `169.254.169.254`, `metadata.google.internal`
- ✅ Validação de protocolo (`http:`, `https:`)
- ✅ Domain whitelist support

### Exemplos de URLs Bloqueadas

```typescript
// ❌ Localhost
await urlValidator.validateUrl('http://localhost/api');
await urlValidator.validateUrl('http://127.0.0.1:8080');

// ❌ IPs privados
await urlValidator.validateUrl('http://192.168.1.1/admin');
await urlValidator.validateUrl('http://10.0.0.5/internal');

// ❌ Cloud metadata
await urlValidator.validateUrl('http://169.254.169.254/latest/meta-data/');
await urlValidator.validateUrl('http://metadata.google.internal/');

// ✅ URLs públicas permitidas
await urlValidator.validateUrl('https://api.example.com/webhook');
```

---

## 🔄 RegexValidatorService

Protege contra ReDoS (Regular Expression Denial of Service) validando padrões regex.

### Uso Básico

```typescript
import { RegexValidatorService } from '@/common/validators/regex-validator.service';

@Injectable()
export class MyService {
  constructor(private regexValidator: RegexValidatorService) {}

  async validatePattern(pattern: string) {
    // Validação básica
    await this.regexValidator.validatePattern(pattern);

    // Compilar regex seguro
    const regex = await this.regexValidator.validateAndCompile(pattern, 'gi');

    // Testar pattern contra inputs
    const results = await this.regexValidator.testPattern(
      '^\\d{3}-\\d{4}$',
      ['123-4567', 'abc-defg']
    );
  }
}
```

### Recursos

- ✅ Detecta nested quantifiers: `(a+)+`, `(.*)*, `(.+)+`
- ✅ Detecta overlapping alternatives: `(a|ab)+`, `(abc|abcd)*`
- ✅ Limites: max 500 chars, max 5 nesting levels
- ✅ Bloqueia backreferences por padrão: `(a)\\1`
- ✅ Validação de sintaxe

### Padrões Bloqueados

```typescript
// ❌ Nested quantifiers (ReDoS)
await regexValidator.validatePattern('(a+)+');
await regexValidator.validatePattern('(.*)+ ');
await regexValidator.validatePattern('([a-z]*)*');

// ❌ Overlapping alternatives
await regexValidator.validatePattern('(a|ab)+');
await regexValidator.validatePattern('(abc|abcd)*');

// ❌ Múltiplos quantifiers consecutivos
await regexValidator.validatePattern('a**');
await regexValidator.validatePattern('a++');

// ✅ Padrões seguros
await regexValidator.validatePattern('[a-z]+');
await regexValidator.validatePattern('\\d{3}-\\d{4}');
await regexValidator.validatePattern('^[A-Z][a-z]*$');
```

### Safe Alternatives

```typescript
const dangerous = '(.*)';
const safe = regexValidator.getSafeAlternative(dangerous);
// Retorna: '([^\\s]+)' - mais específico e seguro
```

---

## 📁 FileUploadValidatorService

Valida uploads de arquivos para prevenir malware e arquivos maliciosos.

### Uso Básico

```typescript
import { FileUploadValidatorService } from '@/common/validators/file-upload-validator.service';

@Injectable()
export class UploadService {
  constructor(private fileValidator: FileUploadValidatorService) {}

  async handleUpload(file: Express.Multer.File) {
    // Validação básica (10MB max, bloqueia executáveis)
    await this.fileValidator.validateUpload(file.buffer, file.originalname);

    // Validação customizada
    await this.fileValidator.validateUpload(file.buffer, file.originalname, {
      maxSizeBytes: 5 * 1024 * 1024, // 5MB
      allowedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'],
      allowedExtensions: ['.jpg', '.jpeg', '.png', '.pdf'],
      verifyMagicNumber: true
    });
  }
}
```

### Recursos

- ✅ Limite de tamanho (default: 10MB)
- ✅ Bloqueia extensões perigosas (`.exe`, `.dll`, `.bat`, `.ps1`, `.sh`)
- ✅ Magic number verification (detecta spoofing)
- ✅ Validação de MIME type
- ✅ Suporte a imagens, documentos, texto, arquivos

### Tipos Suportados

**Imagens:**
- JPEG/JPG (magic: `FF D8 FF`)
- PNG (magic: `89 50 4E 47`)
- GIF (magic: `47 49 46 38`)
- WEBP (magic: `52 49 46 46`)

**Documentos:**
- PDF (magic: `25 50 44 46`)
- DOCX, XLSX, PPTX (magic: `50 4B 03 04`)

**Texto:**
- TXT, CSV, JSON, XML

**Arquivos:**
- ZIP, GZIP

### Exemplos

```typescript
// ❌ Arquivo muito grande
const bigFile = Buffer.alloc(20 * 1024 * 1024); // 20MB
await fileValidator.validateUpload(bigFile, 'large.pdf');
// Throws: "File size exceeds limit"

// ❌ Executável
await fileValidator.validateUpload(buffer, 'malware.exe');
// Throws: 'File extension ".exe" is not allowed for security reasons'

// ❌ Extension spoofing (PDF disfarçado de JPG)
const pdfBuffer = Buffer.from([0x25, 0x50, 0x44, 0x46, ...]);
await fileValidator.validateUpload(pdfBuffer, 'fake.jpg');
// Throws: "File content does not match extension"

// ✅ Upload válido
const jpegBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, ...]);
await fileValidator.validateUpload(jpegBuffer, 'photo.jpg');
```

### Batch Upload

```typescript
const files = [
  { buffer: buffer1, filename: 'photo.jpg' },
  { buffer: buffer2, filename: 'document.pdf' }
];

const results = await fileValidator.validateUploads(files);
// [
//   { valid: true, filename: 'photo.jpg', size: 1500, mimeType: 'image/jpeg' },
//   { valid: true, filename: 'document.pdf', size: 3000, mimeType: 'application/pdf' }
// ]
```

---

## 🪝 WebhookValidatorService

Valida URLs de webhook com domain whitelist e proteção SSRF.

### Uso Básico

```typescript
import { WebhookValidatorService } from '@/common/validators/webhook-validator.service';

@Injectable()
export class WebhookService {
  constructor(private webhookValidator: WebhookValidatorService) {}

  async registerWebhook(url: string, tenantId: string) {
    // Validação (requer HTTPS, bloqueia IPs privados, valida whitelist)
    await this.webhookValidator.validateWebhookUrl(url, tenantId);

    // Permitir HTTP para desenvolvimento
    await this.webhookValidator.validateWebhookUrl(url, tenantId, {
      requireHttps: false
    });

    // Check sem exception
    const isAllowed = await this.webhookValidator.isWebhookUrlAllowed(url, tenantId);
  }
}
```

### Whitelist Global (Default)

Domínios pré-aprovados:
- `events.example.org` (com subdomínios)
- `hooks.example.com`
- `notify.example.net` (com subdomínios)
- `zapier.com` (com subdomínios)
- `make.com` (com subdomínios)
- `n8n.cloud` (com subdomínios)
- `workflows.example.com` (com subdomínios)
- `github.com` (com subdomínios)

### Tenant-Specific Whitelist

```typescript
// Adicionar domínio para tenant
webhookValidator.addTenantDomain('tenant-123', {
  domain: 'custom-api.com',
  description: 'Custom webhook endpoint',
  allowSubdomains: true
});

// Remover domínio
webhookValidator.removeTenantDomain('tenant-123', 'custom-api.com');

// Listar whitelist do tenant (global + tenant-specific)
const whitelist = webhookValidator.getTenantWhitelist('tenant-123');
```

### Suporte a Subdomínios

```typescript
// Domínio com allowSubdomains: true
webhookValidator.addTenantDomain('tenant-123', {
  domain: 'api.example.com',
  allowSubdomains: true
});

// ✅ Permitidos:
// - https://api.example.com/webhook
// - https://v1.api.example.com/webhook
// - https://prod.v1.api.example.com/webhook

// Wildcard domains
webhookValidator.addTenantDomain('tenant-123', {
  domain: '*.internal.com',
  allowSubdomains: true
});

// ✅ Permitidos:
// - https://internal.com/webhook (base domain)
// - https://api.internal.com/webhook
// - https://v2.internal.com/webhook
```

### Exemplos

```typescript
// ✅ Whitelisted domain
await webhookValidator.validateWebhookUrl('https://events.example.org/abc123');
await webhookValidator.validateWebhookUrl('https://hooks.example.com/services/T00/B00/XXX');

// ❌ Not whitelisted
await webhookValidator.validateWebhookUrl('https://evil.com/webhook');
// Throws: 'Webhook domain "evil.com" is not in the allowed whitelist'

// ❌ HTTP (requires HTTPS by default)
await webhookValidator.validateWebhookUrl('http://events.example.org/abc');
// Throws: 'Protocol "http:" not allowed'

// ❌ SSRF (localhost)
await webhookValidator.validateWebhookUrl('https://localhost/webhook');
// Throws: 'is blocked for security reasons'
```

---

## 🔐 Integração com NestJS

### Module Registration

```typescript
import { Module } from '@nestjs/common';
import {
  UrlValidatorService,
  RegexValidatorService,
  FileUploadValidatorService,
  WebhookValidatorService
} from '@/common/validators';

@Module({
  providers: [
    UrlValidatorService,
    RegexValidatorService,
    FileUploadValidatorService,
    WebhookValidatorService
  ],
  exports: [
    UrlValidatorService,
    RegexValidatorService,
    FileUploadValidatorService,
    WebhookValidatorService
  ]
})
export class ValidatorsModule {}
```

### Dependency Injection

```typescript
import { Injectable } from '@nestjs/common';
import {
  UrlValidatorService,
  RegexValidatorService,
  FileUploadValidatorService,
  WebhookValidatorService
} from '@/common/validators';

@Injectable()
export class WorkflowService {
  constructor(
    private readonly urlValidator: UrlValidatorService,
    private readonly regexValidator: RegexValidatorService,
    private readonly fileValidator: FileUploadValidatorService,
    private readonly webhookValidator: WebhookValidatorService
  ) {}

  async processWorkflowNode(node: WorkflowNode) {
    // URL validation
    if (node.config.apiUrl) {
      await this.urlValidator.validateUrl(node.config.apiUrl);
    }

    // Regex validation
    if (node.config.pattern) {
      await this.regexValidator.validatePattern(node.config.pattern);
    }

    // Webhook validation
    if (node.config.webhookUrl) {
      await this.webhookValidator.validateWebhookUrl(
        node.config.webhookUrl,
        node.tenantId
      );
    }
  }
}
```

---

## 🧪 Testing

Todos os serviços incluem testes abrangentes:

- **UrlValidatorService**: 30 testes
- **RegexValidatorService**: 49 testes
- **FileUploadValidatorService**: 45 testes
- **WebhookValidatorService**: 36 testes

**Total: 160 testes** nos validadores

```bash
# Rodar todos os testes de validadores
pnpm exec jest src/common/validators/*.spec.ts

# Rodar testes específicos
pnpm exec jest url-validator.service.spec.ts
pnpm exec jest regex-validator.service.spec.ts
pnpm exec jest file-upload-validator.service.spec.ts
pnpm exec jest webhook-validator.service.spec.ts
```

---

## 📚 Recursos Adicionais

### Error Handling

Todos os validadores lançam `BadRequestException` do NestJS quando a validação falha:

```typescript
try {
  await urlValidator.validateUrl(userInput);
} catch (error) {
  if (error instanceof BadRequestException) {
    // Handle validation error
    console.error(error.message);
  }
}
```

### Performance

- **UrlValidatorService**: Validação síncrona (< 1ms)
- **RegexValidatorService**: Compilação com timeout (100ms default)
- **FileUploadValidatorService**: Magic number check (< 1ms para arquivos pequenos)
- **WebhookValidatorService**: Cache in-memory para tenant whitelists

### Produção

**Recomendações:**

1. **Database-backed whitelist** para WebhookValidatorService
2. **Rate limiting** nas validações (já implementado em TenantThrottlerService)
3. **Audit logging** para violações de segurança (já implementado)
4. **Monitoring** de padrões bloqueados para ajustar regras

---

## 🤝 Contribuindo

Ao adicionar novos validadores:

1. Criar service em `src/common/validators/<name>.service.ts`
2. Criar testes em `src/common/validators/<name>.service.spec.ts`
3. Exportar em `src/common/validators/index.ts`
4. Atualizar este README
5. Garantir cobertura de testes > 80%

---

## 📄 Licença

Parte do projeto FlowForge - Ciberlume © 2026
