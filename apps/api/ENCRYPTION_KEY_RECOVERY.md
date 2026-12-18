# Encryption Key Recovery Guide

**WF-803: Data Encryption**

## ⚠️ CRITICAL WARNING

**Loss of the `ENCRYPTION_KEY` means permanent, irreversible data loss.**

All encrypted data (SSO credentials, sensitive settings, etc.) will be **unrecoverable** if the encryption key is lost. There is **no backdoor** or recovery mechanism by design.

---

## 🔐 Key Management Best Practices

### 1. **Secure Storage**

Store the `ENCRYPTION_KEY` in multiple secure locations:

- ✅ **Production Environment Variables** (primary)
- ✅ **Secure Secrets Manager** (AWS Secrets Manager, HashiCorp Vault, etc.)
- ✅ **Encrypted Backup** (offline, encrypted storage)
- ✅ **Disaster Recovery Documentation** (physical safe, encrypted)

### 2. **Access Control**

- Limit access to the encryption key to **essential personnel only**
- Use role-based access control (RBAC)
- Audit all access to the key
- Rotate access credentials regularly

### 3. **Backup Strategy**

```bash
# Example: Backup encryption key to encrypted file
echo "ENCRYPTION_KEY=$(printenv ENCRYPTION_KEY)" | \
  gpg --encrypt --recipient admin@company.com > encryption-key-backup.gpg

# Store this file in:
# 1. Secure cloud storage (S3 with encryption)
# 2. Physical secure location
# 3. Disaster recovery site
```

---

## 🚨 Disaster Recovery Procedures

### Scenario 1: Key Lost but Backup Available

**Steps:**

1. Retrieve key from backup location
2. Update environment variable:
   ```bash
   export ENCRYPTION_KEY=<recovered-key>
   ```
3. Restart application
4. Verify data access:
   ```bash
   # Test decryption
   curl -X POST https://api.example.com/trpc/security.encryption.testEncryption \
     -H "Content-Type: application/json" \
     -d '{"plaintext": "test"}'
   ```

### Scenario 2: Key Lost with No Backup

**⚠️ CRITICAL: Data is PERMANENTLY LOST**

**Mitigation Steps:**

1. **Accept data loss** - encrypted data cannot be recovered
2. **Invalidate all SSO sessions**:
   ```sql
   DELETE FROM "SSOSession";
   ```
3. **Reset SSO provider credentials**:
   ```sql
   UPDATE "SSOProvider" 
   SET "clientSecret" = NULL, 
       "certificate" = NULL, 
       "privateKey" = NULL;
   ```
4. **Generate new encryption key**:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. **Update environment**:
   ```bash
   export ENCRYPTION_KEY=<new-key>
   ```
6. **Reconfigure all SSO providers** manually
7. **Document incident** for compliance

---

## 🔄 Key Rotation Recovery

### If Rotation Fails Mid-Process

**Symptoms:**
- Some data encrypted with old key
- Some data encrypted with new key
- Application errors on decrypt

**Recovery:**

1. **Check active key version**:
   ```sql
   SELECT version, "isActive", "createdAt" 
   FROM "EncryptionKey" 
   ORDER BY version DESC;
   ```

2. **Identify failed rotation**:
   ```sql
   SELECT * FROM "EncryptionKey" 
   WHERE "isActive" = true 
   AND "rotatedAt" IS NULL;
   ```

3. **Complete rotation manually**:
   ```bash
   # Via tRPC endpoint
   curl -X POST https://api.example.com/trpc/security.encryption.rotateKey \
     -H "Authorization: Bearer <admin-token>"
   ```

4. **Verify all data re-encrypted**:
   ```sql
   -- Check SSO providers
   SELECT id, 
          CASE WHEN "clientSecret" LIKE '%:%:%' THEN 'encrypted' ELSE 'plaintext' END as status
   FROM "SSOProvider";
   ```

---

## 📋 Pre-Production Checklist

Before deploying to production:

- [ ] Generate secure encryption key (64 hex characters)
- [ ] Store key in secrets manager
- [ ] Create encrypted backup of key
- [ ] Document key location in disaster recovery plan
- [ ] Test key recovery procedure
- [ ] Set up monitoring for encryption failures
- [ ] Configure alerts for key rotation failures
- [ ] Train team on key management procedures

---

## 🔍 Monitoring & Alerts

### Key Health Checks

```typescript
// Recommended monitoring
setInterval(async () => {
  try {
    const status = await encryptionService.getStatus();
    if (!status.enabled) {
      alert('CRITICAL: Encryption is disabled!');
    }
    
    const daysSinceRotation = 
      (Date.now() - status.lastRotation) / (1000 * 60 * 60 * 24);
    
    if (daysSinceRotation > 90) {
      alert('WARNING: Key rotation overdue (>90 days)');
    }
  } catch (error) {
    alert('CRITICAL: Encryption health check failed!');
  }
}, 3600000); // Every hour
```

### Recommended Alerts

1. **Encryption key not found** - CRITICAL
2. **Decryption failures** - HIGH
3. **Key rotation overdue (>90 days)** - MEDIUM
4. **Key rotation in progress** - INFO
5. **Key rotation completed** - INFO

---

## 🧪 Testing Recovery Procedures

### Test 1: Key Backup & Restore

```bash
# 1. Backup current key
CURRENT_KEY=$ENCRYPTION_KEY
echo $CURRENT_KEY > /tmp/key-backup.txt

# 2. Simulate key loss
unset ENCRYPTION_KEY

# 3. Verify application fails
# (should see error: "ENCRYPTION_KEY not configured")

# 4. Restore key
export ENCRYPTION_KEY=$(cat /tmp/key-backup.txt)

# 5. Verify application works
# (should decrypt data successfully)

# 6. Cleanup
rm /tmp/key-backup.txt
```

### Test 2: Key Rotation

```bash
# 1. Note current key version
curl https://api.example.com/trpc/security.encryption.getStatus

# 2. Trigger rotation
curl -X POST https://api.example.com/trpc/security.encryption.rotateKey

# 3. Verify new version
curl https://api.example.com/trpc/security.encryption.getStatus

# 4. Test data access
# (all encrypted data should still be accessible)
```

---

## 📞 Emergency Contacts

In case of encryption key emergency:

1. **Security Team Lead**: [contact info]
2. **DevOps On-Call**: [contact info]
3. **CTO/Security Officer**: [contact info]

---

## 📚 Additional Resources

- [NIST Key Management Guidelines](https://csrc.nist.gov/publications/detail/sp/800-57-part-1/rev-5/final)
- [OWASP Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html)
- [AWS Secrets Manager Best Practices](https://docs.aws.amazon.com/secretsmanager/latest/userguide/best-practices.html)

---

## 🔒 Compliance Notes

For SOC2, GDPR, HIPAA compliance:

- Document all key access events
- Maintain audit trail of key rotations
- Store keys in compliance-approved locations
- Implement key rotation schedule (recommended: 90 days)
- Test disaster recovery procedures quarterly
- Maintain incident response plan

---

**Last Updated:** 2026-01-13  
**Document Owner:** Security Team  
**Review Frequency:** Quarterly
