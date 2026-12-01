'use client';

import { useState } from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { Save } from 'lucide-react';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { useClassification, useUpdateClassification } from '@/hooks';
import { useTranslations } from 'next-intl';

export default function ClassificationPage() {
  const t = useTranslations('admin');

  const { data: classification, isLoading } = useClassification();
  const updateMutation = useUpdateClassification();

  const [dirtyContent, setContent] = useState<string | undefined>(undefined);

  const content = dirtyContent ?? classification?.system_prompt ?? '';

  const handleSave = () => {
    updateMutation.mutate(content);
  };

  const hasChanges = classification && content !== classification.system_prompt;

  return (
    <PageContainer>
      <PageHeader
        title={t('classificationSection')}
        description={t('classificationSectionDesc')}
        backHref="/admin/platform"
      />

      <Card>
        <CardHeader title={t('classificationSection')} subtitle={t('classificationSectionDesc')} />
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t('loadingSettings')}</p>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <FormTextarea
                  label={t('classificationLabel')}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={24}
                  className="font-mono"
                  placeholder={t('classificationPlaceholder')}
                />
              </div>

              <div className="flex items-center gap-3">
                <Button
                  onClick={handleSave}
                  isLoading={updateMutation.isPending}
                  disabled={!hasChanges}
                  leftIcon={<Save size={16} />}
                >
                  {t('saveClassification')}
                </Button>
                {!hasChanges && classification && (
                  <span className="text-xs text-muted-foreground">{t('noChangesClassification')}</span>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
