import { authClient } from '@filcdev/kernel/auth/client';
import { Button } from '@filcdev/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@filcdev/ui/components/card';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FingerprintPattern, Shield } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import {
  callbackUrlWithRedirect,
  redirectSearchSchema,
  resolveReturnTo,
} from '@/utils/auth-redirect';

export const Route = createFileRoute('/auth/login')({
  component: RouteComponent,
  validateSearch: redirectSearchSchema,
});

function RouteComponent() {
  const [isLoading, setIsLoading] = useState(false);
  const { t } = useTranslation();
  const { redirect } = Route.useSearch();

  const handleMicrosoftSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (isLoading) {
      return;
    }

    setIsLoading(true);

    // Only a same-origin path is honoured; anything else would make the login
    // page an open redirect through the OAuth callback.
    const returnTo = resolveReturnTo(redirect);
    // OAuth forbids a fragment in its redirect URLs, so the hash stays behind
    // and everything else (path and query) comes back after the round trip.
    const callbackUrl = new URL(returnTo, window.location.origin);
    callbackUrl.hash = '';

    try {
      await authClient.signIn.social({
        callbackURL: callbackUrl.href,
        errorCallbackURL: callbackUrlWithRedirect('/auth/error', returnTo),
        newUserCallbackURL: callbackUrlWithRedirect('/auth/welcome', returnTo),
        provider: 'microsoft',
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t('microsoft.signInError')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="bg-background flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="space-y-4 text-center">
          <div className="bg-primary/10 mx-auto flex h-16 w-16 items-center justify-center rounded-full">
            <Shield className="text-primary h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-foreground text-3xl font-bold">
              {t('microsoft.signInTitle')}
            </h1>
            <p className="text-muted-foreground text-balance">
              {t('microsoft.signInSubtitle')}
            </p>
          </div>
        </div>

        <Card className="border-border/50 shadow-sm">
          <CardHeader className="space-y-1 pb-4">
            <CardTitle className="text-xl">
              {t('microsoft.cardTitle')}
            </CardTitle>
            <CardDescription>{t('microsoft.cardSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleMicrosoftSignIn}>
              <Button
                className="h-11 w-full font-medium"
                disabled={isLoading}
                type="submit"
              >
                {isLoading ? (
                  t('common.loading')
                ) : (
                  <span className="flex items-center justify-center gap-2">
                    <FingerprintPattern className="h-4 w-4" />
                    {t('microsoft.signInButton')}
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="text-muted-foreground text-center text-xs">
          <p>
            {t('login.byContinuing')}{' '}
            <a
              className="hover:text-foreground underline transition-colors"
              href="/legal/tos"
            >
              {t('termsOfService')}
            </a>{' '}
            {t('and')}{' '}
            <Link
              className="hover:text-foreground underline transition-colors"
              preload="intent"
              to="/policy"
            >
              {t('privacyPolicy')}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
