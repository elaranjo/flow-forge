import { zxcvbn, zxcvbnOptions } from '@zxcvbn-ts/core';
import * as zxcvbnCommon from '@zxcvbn-ts/language-common';
import * as zxcvbnEn from '@zxcvbn-ts/language-en';
import * as zxcvbnPtBr from '@zxcvbn-ts/language-pt-br';

// Initialize zxcvbn configuration once
const options = {
    translations: zxcvbnEn.translations,
    graphs: zxcvbnCommon.adjacencyGraphs,
    dictionary: {
        ...zxcvbnCommon.dictionary,
        ...zxcvbnEn.dictionary,
        ...zxcvbnPtBr.dictionary,
    },
};

zxcvbnOptions.setOptions(options);

export interface PasswordStrength {
    score: number; // 0-4
    feedback: string[];
    isStrong: boolean;
}

export const checkPasswordStrength = (password: string): PasswordStrength => {
    const result = zxcvbn(password);
    const feedback: string[] = [];
    let score: number = result.score;

    const length = password.length;

    // Rule 1: Minimum Length
    if (length < 12) {
        feedback.push("Password must be at least 12 characters");
        return { score: 0, feedback, isStrong: false };
    }

    // Rule 2: Complexity Check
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
    const isPassphrase = length >= 20 || (length >= 15 && /\s/.test(password));

    if (isPassphrase) {
        score = Math.max(score, 4);
    } else {
        // If not passphrase, enforce complexity
        if (!hasLowercase) feedback.push('Add lowercase letters');
        if (!hasUppercase) feedback.push('Add uppercase letters');
        if (!hasNumbers) feedback.push('Add numbers');
        // Special chars optional if passphrase, but recommended if short
        if (!hasSpecial && length < 15) feedback.push('Add special characters');

        if (complexityScore < 3) {
            feedback.push('Use a mix of letters, numbers, and symbols');
        }
    }

    // Add zxcvbn feedback if score is low
    if (score < 3 && result.feedback.warning) {
        feedback.push(result.feedback.warning);
    }

    // Deduplicate feedback
    const uniqueFeedback = Array.from(new Set(feedback));

    return {
        score: Math.min(4, Math.max(0, score)), // Ensure 0-4 range
        feedback: uniqueFeedback,
        isStrong: uniqueFeedback.length === 0 && score >= 3
    }
}
