'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NewWorkflowPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/workflows/builder');
  }, [router]);

  return null;
}
