'use client';

import { useSearchParams } from 'next/navigation';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { ResetPasswordForm } from './ResetPasswordForm';

export function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  // If token is present in URL, show password reset form
  // Otherwise, show forgot password form (request reset link)
  return token ? <ResetPasswordForm /> : <ForgotPasswordForm />;
}
