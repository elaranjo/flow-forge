'use client';
/* eslint-disable no-console */

import { useEffect } from 'react';

/**
 * Componente de debug para verificar se as classes de marca estão sendo aplicadas corretamente
 */
export function BrandingDebug() {
  useEffect(() => {
    // Verificar se as variáveis CSS de marca estão definidas
    const rootStyles = getComputedStyle(document.documentElement);
    
    const brandVars = [
      '--brand-primary',
      '--brand-secondary',
      '--brand-accent',
      '--brand-foreground',
      '--brand-surface',
      '--brand-border'
    ];
    
    console.group('Branding CSS Variables Check');
    brandVars.forEach(varName => {
      const value = rootStyles.getPropertyValue(varName);
      console.log(`${varName}: ${value || 'NOT SET'}`);
    });
    console.groupEnd();
    
    // Verificar se as classes de marca estão disponíveis
    const testElement = document.createElement('div');
    testElement.className = 'bg-brand-primary text-brand-foreground';
    document.body.appendChild(testElement);
    
    const computedBg = getComputedStyle(testElement).backgroundColor;
    const computedColor = getComputedStyle(testElement).color;
    
    console.log('Test element background:', computedBg);
    console.log('Test element color:', computedColor);
    
    document.body.removeChild(testElement);
  }, []);

  return null;
}