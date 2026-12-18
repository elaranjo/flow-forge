import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import axios from 'axios';
import * as crypto from 'crypto';

interface PasswordStrength {
  score: number; // 0-4
  feedback: string[];
  isStrong: boolean;
}

@Injectable()
export class PasswordService {
  private readonly logger = new Logger(PasswordService.name);
  private readonly SALT_ROUNDS = 12; // OWASP recomenda 10-12
  private readonly MIN_LENGTH = 12;
  private readonly MAX_LENGTH = 128;

  /**
   * Hash password com bcrypt (OWASP compliant)
   */
  async hashPassword(password: string): Promise<string> {
    if (!password || password.length < this.MIN_LENGTH) {
      throw new Error(`Password must be at least ${this.MIN_LENGTH} characters`);
    }

    if (password.length > this.MAX_LENGTH) {
      throw new Error(`Password must be less than ${this.MAX_LENGTH} characters`);
    }

    try {
      const hash = await bcrypt.hash(password, this.SALT_ROUNDS);
      this.logger.debug('Password hashed successfully');
      return hash;
    } catch (error) {
      this.logger.error('Failed to hash password', error);
      throw new Error('Failed to hash password');
    }
  }

  /**
   * Verifica password com timing attack protection
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    try {
      // bcrypt.compare já tem proteção contra timing attacks
      const isValid = await bcrypt.compare(password, hash);

      if (!isValid) {
        this.logger.warn('Invalid password attempt');
      }

      return isValid;
    } catch (error) {
      this.logger.error('Failed to verify password', error);
      return false;
    }
  }

  /**
   * Verifica se a senha foi comprometida em vazamentos de dados (HIBP API v3)
   * Implementa k-Anonymity (envia apenas os primeiros 5 caracteres do hash SHA-1)
   */
  async checkCompromisedPassword(password: string): Promise<boolean> {
    try {
      const sha1Results = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
      const prefix = sha1Results.slice(0, 5);
      const suffix = sha1Results.slice(5);

      const response = await axios.get(`https://api.pwnedpasswords.com/range/${prefix}`, {
        timeout: 5000,
        headers: { 'User-Agent': 'FlowForge-Password-Check' },
      });

      const hashes = (response.data as string).split('\n');
      const found = hashes.some((line) => line.startsWith(suffix));

      if (found) {
        this.logger.warn('Password found in HIBP database');
      }

      return found;
    } catch (error) {
      this.logger.error('Failed to check HIBP API', error);
      // Fail open: se a API falhar, permite o cadastro (evita bloquear usuários por indisponibilidade externa)
      return false;
    }
  }

  /**
   * Valida força da senha (OWASP guidelines + NIST requirements)
   * Regras:
   * 1. Min 12 caracteres
   * 2. Complexidade (Maiúscula, Minúscula, Número, Esp.) OU Passphrase (3+ palavras / 20+ chars)
   */
  async validatePasswordStrength(password: string): Promise<PasswordStrength> {
    const feedback: string[] = [];
    let score = 0;

    // Check 1: Compromised Password
    const isCompromised = await this.checkCompromisedPassword(password);
    if (isCompromised) {
      return {
        score: 0,
        feedback: ['This password has been exposed in a data breach. Please choose a different one.'],
        isStrong: false,
      };
    }

    const length = password.length;

    // Check 2: Length
    if (length < this.MIN_LENGTH) {
      feedback.push(`Password must be at least ${this.MIN_LENGTH} characters`);
      return { score: 0, feedback, isStrong: false };
    }

    // Check 3: Complexity
    const hasLowercase = /[a-z]/.test(password);
    const hasUppercase = /[A-Z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

    const complexityScore =
      (hasLowercase ? 1 : 0) +
      (hasUppercase ? 1 : 0) +
      (hasNumbers ? 1 : 0) +
      (hasSpecial ? 1 : 0);

    // Passphrase detection (heuristic: spaces or very long length)
    // Se tiver espaços e for longo, assume passphrase
    const isPassphrase = length >= 20 || (length >= 15 && /\s/.test(password));

    if (isPassphrase) {
      score = 4;
    } else {
      // Se não for passphrase, exige complexidade
      if (!hasLowercase) feedback.push('Add lowercase letters');
      if (!hasUppercase) feedback.push('Add uppercase letters');
      if (!hasNumbers) feedback.push('Add numbers');
      if (!hasSpecial) feedback.push('Add special characters');

      if (complexityScore < 3) {
        feedback.push('Use a mix of letters, numbers, and symbols');
      }

      score = Math.min(4, Math.floor(length / 4) + (complexityScore >= 3 ? 1 : 0));
    }

    const isStrong = feedback.length === 0;

    return {
      score,
      feedback,
      isStrong,
    };
  }

  /**
   * Gera token seguro para reset de senha
   */
  generateResetToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Gera token seguro para verificação de email
   */
  generateVerificationToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Gera senha temporária segura
   */
  generateTemporaryPassword(): string {
    const length = 16;
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    let password = '';

    for (let i = 0; i < length; i++) {
      const randomIndex = crypto.randomInt(0, charset.length);
      password += charset[randomIndex];
    }

    return password;
  }
}
